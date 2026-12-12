import { useEffect } from 'react'

const SITE = 'Meu intercâmbio cultural'

function setMeta(selector, attribute, value) {
  let element = document.head.querySelector(selector)
  if (!element) {
    element = document.createElement('meta')
    const [, key, name] = selector.match(/\[(\w+)="([^"]+)"\]/) || []
    if (key) element.setAttribute(key, name)
    document.head.appendChild(element)
  }
  element.setAttribute(attribute, value)
}

/** Título e descrição por rota (inclui Open Graph). `noindex` para a página 404. */
export function useDocumentMeta({ title, description, noindex = false }) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE}` : `${SITE} | Boston e New York`
    document.title = fullTitle
    setMeta('meta[property="og:title"]', 'content', fullTitle)
    if (description) {
      setMeta('meta[name="description"]', 'content', description)
      setMeta('meta[property="og:description"]', 'content', description)
    }
    const robots = document.head.querySelector('meta[name="robots"]')
    if (noindex) setMeta('meta[name="robots"]', 'content', 'noindex')
    else robots?.remove()
  }, [title, description, noindex])
}
