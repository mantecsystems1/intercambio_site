import { memo, useState } from 'react'
import ProgressiveImage from './ProgressiveImage'
import { altText, aspectRatio, itemId } from '../../lib/gallery'
import { imageCandidates } from '../../utils/imageCandidates'

const canHover =
  typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

function GalleryItem({ item, onOpen, eager = false }) {
  const [preview, setPreview] = useState(false)
  const video = item.type === 'video'
  const label = altText(item)
  const id = itemId(item)

  return (
    <li className={`tile ${video ? 'tile--video' : ''}`} style={{ '--ar': aspectRatio(item).toFixed(4) }}>
      <button
        type="button"
        className="tile__button"
        data-item-id={id}
        aria-label={`Ampliar ${label}`}
        onClick={() => onOpen(id)}
        onPointerEnter={video && canHover ? () => setPreview(true) : undefined}
        onPointerLeave={video && canHover ? () => setPreview(false) : undefined}
      >
        {video ? (
          <span className="tile__video-cover" aria-hidden="true">
            {preview ? (
              <video className="tile__media" src={item.src} muted autoPlay loop playsInline />
            ) : null}
          </span>
        ) : (
          <ProgressiveImage
            className="tile__media"
            candidates={imageCandidates(item)}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            width={item.tw || undefined}
            height={item.th || undefined}
          />
        )}
        {video ? (
          <span className="tile__play" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
            Vídeo
          </span>
        ) : null}
        {item.motion ? (
          <span className="tile__badge" title="Live Photo" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="3" />
              <circle cx="12" cy="12" r="6.5" />
              <circle cx="12" cy="12" r="10" strokeDasharray="1.5 2.2" />
            </svg>
          </span>
        ) : null}
      </button>
    </li>
  )
}

export default memo(GalleryItem)
