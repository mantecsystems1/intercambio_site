import { useState } from 'react'

/**
 * <img> que tenta as URLs candidatas em ordem (WebP → JPEG → original) e só aparece,
 * com fade-in, quando carrega. O espaço fica reservado pelo contêiner (aspect-ratio).
 */
export default function ProgressiveImage({ candidates, alt, className = '', onFail, ...props }) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const src = candidates[attempt]

  if (!src) {
    return (
      <span
        className={`progressive-image is-missing ${className}`}
        role="img"
        aria-label={alt || 'Imagem indisponível'}
      >
        Imagem indisponível
      </span>
    )
  }

  return (
    <img
      {...props}
      key={src}
      src={src}
      alt={alt}
      className={`progressive-image ${loaded ? 'is-loaded' : ''} ${className}`}
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false)
        if (attempt + 1 >= candidates.length) onFail?.()
        setAttempt((value) => value + 1)
      }}
    />
  )
}
