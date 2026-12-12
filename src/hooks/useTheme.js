import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'tema'
const THEME_COLORS = { light: '#f6f1e7', dark: '#14120f' }

function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function savedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', THEME_COLORS[theme])
  })
}

/**
 * Tema claro/escuro. Segue o sistema (prefers-color-scheme) até a pessoa escolher;
 * a escolha fica guardada em localStorage. O index.html aplica o tema antes da pintura.
 */
export function useTheme() {
  const [theme, setTheme] = useState(
    () => savedTheme() || document.documentElement.dataset.theme || systemTheme()
  )

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!media) return undefined
    const onChange = () => {
      if (!savedTheme()) setTheme(systemTheme())
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        /* modo privado: só não guarda */
      }
      return next
    })
  }, [])

  return { theme, toggle }
}
