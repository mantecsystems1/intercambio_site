import { formatNumber, formatPeriod } from '../../lib/gallery'
import Selo from '../Selo'

export default function GalleryHeader({ city, index }) {
  const stats = index
    ? [
        `${formatNumber(index.photos ?? index.totalItems)} fotos`,
        index.videos ? `${formatNumber(index.videos)} vídeos` : null,
        formatPeriod(index.firstDate, index.lastDate),
      ].filter(Boolean)
    : []

  return (
    <header className="gallery-header container">
      <div className="gallery-header__text">
        <p className="kicker">{city.kicker}</p>
        <h1 className="gallery-header__title">{city.name}</h1>
        <p className="gallery-header__subtitle">{city.subtitle}</p>
        <p className="gallery-header__stats" aria-live="polite">
          {stats.length ? (
            stats.map((stat) => <span key={stat}>{stat}</span>)
          ) : (
            <span className="gallery-header__stats-placeholder">Carregando números…</span>
          )}
        </p>
      </div>
      {city.selo ? <Selo city={city.selo} className="gallery-header__selo" /> : null}
    </header>
  )
}
