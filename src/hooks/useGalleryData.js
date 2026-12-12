import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fetchJson, getConfig, mapLimit, withSignal } from '../lib/api'
import { pageSource, totalItemsFor, totalPagesFor } from '../lib/gallery'
import { resolveMediaUrls } from '../utils/mediaUrl'

function mediaBase(config) {
  const raw = config?.mediaBaseUrl
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
}

const LOADING = { key: null, status: 'loading', index: null, items: [], loadedPages: 0, error: null }

/**
 * Busca o índice da galeria e as páginas de itens (JSON paginado gerado no build).
 *
 * - Um único efeito por (dataUrl, categoria): nada de recarregamentos encadeados.
 * - `initialPages` (vindo de ?pagina=) só é lido no início de cada carga, para restaurar
 *   a posição; atualizar ?pagina= durante a rolagem não dispara nova carga.
 * - As URLs de mídia são resolvidas uma vez por item. Os derivados (WebP etc.) já vêm
 *   preenchidos no JSON pelo build-gallery-data.cjs.
 * - Enquanto a carga de outra categoria não termina, o estado antigo não é devolvido.
 */
export function useGalleryData(dataUrl, categorySlug, initialPages = 1) {
  const key = `${dataUrl}|${categorySlug || ''}`
  const [state, setState] = useState(LOADING)
  const [loadingMoreKey, setLoadingMoreKey] = useState(null)
  const initialPagesRef = useRef(initialPages)
  const contextRef = useRef(null)
  const busyRef = useRef(false)

  useLayoutEffect(() => {
    initialPagesRef.current = initialPages
  })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    contextRef.current = null
    busyRef.current = false

    async function load() {
      const [index, config] = await withSignal(Promise.all([fetchJson(dataUrl), getConfig()]), signal)
      const base = mediaBase(config)
      const total = totalPagesFor(index, categorySlug)
      const wanted = Math.max(1, Math.min(initialPagesRef.current, total || 1))
      const sources = Array.from({ length: wanted }, (_, i) => pageSource(index, categorySlug, i + 1)).filter(
        Boolean
      )
      const pages = await withSignal(
        mapLimit(sources, 4, (source) => fetchJson(source.path)),
        signal
      )
      const items = resolveMediaUrls(
        pages.flatMap((page) => page.items || []),
        base
      )
      contextRef.current = { key, index, base, categorySlug }
      setState({ key, status: 'ready', index, items, loadedPages: sources.length, error: null })
    }

    load().catch((error) => {
      if (!signal.aborted) setState({ ...LOADING, key, status: 'error', error })
    })
    return () => controller.abort()
  }, [dataUrl, categorySlug, key])

  const current = state.key === key ? state : { ...LOADING, index: state.index }
  const totalPages = totalPagesFor(current.index, categorySlug)
  const { loadedPages, status } = current

  const loadMore = useCallback(async () => {
    const context = contextRef.current
    if (!context || context.key !== key || busyRef.current || status !== 'ready') return false
    const next = loadedPages + 1
    const source = pageSource(context.index, context.categorySlug, next)
    if (!source) return false
    busyRef.current = true
    setLoadingMoreKey(key)
    try {
      const page = await fetchJson(source.path)
      if (contextRef.current !== context) return false
      const items = resolveMediaUrls(page.items || [], context.base)
      setState((previous) =>
        previous.key === key && previous.loadedPages + 1 === next
          ? { ...previous, items: previous.items.concat(items), loadedPages: next }
          : previous
      )
      return true
    } catch {
      return false
    } finally {
      if (contextRef.current === context) {
        busyRef.current = false
        setLoadingMoreKey(null)
      }
    }
  }, [key, loadedPages, status])

  return {
    ...current,
    loadMore,
    loadingMore: loadingMoreKey === key,
    totalPages,
    totalItems: totalItemsFor(current.index, categorySlug),
    hasMore: status === 'ready' && loadedPages < totalPages,
  }
}
