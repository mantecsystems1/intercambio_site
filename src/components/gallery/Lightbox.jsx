import { useEffect, useRef, useState } from 'react'
import ProgressiveImage from './ProgressiveImage'
import { categoryLabel, cleanTitle, formatDateTime, formatNumber, itemId } from '../../lib/gallery'
import { categoryIcon, getVideoMimeType, safeHref } from '../../utils/mediaUrl'
import { imageCandidates } from '../../utils/imageCandidates'
import './Lightbox.css'

const SWIPE_DISTANCE = 50

function preload(item) {
  if (!item || item.type === 'video') return
  const [first] = imageCandidates(item, 'medium')
  if (first) {
    const image = new Image()
    image.decoding = 'async'
    image.src = first
  }
}

/**
 * Visualizador em <dialog> nativo (showModal): o resto da página fica inerte, o foco
 * fica preso no diálogo e o Esc fecha. Ao fechar, o foco volta para a miniatura.
 */
export default function Lightbox({ items, index, total, hasMore, onLoadMore, onNavigate, onClose }) {
  const dialogRef = useRef(null)
  const pointerRef = useRef(null)
  // Zoom e Live Photo valem só para o item em que foram ligados.
  const [zoomedId, setZoomedId] = useState(null)
  const [motionId, setMotionId] = useState(null)
  const item = items[index]
  const prev = items[index - 1]
  const next = items[index + 1]
  const id = item ? itemId(item) : ''
  const zoomed = zoomedId === id
  const showMotion = motionId === id

  // Abre o diálogo e devolve o foco à miniatura ao desmontar.
  useEffect(() => {
    const dialog = dialogRef.current
    const opener = document.activeElement
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      const target =
        (opener?.isConnected && opener) || document.querySelector(`[data-item-id="${CSS.escape(id)}"]`)
      target?.focus?.({ preventScroll: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na montagem/desmontagem
  }, [])

  // Ao trocar de item: pré-carrega vizinhos e pede mais itens perto do fim.
  useEffect(() => {
    preload(next)
    preload(prev)
    if (hasMore && index >= items.length - 3) onLoadMore()
  }, [index, items.length, hasMore, next, prev, onLoadMore])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'ArrowLeft' && prev) onNavigate(-1)
      if (event.key === 'ArrowRight' && next) onNavigate(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, onNavigate])

  if (!item) return null

  const video = item.type === 'video'
  const title = cleanTitle(item) || categoryLabel(item)
  const when = formatDateTime(item.takenAt || item.date)

  const onPointerDown = (event) => {
    if (zoomed || event.pointerType === 'mouse') return
    pointerRef.current = { x: event.clientX, y: event.clientY }
  }
  const onPointerUp = (event) => {
    const start = pointerRef.current
    pointerRef.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0 && next) onNavigate(1)
      if (dx > 0 && prev) onNavigate(-1)
    } else if (dy > SWIPE_DISTANCE * 2 && Math.abs(dy) > Math.abs(dx)) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="lightbox"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        // Clique fora da mídia (no fundo) fecha.
        if (event.target === event.currentTarget || event.target.classList.contains('lightbox__stage'))
          onClose()
      }}
    >
      <div className="lightbox__top">
        <p className="lightbox__counter" aria-live="polite">
          {formatNumber(index + 1)} / {formatNumber(total)}
        </p>
        <button type="button" className="lightbox__close" onClick={onClose} aria-label="Fechar" autoFocus>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div
        className={`lightbox__stage ${zoomed ? 'is-zoomed' : ''}`}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (pointerRef.current = null)}
      >
        {video || showMotion ? (
          <video
            key={video ? item.src : item.motion}
            className="lightbox__media"
            controls={video}
            autoPlay
            loop={!video}
            muted={!video}
            playsInline
            preload="metadata"
          >
            <source
              src={video ? item.src : item.motion}
              type={getVideoMimeType(video ? item.src : item.motion)}
            />
            Seu navegador não conseguiu reproduzir este vídeo.{' '}
            <a href={safeHref(video ? item.src : item.motion)}>Baixe o arquivo</a>.
          </video>
        ) : (
          <ProgressiveImage
            key={item.src}
            className="lightbox__media"
            candidates={imageCandidates(item, 'medium')}
            alt={[title, categoryLabel(item), when].filter(Boolean).join(' · ')}
            decoding="async"
            onDoubleClick={() => setZoomedId(zoomed ? null : id)}
            title="Clique duas vezes para ampliar"
          />
        )}

        {prev ? (
          <button
            type="button"
            className="lightbox__nav lightbox__nav--prev"
            aria-label="Anterior"
            onClick={() => onNavigate(-1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : null}
        {next ? (
          <button
            type="button"
            className="lightbox__nav lightbox__nav--next"
            aria-label="Próxima"
            onClick={() => onNavigate(1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : null}
      </div>

      <div className="lightbox__caption">
        <p className="lightbox__title">
          {title === categoryLabel(item) ? (
            <span aria-hidden="true">{categoryIcon(item.category)} </span>
          ) : null}
          {title}
        </p>
        <p className="lightbox__meta">
          {when ? <span>{when}</span> : null}
          {title !== categoryLabel(item) ? (
            <span>
              <span aria-hidden="true">{categoryIcon(item.category)} </span>
              {categoryLabel(item)}
            </span>
          ) : null}
          {item.device && item.device !== 'Desconhecido' ? <span>{item.device}</span> : null}
        </p>
        <div className="lightbox__actions">
          {item.motion && !video ? (
            <button
              type="button"
              className="lightbox__action"
              aria-pressed={showMotion}
              onClick={() => setMotionId(showMotion ? null : id)}
            >
              {showMotion ? 'Ver foto' : 'Ver em movimento'}
            </button>
          ) : null}
          <a className="lightbox__action" href={safeHref(item.src)} target="_blank" rel="noreferrer">
            Abrir original
          </a>
          <a className="lightbox__action" href={safeHref(item.src)} download={item.filename || true}>
            Baixar
          </a>
        </div>
      </div>
    </dialog>
  )
}
