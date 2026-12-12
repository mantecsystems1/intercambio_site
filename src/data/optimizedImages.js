// Imagens geradas por scripts/optimize-images.cjs (AVIF + WebP, duas larguras cada).
import dimensions from '../imagens/otimizadas/dimensoes.json'

const files = import.meta.glob('../imagens/otimizadas/*.{avif,webp}', {
  eager: true,
  import: 'default',
})

/** { avif, webp } (srcset), src de fallback e dimensões para reservar espaço. */
export function optimizedImage(name) {
  const variants = Object.entries(files)
    .map(([path, url]) => {
      const match = path.match(new RegExp(`/${name}-(\\d+)\\.(avif|webp)$`))
      return match ? { width: Number(match[1]), format: match[2], url } : null
    })
    .filter(Boolean)
    .sort((a, b) => a.width - b.width)
  const srcSet = (format) =>
    variants
      .filter((variant) => variant.format === format)
      .map((variant) => `${variant.url} ${variant.width}w`)
      .join(', ')
  const webp = variants.filter((variant) => variant.format === 'webp')
  const size = dimensions[name] || { width: 4, height: 3 }
  return {
    avif: srcSet('avif'),
    webp: srcSet('webp'),
    src: webp[webp.length - 1]?.url,
    width: size.width,
    height: size.height,
  }
}
