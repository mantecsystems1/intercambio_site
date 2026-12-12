import { optimizedImage } from '../data/optimizedImages'

/** <picture> com AVIF e WebP responsivos para as imagens locais otimizadas. */
export default function Picture({ name, alt, sizes, className, priority = false, ...props }) {
  const image = optimizedImage(name)
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={image.avif} sizes={sizes} />
      <source type="image/webp" srcSet={image.webp} sizes={sizes} />
      <img
        src={image.src}
        alt={alt}
        width={image.width}
        height={image.height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding={priority ? 'sync' : 'async'}
        {...props}
      />
    </picture>
  )
}
