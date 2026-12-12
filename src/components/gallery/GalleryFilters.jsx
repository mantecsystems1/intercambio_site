import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { formatNumber } from '../../lib/gallery'
import { categoryIcon } from '../../utils/mediaUrl'

/** Barra fixa e rolável de categorias, na ordem cronológica da viagem. */
export default function GalleryFilters({ categories, active, totalItems, makeSearch }) {
  const listRef = useRef(null)

  // Mantém a categoria ativa visível na barra.
  useEffect(() => {
    const list = listRef.current
    const current = list?.querySelector('[aria-current="true"]')
    if (!list || !current) return
    list.scrollLeft = current.parentElement.offsetLeft - (list.clientWidth - current.offsetWidth) / 2
  }, [active])

  return (
    <nav className="gallery-filters" aria-label="Categorias">
      <ul className="gallery-filters__list" ref={listRef}>
        <li>
          <Link
            className="chip"
            to={{ search: makeSearch(null) }}
            aria-current={active ? undefined : 'true'}
            preventScrollReset
          >
            <span aria-hidden="true">✦</span>
            Todas
            <span className="chip__count">{formatNumber(totalItems)}</span>
          </Link>
        </li>
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              className="chip"
              to={{ search: makeSearch(category.slug) }}
              aria-current={active === category.slug ? 'true' : undefined}
              preventScrollReset
            >
              <span aria-hidden="true">{categoryIcon(category.name)}</span>
              {category.label || category.name}
              <span className="chip__count">{formatNumber(category.count)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
