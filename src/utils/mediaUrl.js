import { applyDerivativeManifest } from './imageCandidates.js'

function resolveToBaseUrl(url, base) {
  const encodePath = (p) =>
    p
      .split('/')
      .map((s) => encodeURIComponent(s))
      .join('/')
  if (!url) return url
  if (url.startsWith('media/')) {
    return base + '/' + encodePath(url.slice(6))
  }
  if (url.includes('portalmantec.com.br/media/intercambio/')) {
    const pathMatch = url.match(/portalmantec\.com\.br\/media\/intercambio\/(.+?)(?:\?|$)/)
    if (pathMatch) {
      const pathSegment = pathMatch[1]
      return base + '/' + (pathSegment.includes('%') ? pathSegment : encodePath(pathSegment))
    }
  }
  if (url.includes('portalmantec.com.br/galeria/')) {
    const pathMatch = url.match(/portalmantec\.com\.br\/galeria\/(.+?)(?:\?|$)/)
    if (pathMatch) {
      const pathSegment = pathMatch[1]
      return base + '/' + (pathSegment.includes('%') ? pathSegment : encodePath(pathSegment))
    }
  }
  return url
}

function resolveThumbUrl(thumb, src, type, base) {
  const imageExt = /\.(jpe?g|png|webp|avif|gif|svg)(?:\?|$)/i
  const videoExt = /\.(mov|mp4|webm)(?:\?|$)/i

  if (!thumb) return ''
  if (imageExt.test(thumb)) return resolveToBaseUrl(thumb, base)
  if (videoExt.test(thumb)) {
    return resolveToBaseUrl(thumb.replace(videoExt, '.jpg'), base)
  }
  if (thumb !== src) return resolveToBaseUrl(thumb, base)
  return type === 'video' ? '' : resolveToBaseUrl(src, base)
}

export function resolveMediaUrls(items, mediaBaseUrl, manifest) {
  if (mediaBaseUrl == null || String(mediaBaseUrl).trim() === '')
    return items.map((item) => applyDerivativeManifest(item, manifest))
  const base = String(mediaBaseUrl).replace(/\/$/, '')

  return items.map((item) => {
    const src = item.src || ''
    const resolvedSrc = resolveToBaseUrl(src, base)
    const thumb = item.thumb || ''
    const resolvedThumb =
      resolveThumbUrl(thumb, src, item.type, base) || (item.type === 'video' ? '' : resolvedSrc)
    const medium = item.medium || ''
    const thumbWebp = item.thumbWebp || ''
    const mediumWebp = item.mediumWebp || ''
    const resolvedMedium = medium ? resolveToBaseUrl(medium, base) : resolvedSrc
    const resolvedThumbWebp = thumbWebp ? resolveToBaseUrl(thumbWebp, base) : ''
    const resolvedMediumWebp = mediumWebp ? resolveToBaseUrl(mediumWebp, base) : ''
    return applyDerivativeManifest(
      {
        ...item,
        src: resolvedSrc,
        thumb: resolvedThumb,
        thumbWebp: resolvedThumbWebp,
        medium: resolvedMedium,
        mediumWebp: resolvedMediumWebp,
      },
      manifest
    )
  })
}

/**
 * URL segura para usar em href: aceita só endereços relativos, http: e https:. Qualquer outro
 * esquema (javascript:, data: etc.) vira undefined, e o React deixa o link sem href.
 */
export function safeHref(url) {
  if (typeof url !== 'string' || url.trim() === '') return undefined
  try {
    const { protocol } = new URL(url, 'https://base.invalid/')
    return protocol === 'https:' || protocol === 'http:' ? url : undefined
  } catch {
    return undefined
  }
}

export function getVideoMimeType(src) {
  if (!src) return 'video/mp4'
  const ext = (src.split('?')[0].split('.').pop() || '').toLowerCase()
  if (ext === 'mov') return 'video/quicktime'
  if (ext === 'webm') return 'video/webm'
  return 'video/mp4'
}

export function formatDate(dateString) {
  if (!dateString) return '–'
  return new Date(dateString).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const CATEGORY_ICONS = {
  Acomodações: '🏠',
  'Cientistas Cristãos': '⛪',
  Começo: '🚀',
  'Desembarque em Boston': '✈️',
  diversas: '📸',
  'EC College': '🎓',
  'Freedom Trail': '🛤️',
  Harvard: '🎓',
  'Igreja no Quincy': '⛪',
  'M.I.T': '🔬',
  'Memorial de Guerra': '🪦',
  Parque: '🌳',
  Partida: '✈️',
  'Central Park': '🌳',
  Downtown: '🏙️',
  'Empire State Building': '🏢',
  'Estatua da Liberdade': '🗽',
  'Memorial world Trade Center': '🕊️',
  Pier: '⚓',
  Ponte: '🌉',
  'times square': '🌃',
  Videos: '🎥',
  Viagem: '✈️',
  Retorno: '🇧🇷',
  'Ruas de Boston': '🚶',
  'Primeiro Tratejo à escola': '🚌',
  'Proximidades da escola': '📍',
  'Quincy Center': '🏛️',
  'Suprema Corte Michigan': '⚖️',
  'Pizza em estabelecimento na John Adams': '🍕',
}

export function categoryIcon(name) {
  return CATEGORY_ICONS[name] || '📷'
}

export const DEVICE_ICONS = {
  'Samsung A50': '📱',
  'iPhone 16': '📱',
  Desconhecido: '📷',
}
