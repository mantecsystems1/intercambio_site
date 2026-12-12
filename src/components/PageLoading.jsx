import './PageLoading.css'

export default function PageLoading({ label = 'Carregando…' }) {
  return (
    <div className="page-loading container" role="status">
      <span className="page-loading__dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
