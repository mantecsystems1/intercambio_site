import { Link } from 'react-router-dom'
import Picture from '../components/Picture'
import Selo from '../components/Selo'
import { CITIES } from '../data/cities'
import summary from '../data/summary.json'
import { useDocumentMeta } from '../hooks/useDocumentMeta'
import { formatNumber, formatPeriod } from '../lib/gallery'
import { categoryIcon } from '../utils/mediaUrl'
import './Home.css'

const byCity = Object.fromEntries(summary.cities.map((city) => [city.city, city]))

const MOSAIC = [
  { name: 'mosaico-1', alt: 'Barcos no píer de Boston' },
  { name: 'mosaico-3', alt: 'Estátua da Liberdade vista do barco' },
  { name: 'mosaico-2', alt: 'Formatura no EC College' },
  { name: 'mosaico-5', alt: 'Biblioteca de pedra em Quincy' },
  { name: 'mosaico-4', alt: 'Times Square à noite' },
  { name: 'mosaico-6', alt: 'Little Island, no píer de New York' },
]

function categoryDate(city, slug) {
  return byCity[city]?.categories.find((category) => category.slug === slug)?.firstDate
}

const TIMELINE = [
  { label: 'Começo', city: 'boston', slug: 'comeco', date: categoryDate('boston', 'comeco') },
  {
    label: 'Desembarque em Boston',
    city: 'boston',
    slug: 'desembarque-em-boston',
    date: categoryDate('boston', 'desembarque-em-boston'),
  },
  { label: 'EC College', city: 'boston', slug: 'ec-college', date: categoryDate('boston', 'ec-college') },
  { label: 'Harvard e MIT', city: 'boston', slug: 'm-i-t', date: categoryDate('boston', 'm-i-t') },
  { label: 'New York', city: 'newyork', slug: null, date: byCity.newyork?.firstDate },
  {
    label: 'Freedom Trail',
    city: 'boston',
    slug: 'freedom-trail',
    date: categoryDate('boston', 'freedom-trail'),
  },
  { label: 'De volta ao Brasil', city: 'retorno', slug: null, date: byCity.retorno?.firstDate },
]

const TOTAL = summary.cities.reduce((sum, city) => sum + city.totalItems, 0)
const FIRST = summary.cities.map((city) => city.firstDate).sort()[0]
const LAST = summary.cities
  .map((city) => city.lastDate)
  .sort()
  .at(-1)

export default function Home() {
  useDocumentMeta({
    title: null,
    description:
      'Diário de viagem em fotos e vídeos de um intercâmbio cultural em Boston e New York, com a volta ao Brasil.',
  })

  return (
    <>
      <section className="hero container">
        <div className="hero__text">
          <p className="kicker reveal">Diário de intercâmbio · {FIRST?.slice(0, 4)}</p>
          <h1 className="hero__title reveal">
            Meu intercâmbio <em>cultural</em>
          </h1>
          <p className="hero__lead reveal">
            Uma breve jornada pelas minhas experiências em <strong>Boston</strong> e <strong>New York</strong>
            , duas cidades que me inspiraram com sua história, arquitetura e energia.
          </p>
          <div className="hero__cta reveal">
            <Link className="btn" to="/boston" data-city="boston">
              Ver Boston
            </Link>
            <Link className="btn btn--ghost" to="/newyork">
              Ver New York
            </Link>
          </div>
          <p className="hero__stats reveal">
            <span>{formatNumber(TOTAL)} fotos e vídeos</span>
            <span>3 galerias</span>
            <span>{formatPeriod(FIRST, LAST)}</span>
          </p>
        </div>

        <div className="hero__mosaic">
          {MOSAIC.map((photo, index) => (
            <figure key={photo.name} className="polaroid">
              <Picture
                name={photo.name}
                alt={photo.alt}
                sizes="(max-width: 700px) 30vw, 200px"
                priority={index === 0}
              />
            </figure>
          ))}
        </div>
      </section>

      <section className="destinos container" aria-labelledby="destinos-titulo">
        <div className="section-head">
          <p className="kicker">Os destinos</p>
          <h2 id="destinos-titulo">Três capítulos da viagem</h2>
        </div>
        <ul className="destinos__list">
          {CITIES.map((city) => {
            const data = byCity[city.slug]
            const top = (data?.categories || [])
              .slice()
              .sort((a, b) => b.count - a.count)
              .slice(0, 3)
            return (
              <li key={city.slug} className="destino" data-city={city.slug}>
                <Link to={city.path} className="destino__link">
                  <div className="destino__media">
                    <Picture
                      name={`card-${city.slug}`}
                      alt=""
                      sizes="(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 380px"
                    />
                    {city.selo ? <Selo city={city.selo} className="destino__selo" sizes="96px" /> : null}
                  </div>
                  <div className="destino__body">
                    {data ? (
                      <p className="destino__period">{formatPeriod(data.firstDate, data.lastDate)}</p>
                    ) : null}
                    <h3 className="destino__title">{city.name}</h3>
                    <p className="destino__teaser">{city.teaser}</p>
                    {data ? (
                      <p className="destino__stats">
                        <span>{formatNumber(data.photos)} fotos</span>
                        {data.videos ? <span>{formatNumber(data.videos)} vídeos</span> : null}
                      </p>
                    ) : null}
                    {top.length > 1 ? (
                      <ul className="destino__tags" aria-label="Principais categorias">
                        {top.map((category) => (
                          <li key={category.slug}>
                            <span aria-hidden="true">{categoryIcon(category.name)}</span> {category.label}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <span className="destino__cta">
                      Ver galeria <span aria-hidden="true">→</span>
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="timeline container" aria-labelledby="timeline-titulo">
        <div className="section-head">
          <p className="kicker">Linha do tempo</p>
          <h2 id="timeline-titulo">A viagem, passo a passo</h2>
        </div>
        <ol className="timeline__list">
          {TIMELINE.map((step) => (
            <li key={step.label} className="timeline__step" data-city={step.city}>
              <Link
                to={{ pathname: `/${step.city}`, search: step.slug ? `?categoria=${step.slug}` : '' }}
                className="timeline__link"
              >
                <span className="timeline__date">{formatPeriod(step.date, step.date)}</span>
                <span className="timeline__label">{step.label}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
