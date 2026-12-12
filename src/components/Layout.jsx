import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from './Header'
import Footer from './Footer'
import { cityFromPath } from '../data/cities'
import './Layout.css'

export default function Layout() {
  const { pathname } = useLocation()
  const [showBackToTop, setShowBackToTop] = useState(false)

  // Cor de destaque da rota atual (tokens.css: [data-city]).
  useEffect(() => {
    document.documentElement.dataset.city = cityFromPath(pathname)?.slug || 'home'
  }, [pathname])

  // Ao trocar de página, volta ao topo (a galeria restaura a própria posição depois).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])

  useEffect(() => {
    const handleScroll = () => setShowBackToTop(window.scrollY > 600)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo" tabIndex={-1} className="site-main">
        <Outlet />
      </main>
      <button
        className={`back-to-top ${showBackToTop ? 'is-visible' : ''}`}
        type="button"
        aria-label="Voltar ao topo"
        tabIndex={showBackToTop ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
      <Footer />
    </>
  )
}
