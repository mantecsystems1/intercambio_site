import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchJson, getConfig, mapLimit, withSignal } from '../lib/api'
import { pageSource, totalItemsFor, totalPagesFor } from '../lib/gallery'
import { resolveMediaUrls } from '../utils/mediaUrl'

function mediaBase(config) {
  const raw = config?.mediaBaseUrl
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
}

const INITIAL = { key: null, status: 'loading', index: null, items: [], loadedPages: 0, error: null }

/**
 * Busca o índice da galeria e as páginas de itens (JSON paginado já gerado no build).
 *
 * - Um único efeito por (dataUrl, categoria): nada de recarregamentos encadeados.
 * - `initialPages` (vindo de ?pagina=) só é lido no início de cada carga, para restaurar a posição.
 * - As URLs de mídia são resolvidas uma vez por item. Os derivados (WebP etc.) já vêm
 *   preenchidos no JSON pelo build-gallery-data.cjs.
 */
export function useGalleryData(dataUrl, categorySlug, initialPages = 1) {
  const [state, setState] = useState(INITIAL)
  // Lido só quando a carga começa: rolar e atualizar ?pagina= não dispara nova carga.
  const initialPagesRef = useRef(initialPages)
  initialPagesRef.current = initialPages
  const contextRef = useRef(null)
  const loadingMoreRef = useRef(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const key = `${dataUrl}|${categorySlug || ""}`

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadingMoreRef.current = false
    setLoadingMore(false)
    setState(INITIAL)

    async function load() {
      const [index, config] = await withSignal(
        Promise.all([fetchJson(dataUrl), getConfig()]),
        signal
      )
      const base = mediaBase(config)
      contextRef.current = { index, base, categorySlug }

      const total = totalPagesFor(index, categorySlug)
      const wanted = Math.max(1, Math.min(initialPagesRef.current, total || 1))
      const sources = Array.from({ length: wanted }, (_, i) => pageSource(index, categorySlug, i + 1)).filter(
        Boolean
      )
      const pages = await withSignal(
        mapLimit(sources, 4, (source) => fetchJson(source.path)),
        signal
      )
      const items = resolveMediaUrls(pages.flatMap((page) => page.items || []), base)
      setState({ key, status: 'ready', index, items, loadedPages: sources.length, error: null })
    }

    load().catch((error) => {
      if (signal.aborted) return
      setState({ ...INITIAL, key, status: 'error', error })
    })
    return () => controller.abort()
  }, [dataUrl, categorySlug, key])

  const loadMore = useCallback(async () => {
    const context = contextRef.current
    if (!context || loadingMoreRef.current) return false
    const next = state.loadedPages + 1
    const source = pageSource(context.index, context.categorySlug, next)
    if (!source || state.status !== 'ready') return false
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const page = await fetchJson(source.path)
      if (contextRef.current !== context) return false
      const items = resolveMediaUrls(page.items || [], context.base)
      setState((previous) =>
        previous.loadedPages + 1 === next
          ? { ...previous, items: previous.items.concat(items), loadedPages: next }
          : previous
      )
      return true
    } catch {
      return false
    } finally {
      if (contextRef.current === context) {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }, [state.loadedPages, state.status])

  // Enquanto a nova carga não termina, não devolve itens de outra categoria.
  const current = state.key === key ? state : { ...INITIAL, index: state.index }
  const totalPages = totalPagesFor(current.index, categorySlug)
  return {
    ...current,
    loadingMore,
    loadMore,
    totalPages,
    totalItems: totalItemsFor(current.index, categorySlug),
    hasMore: current.status === 'ready' && current.loadedPages < totalPages,
  }
}
