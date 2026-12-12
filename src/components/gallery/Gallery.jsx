import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import GalleryHeader from './GalleryHeader'
import GalleryFilters from './GalleryFilters'
import GalleryGrid from './GalleryGrid'
import GallerySkeleton from './GallerySkeleton'
import Lightbox from './Lightbox'
import { useGalleryData } from '../../hooks/useGalleryData'
import { useScrollMemory } from '../../hooks/useScrollMemory'
import { useDocumentMeta } from '../../hooks/useDocumentMeta'
import {
  formatNumber,
  galleryParamsWith,
  itemId,
  parseGalleryParams,
  sortCategoriesChronologically,
} from '../../lib/gallery'
import './Gallery.css'

/**
 * Página de galeria. O estado (categoria, quantas páginas foram carregadas e a foto aberta)
 * mora na URL: ?categoria=harvard&pagina=3&foto=IMG_5419.JPG — recarregar, voltar e
 * compartilhar o link funcionam.
 */
export default function Gallery({ city }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { categoria, pagina, foto } = parseGalleryParams(searchParams)
  const data = useGalleryData(city.dataUrl, categoria, pagina)
  const { status, index, items, loadedPages, hasMore, loadMore, loadingMore, totalItems } = data
  const sentinelRef = useRef(null)

  const categories = useMemo(() => sortCategoriesChronologically(index?.categories), [index])
  const activeCategory = categories.find((category) => category.slug === categoria) || null

  useDocumentMeta({
    title: activeCategory ? `${activeCategory.label} · ${city.name}` : city.name,
    description: city.description,
  })
  // Recarregar ou voltar (POP) restaura a rolagem; trocar de categoria leva ao topo da grade.
  useScrollMemory(`${location.pathname}?${categoria || ''}`, status === 'ready', {
    restore: navigationType === 'POP',
    fallback: () => {
      const top = document.querySelector('.gallery-body')?.getBoundingClientRect().top ?? 0
      const offset = window.scrollY + top - 140
      if (window.scrollY > offset) window.scrollTo({ top: Math.max(0, offset), behavior: 'instant' })
    },
  })

  // Mantém ?pagina= em dia conforme a rolagem infinita carrega páginas (sem criar histórico).
  useEffect(() => {
    if (status !== 'ready' || loadedPages === pagina) return
    setSearchParams((current) => galleryParamsWith(current, { pagina: loadedPages }), {
      replace: true,
      preventScrollReset: true,
      state: location.state,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage às páginas carregadas
  }, [loadedPages, status])

  // Rolagem infinita: carrega a próxima página quando o fim da grade se aproxima.
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore || !('IntersectionObserver' in window)) return undefined
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), {
      rootMargin: '1200px 0px',
    })
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, loadMore, items.length])

  const makeCategorySearch = useCallback(
    (slug) => `?${galleryParamsWith(new URLSearchParams(), { categoria: slug })}`,
    []
  )

  // Lightbox: abrir cria uma entrada no histórico (o "voltar" do celular fecha a foto).
  const openItem = useCallback(
    (id) => {
      setSearchParams((current) => galleryParamsWith(current, { foto: id }), {
        preventScrollReset: true,
        state: { lightbox: true },
      })
    },
    [setSearchParams]
  )

  const closeLightbox = useCallback(() => {
    if (location.state?.lightbox) navigate(-1)
    else
      setSearchParams((current) => galleryParamsWith(current, { foto: null }), {
        replace: true,
        preventScrollReset: true,
      })
  }, [location.state, navigate, setSearchParams])

  const lightboxIndex = foto ? items.findIndex((item) => itemId(item) === foto) : -1

  const navigateLightbox = useCallback(
    (delta) => {
      const target = items[lightboxIndex + delta]
      if (!target) return
      setSearchParams((current) => galleryParamsWith(current, { foto: itemId(target) }), {
        replace: true,
        preventScrollReset: true,
        state: location.state,
      })
      // Mantém a miniatura correspondente visível atrás do diálogo.
      document
        .querySelector(`[data-item-id="${CSS.escape(itemId(target))}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'instant' })
    },
    [items, lightboxIndex, location.state, setSearchParams]
  )

  return (
    <div className="gallery-page" data-city={city.slug}>
      <GalleryHeader city={city} index={index} />

      {categories.length > 1 ? (
        <GalleryFilters
          categories={categories}
          active={categoria}
          totalItems={index?.totalItems || 0}
          makeSearch={makeCategorySearch}
        />
      ) : null}

      <div className="container gallery-body">
        {status === 'loading' ? <GallerySkeleton /> : null}

        {status === 'error' ? (
          <div className="gallery-message" role="alert">
            <h2>Não foi possível carregar a galeria</h2>
            <p>Verifique sua conexão e tente de novo.</p>
            <button type="button" className="btn" onClick={() => window.location.reload()}>
              Tentar novamente
            </button>
          </div>
        ) : null}

        {status === 'ready' && items.length === 0 ? (
          <div className="gallery-message">
            <h2>Nenhuma mídia encontrada</h2>
            {categoria ? (
              <p>
                Esta categoria não existe ou está vazia. <Link to={{ search: '' }}>Ver todas as fotos</Link>.
              </p>
            ) : null}
          </div>
        ) : null}

        {status === 'ready' && items.length > 0 ? (
          <>
            <GalleryGrid items={items} byCategory={!categoria} onOpen={openItem} />
            <div ref={sentinelRef} className="gallery-sentinel" aria-hidden="true" />
            <div className="gallery-more">
              <p aria-live="polite">
                Mostrando {formatNumber(items.length)} de {formatNumber(totalItems)}
              </p>
              {hasMore ? (
                <button type="button" className="btn btn--ghost" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? 'Carregando…' : 'Carregar mais'}
                </button>
              ) : (
                <p className="gallery-more__end">Fim da galeria</p>
              )}
            </div>
          </>
        ) : null}
      </div>

      {lightboxIndex >= 0 ? (
        <Lightbox
          items={items}
          index={lightboxIndex}
          total={totalItems}
          hasMore={hasMore}
          onLoadMore={loadMore}
          onNavigate={navigateLightbox}
          onClose={closeLightbox}
        />
      ) : null}
    </div>
  )
}
