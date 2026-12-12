export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <p className="site-footer__brand">Meu intercâmbio</p>
        <div className="site-footer__text">
          <p className="site-footer__notice">
            Este site apresenta registros pessoais de uma experiência de intercâmbio. Caso alguém deseje a
            remoção de alguma imagem em que apareça, entre em contato que a remoção será realizada
            prontamente.
          </p>
          <div className="site-footer__meta">
            <p>
              Contato: <a href="mailto:lemuelpires@gmail.com">lemuelpires@gmail.com</a>
            </p>
            <p>{new Date().getFullYear()} Meu Intercâmbio. Feito com carinho.</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
