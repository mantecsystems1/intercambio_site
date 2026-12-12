// Proporções fixas (retrato e paisagem) para a grade "fantasma" enquanto os dados chegam.
const RATIOS = [0.75, 1.33, 0.75, 0.75, 1.33, 0.75, 1.33, 0.75, 0.75, 0.75, 1.33, 0.75]

export default function GallerySkeleton() {
  return (
    <div className="gallery-grid" role="status" aria-label="Carregando galeria">
      <section className="grid-section">
        <p className="grid-section__title grid-section__title--skeleton" aria-hidden="true" />
        <ul className="grid-section__items">
          {RATIOS.map((ratio, index) => (
            <li key={index} className="tile tile--skeleton" style={{ '--ar': ratio }} aria-hidden="true" />
          ))}
        </ul>
      </section>
    </div>
  )
}
