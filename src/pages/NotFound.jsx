import { Link } from 'react-router-dom'
import { useDocumentMeta } from '../hooks/useDocumentMeta'
import './NotFound.css'

export default function NotFound() {
  useDocumentMeta({
    title: 'Página não encontrada',
    description: 'A página procurada não existe neste diário de intercâmbio.',
    noindex: true,
  })

  return (
    <section className="not-found container">
      <p className="kicker">Erro 404</p>
      <h1>Esta página se perdeu no caminho</h1>
      <p>O endereço pode ter mudado ou estar digitado errado. Que tal voltar para uma das galerias?</p>
      <div className="not-found__links">
        <Link className="btn" to="/">
          Ir para o início
        </Link>
        <Link className="btn btn--ghost" to="/boston">
          Boston
        </Link>
        <Link className="btn btn--ghost" to="/newyork">
          New York
        </Link>
        <Link className="btn btn--ghost" to="/retorno">
          De volta ao Brasil
        </Link>
      </div>
    </section>
  )
}
