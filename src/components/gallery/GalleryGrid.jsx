import { useMemo } from 'react'
import GalleryItem from './GalleryItem'
import { formatNumber, groupIntoSections } from '../../lib/gallery'
import { categoryIcon } from '../../utils/mediaUrl'

/**
 * Grade "justified rows": cada linha preenche a largura respeitando a proporção real de
 * cada foto (nada é cortado). Os itens são divididos em seções por dia e categoria.
 */
export default function GalleryGrid({ items, byCategory, onOpen }) {
  const sections = useMemo(() => groupIntoSections(items, { byCategory }), [items, byCategory])

  return (
    <div className="gallery-grid">
      {sections.map((section, sectionIndex) => {
        const headingId = `secao-${section.start}`
        const rawCategory = section.items[0]?.category
        return (
          <section key={section.key} className="grid-section" aria-labelledby={headingId}>
            <h2 id={headingId} className="grid-section__title">
              {byCategory && rawCategory ? (
                <span className="grid-section__icon" aria-hidden="true">
                  {categoryIcon(rawCategory)}
                </span>
              ) : null}
              <span>{section.title}</span>
              <span className="grid-section__count">
                {formatNumber(section.items.length)} {section.items.length === 1 ? 'item' : 'itens'}
              </span>
            </h2>
            <ul className="grid-section__items">
              {section.items.map((item, index) => (
                <GalleryItem
                  key={`${item.src}|${item.filename}`}
                  item={item}
                  onOpen={onOpen}
                  eager={sectionIndex === 0 && index < 4}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
