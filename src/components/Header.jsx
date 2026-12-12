import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import logoIcon from '../imagens/icones/logo-header.webp'
import ThemeToggle from './ThemeToggle'
import './Header.css'

const LINKS = [
  { to: '/', label: 'Início', end: true },
  { to: '/boston', label: 'Boston', city: 'boston' },
  { to: '/newyork', label: 'New York', city: 'newyork' },
  { to: '/retorno', label: 'De volta ao Brasil', city: 'retorno' },
]

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  // Fecha o menu com Esc (e ao escolher um link, no onClick).
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (event) => event.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <NavLink to="/" className="site-header__logo" onClick={closeMenu}>
          <img src={logoIcon} alt="" width="36" height="36" />
          <span>Intercâmbio - CPS</span>
        </NavLink>

        <div className="site-header__actions">
          <ThemeToggle />
          <button
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuOpen}
            aria-controls="menu-principal"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        <nav id="menu-principal" className={`site-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Principal">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              data-city={link.city}
              className={({ isActive }) => `site-nav__link ${isActive ? 'is-active' : ''}`}
              onClick={closeMenu}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  )
}
