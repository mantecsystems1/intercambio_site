import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { resolveMediaUrls } from '../utils/mediaUrl'
import { imageCandidates } from '../utils/imageCandidates'

const ITEMS_PER_PAGE = 20
const CATEGORY_LABELS = {
  'Estatua da Liberdade': 'Estátua da Liberdade',
  'Memorial world Trade Center': 'Memorial World Trade Center',
  'Primeiro Tratejo à escola': 'Primeiro trajeto à escola',
  'Suprema Corte Michigan': 'Suprema Corte Massachusetts',
  'times square': 'Times Square',
  'Videos': 'Vídeos',
}

const VIDEO_THUMB_EXT = /\.(mov|mp4|webm)(?:\?.*)?$/i
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg)(?:\?.*)?$/i

function getVideoPreviewSrc(thumb) {
  if (!thumb) return ''
  if (IMAGE_EXT.test(thumb)) return thumb
  if (VIDEO_THUMB_EXT.test(thumb)) return thumb.replace(VIDEO_THUMB_EXT, '.jpg')
  return ''
}

export default function Gallery({ dataUrl, title, subtitle, pageTitle, showCategories = false }) {
  const [config, setConfig] = useState(null)
  const [manifest, setManifest] = useState(null)
  const [allItems, setAllItems] = useState([])
  const [dataIndex, setDataIndex] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lightboxItem, setLightboxItem] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const galleryTopRef = useRef(null)
  const isPagedData = Boolean(dataIndex?.pages)

  useEffect(() => {
    document.title = pageTitle || `Intercâmbio | ${title}`
  }, [pageTitle, title])

  const openLightbox = useCallback((item) => {
    setLightboxItem(item)
  }, [])

  const closeLightbox = useCallback(() => {
    setLightboxItem(null)
  }, [])

  useEffect(() => {
    if (!isPagedData || loading || !dataIndex) return undefined
    if (navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '')) return undefined
    const nextSource = getPageSource(dataIndex, selectedCategory, page + 1)
    if (!nextSource) return undefined
    const controller = new AbortController()
    const id = window.setTimeout(() => {
      fetch(nextSource.path, { signal: controller.signal }).catch(() => {})
    }, 250)
    return () => {
      window.clearTimeout(id)
      controller.abort()
    }
  }, [dataIndex, isPagedData, loading, page, selectedCategory])

  useEffect(() => {
    setLightboxItem(null)
    if (galleryTopRef.current) {
      requestAnimationFrame(() => {
        galleryTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [page])

  useEffect(() => {
    setPage(1)
    setLightboxItem(null)
  }, [selectedCategory])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 20000)
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const [configRes, dataRes] = await Promise.all([
          fetch('/config.json', { signal: controller.signal }),
          fetch(dataUrl, { signal: controller.signal }),
        ])
        if (cancelled) return
        const configData = configRes.ok ? await configRes.json() : {}
        if (!dataRes.ok) throw new Error('Catálogo indisponível')
        const data = await dataRes.json()
        if (cancelled) return
        const rawItems = data.pages ? [] : data.items || []
        const rawBase = configData.mediaBaseUrl
        const base =
          typeof rawBase === 'string' && rawBase.trim() ? rawBase.trim() : undefined
        const items = resolveMediaUrls(rawItems, base)
        setConfig(configData)
        setPage(1)
        setSelectedCategory(null)
        setManifest(null)
        setDataIndex(data.pages ? data : null)
        setAllItems(items)
      } catch (e) {
        if (!cancelled) setError('Erro ao carregar a galeria. Verifique se o servidor está rodando.')
      } finally {
        window.clearTimeout(timeout)
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true; controller.abort(); window.clearTimeout(timeout) }
  }, [dataUrl])

  useEffect(() => {
    if (!config?.derivativesManifestUrl) return undefined
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    fetch(config.derivativesManifestUrl, { signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(value => { if (!controller.signal.aborted && value?.version === 1) setManifest(value) })
      .catch(() => {})
      .finally(() => window.clearTimeout(timeout))
    return () => { controller.abort(); window.clearTimeout(timeout) }
  }, [config])

  useEffect(() => {
    if (!isPagedData) return undefined

    let cancelled = false
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 20000)
    async function loadPage() {
      try {
        setLoading(true)
        setError(null)
        const source = getPageSource(dataIndex, selectedCategory, page)
        if (!source) {
          setAllItems([])
          return
        }

        const res = await fetch(source.path, { signal: controller.signal })
        if (!res.ok) throw new Error(`Falha ao carregar ${source.path}`)
        const data = await res.json()
        if (cancelled) return

        const rawBase = config?.mediaBaseUrl
        const base =
          typeof rawBase === 'string' && rawBase.trim() ? rawBase.trim() : undefined
        setAllItems(resolveMediaUrls(data.items || [], base))
      } catch (e) {
        if (!cancelled) setError('Erro ao carregar a galeria. Verifique se os dados da página estão disponíveis.')
      } finally {
        window.clearTimeout(timeout)
        if (!cancelled) setLoading(false)
      }
    }

    loadPage()
    return () => { cancelled = true; controller.abort(); window.clearTimeout(timeout) }
  }, [config, dataIndex, isPagedData, page, selectedCategory])

  const categories = useMemo(() => {
    if (!showCategories) return []
    const map = new Map()
    if (dataIndex?.categories) {
      return dataIndex.categories
        .map((category) => ({
          name: category.name,
          label: category.label || CATEGORY_LABELS[category.name] || category.name,
          count: category.count,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
    }
    allItems.forEach((item) => {
      const category = item.category || 'Outros'
      if (!map.has(category)) map.set(category, [])
      map.get(category).push(item)
    })
    return Array.from(map.entries())
      .map(([name, items]) => ({
        name,
        items,
        count: items.length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [allItems, dataIndex, showCategories])

  const enhancedItems = useMemo(() => resolveMediaUrls(allItems, undefined, manifest), [allItems, manifest])
  const filteredItems = isPagedData ? enhancedItems : selectedCategory
    ? enhancedItems.filter((item) => item.category === selectedCategory)
    : enhancedItems

  const lightboxIndex = lightboxItem
    ? filteredItems.findIndex(
        (item) =>
          item.src === lightboxItem.src &&
          (item.filename || '') === (lightboxItem.filename || '')
      )
    : -1

  const showPrevLightbox = lightboxIndex > 0
  const showNextLightbox = lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1

  const openPrevLightbox = useCallback(() => {
    if (showPrevLightbox) {
      setLightboxItem(filteredItems[lightboxIndex - 1])
    }
  }, [filteredItems, lightboxIndex, showPrevLightbox])

  const openNextLightbox = useCallback(() => {
    if (showNextLightbox) {
      setLightboxItem(filteredItems[lightboxIndex + 1])
    }
  }, [filteredItems, lightboxIndex, showNextLightbox])

  useEffect(() => {
    if (!lightboxItem) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') closeLightbox()
      if (e.key === 'ArrowLeft') openPrevLightbox()
      if (e.key === 'ArrowRight') openNextLightbox()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [lightboxItem, closeLightbox, openPrevLightbox, openNextLightbox])

  const totalPages = getTotalPages(dataIndex, selectedCategory, filteredItems.length)
  const start = (page - 1) * ITEMS_PER_PAGE
  const currentItems = isPagedData ? filteredItems : filteredItems.slice(start, start + ITEMS_PER_PAGE)

  if (error) {
    return (
      <section className="gallery container" ref={galleryTopRef}>
        <div className="page-hero container">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div id="gallery-container" className="gallery-grid">
          <div className="error">
            <h3>⚠️ Erro de Conexão</h3>
            <p>{error}</p>
            <button className="retry-btn" onClick={() => window.location.reload()}>
              Tentar Novamente
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="page-hero container">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </section>

      <section className="gallery container">
        {showCategories && categories.length > 0 && (
          <div className="gallery-filter-panel">
            <label className="filter-select-label" htmlFor={`${title}-category-filter`}>
              Categoria
            </label>
            <select
              id={`${title}-category-filter`}
              className="filter-select"
              value={selectedCategory || ''}
              onChange={(e) => setSelectedCategory(e.target.value || null)}
            >
              <option value="">Todas ({dataIndex?.totalItems || allItems.length})</option>
              {categories.map((category) => (
                <option key={category.name} value={category.name}>
                  {category.label || CATEGORY_LABELS[category.name] || category.name} ({category.count})
                </option>
              ))}
            </select>
            <div className="gallery-filters" aria-label="Categorias">
              <button
                type="button"
                className={`filter-btn ${selectedCategory ? '' : 'active'}`}
                onClick={() => setSelectedCategory(null)}
              >
                <span>Todas</span>
                {dataIndex?.totalItems ? <span className="filter-count">{dataIndex.totalItems}</span> : null}
              </button>
              {categories.map((category) => (
              <button
                key={category.name}
                type="button"
                className={`filter-btn ${selectedCategory === category.name ? 'active' : ''}`}
                onClick={() => setSelectedCategory(category.name)}
              >
              <span>{category.label || CATEGORY_LABELS[category.name] || category.name}</span>
              {category.count ? <span className="filter-count">{category.count}</span> : null}
              </button>
              ))}
            </div>
          </div>
        )}
        {loading ? (
          <div className="loading" style={{ display: 'block' }}>
            <div className="spinner" />
            <p>Carregando galeria...</p>
          </div>
        ) : (
          <>
            <div id="gallery-container" className="gallery-grid">
              {currentItems.length === 0 ? (
                <div className="no-items">Nenhuma mídia encontrada.</div>
              ) : (
                currentItems.map((item) => (
                  <figure
                    key={item.src + (item.filename || '')}
                    className="gallery-item gallery-item--media-only"
                  >
                    {item.type === 'video' ? (
                      <button
                        type="button"
                        className="gallery-media-trigger"
                        onClick={() => openLightbox(item)}
                        aria-label={`Ampliar vídeo: ${item.title}`}
                      >
                        <GalleryVideoThumbnail item={item} />
                      </button>
                    ) : (
                      <GalleryImage
                        item={item}
                        useThumbnails={config?.useThumbnails !== false}
                        onOpen={openLightbox}
                      />
                    )}
                  </figure>
                ))
              )}
            </div>

            {totalPages > 1 && (
              <div className="pagination" style={{ display: 'flex' }}>
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </button>
                <span id="page-info">
                  Página {page} de {totalPages}
                </span>
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {lightboxItem ? (
        <div
          className="lightbox-backdrop"
          role="presentation"
          onClick={closeLightbox}
        >
          <button
            type="button"
            className="lightbox-close"
            onClick={closeLightbox}
            aria-label="Fechar"
          >
            ×
          </button>
          <div
            className="lightbox-inner"
            role="dialog"
            aria-modal="true"
            aria-label={lightboxItem.title}
            onClick={(e) => e.stopPropagation()}
          >
            {showPrevLightbox && (
              <button
                type="button"
                className="lightbox-nav lightbox-nav--prev"
                aria-label="Imagem anterior"
                onClick={(e) => {
                  e.stopPropagation()
                  openPrevLightbox()
                }}
              >
                ‹
              </button>
            )}

            {lightboxItem.type === 'video' ? (
              <video
                className="lightbox-media"
                controls
                autoPlay
                playsInline
                src={lightboxItem.src}
              />
            ) : (
              <LightboxImage key={lightboxItem.src} item={lightboxItem} useMedium={config?.useMediumImages !== false} />
            )}

            {lightboxItem.src && lightboxItem.medium && lightboxItem.medium !== lightboxItem.src ? (
              <a
                className="lightbox-original-link"
                href={lightboxItem.src}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                Abrir original
              </a>
            ) : null}

            {showNextLightbox && (
              <button
                type="button"
                className="lightbox-nav lightbox-nav--next"
                aria-label="Próxima imagem"
                onClick={(e) => {
                  e.stopPropagation()
                  openNextLightbox()
                }}
              >
                ›
              </button>
            )}
          </div>
        </div>
      ) : null}
    </>
  )
}

function getPageSource(dataIndex, selectedCategory, page) {
  if (!dataIndex?.pages) return null
  if (!selectedCategory) return dataIndex.pages[page - 1] || null
  const category = dataIndex.categories?.find((item) => item.name === selectedCategory)
  return category?.pages?.[page - 1] || null
}

function getTotalPages(dataIndex, selectedCategory, itemCount) {
  if (!dataIndex?.pages) return Math.ceil(itemCount / ITEMS_PER_PAGE)
  if (!selectedCategory) return dataIndex.totalPages || dataIndex.pages.length || 1
  const category = dataIndex.categories?.find((item) => item.name === selectedCategory)
  return category?.totalPages || category?.pages?.length || 1
}

function GalleryVideoThumbnail({ item }) {
  const [previewError, setPreviewError] = useState(false)
  const previewSrc = getVideoPreviewSrc(item.thumb)
  const showImagePreview = previewSrc && !previewError

  return (
    <div
      className={`gallery-video-thumb ${showImagePreview ? 'has-thumb' : 'fallback'}`}
      aria-hidden="true"
    >
      {showImagePreview ? (
        <img
          className="gallery-video-thumb-image"
          src={previewSrc}
          alt={`Prévia de vídeo: ${item.title}`}
          loading="lazy"
          decoding="async"
          onError={() => setPreviewError(true)}
        />
      ) : (
        <div className="gallery-video-thumb-placeholder" />
      )}

      <div className="gallery-video-thumb-overlay" />
      <div className="gallery-video-thumb-label">Vídeo</div>
    </div>
  )
}

function GalleryImage({ item, useThumbnails = true, onOpen }) {
  const candidates = useThumbnails ? imageCandidates(item) : [item.src]
  const width = item.tw || 600
  const height = item.th || 450

  return (
    <button
      type="button"
      className="gallery-media-trigger"
      onClick={() => onOpen(item)}
      aria-label={`Ampliar imagem: ${item.title}`}
    >
      <ProgressiveImage key={candidates.join('|')} candidates={candidates}
          className="gallery-media"
          alt={item.title || ''}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          sizes="(max-width: 640px) 90vw, (max-width: 1120px) 46vw, 340px"
        />
    </button>
  )
}
function LightboxImage({ item, useMedium }) {
  const candidates = useMedium ? imageCandidates(item, 'medium') : [item.src]
  return <ProgressiveImage key={candidates.join('|')} candidates={candidates} pictureClass="lightbox-picture"
        className="lightbox-media"
        alt={item.title}
        decoding="async"
      />
}

function ProgressiveImage({ candidates, pictureClass, ...props }) {
  const [attempt, setAttempt] = useState(0)
  const src = candidates[attempt]
  if (!src) return <span className="gallery-image-unavailable" role="img" aria-label={props.alt || 'Imagem indisponível'}>Imagem indisponível</span>
  const webp = /\.webp(?:\?|$)/i.test(src) && candidates[attempt + 1]
  return <picture className={pictureClass}>
    {webp ? <source srcSet={src} type="image/webp" /> : null}
    <img {...props} src={webp ? candidates[attempt + 1] : src} onError={() => setAttempt(value => value + 1)} />
  </picture>
}
