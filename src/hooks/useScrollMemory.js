import { useEffect, useLayoutEffect, useRef } from 'react'

const PREFIX = 'rolagem:'

function read(key) {
  try {
    const value = Number(sessionStorage.getItem(PREFIX + key))
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(PREFIX + key, String(Math.round(value)))
  } catch {
    /* sem sessionStorage: ignora */
  }
}

/**
 * Guarda a posição de rolagem por chave (rota + categoria) e a restaura quando o
 * conteúdo fica pronto. Funciona ao recarregar a página e ao voltar no histórico.
 * `restore: false` (navegação nova, não "voltar") ignora a posição guardada.
 * Sem posição a restaurar, chama `fallback` (ex.: levar o topo da grade para a vista).
 */
export function useScrollMemory(key, ready, { restore = true, fallback } = {}) {
  const restoreRef = useRef(restore)
  const fallbackRef = useRef(fallback)
  useLayoutEffect(() => {
    restoreRef.current = restore
    fallbackRef.current = fallback
  })
  const restoredRef = useRef(null)

  useEffect(() => {
    if (!ready || restoredRef.current === key) return
    restoredRef.current = key
    const saved = restoreRef.current ? read(key) : 0
    requestAnimationFrame(() => {
      if (saved) window.scrollTo({ top: saved, behavior: 'instant' })
      else fallbackRef.current?.()
    })
  }, [key, ready])

  useEffect(() => {
    if (!ready) return undefined
    let frame = 0
    const save = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => write(key, window.scrollY))
    }
    window.addEventListener('scroll', save, { passive: true })
    window.addEventListener('pagehide', save)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', save)
      window.removeEventListener('pagehide', save)
    }
  }, [key, ready])
}
