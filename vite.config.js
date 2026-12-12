import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Endereço público do site (ex.: https://intercambio.exemplo.com.br). Opcional: quando
// definido no build, as tags Open Graph passam a usar URLs absolutas, como pedem as redes sociais.
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '')

/** Adiciona <link rel="preload"> para as fontes principais (subconjunto latin). */
function preloadFonts() {
  return {
    name: 'preload-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        return Object.keys(ctx.bundle)
          .filter((file) => /(fraunces|inter)-latin-wght-normal-[\w-]+\.woff2$/.test(file))
          .map((file) => ({
            tag: 'link',
            attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head',
          }))
      },
    },
  }
}

/**
 * A primeira polaroide da Home é o LCP, mas só aparece depois do JS. Um script mínimo
 * no <head> pede a imagem já no HTML (apenas na rota /), com o mesmo srcset/sizes do <picture>.
 */
function preloadHeroImage() {
  return {
    name: 'preload-hero-image',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const files = Object.keys(ctx.bundle)
        const pick = (width) =>
          files.find((file) => new RegExp(`mosaico-1-${width}-[\\w-]+\\.avif$`).test(file))
        const small = pick(320)
        const large = pick(640)
        if (!small || !large) return html
        const srcset = `/${small} 320w, /${large} 640w`
        const code =
          "if(location.pathname==='/'){var l=document.createElement('link');l.rel='preload';l.as='image';" +
          `l.type='image/avif';l.fetchPriority='high';l.imageSrcset=${JSON.stringify(srcset)};` +
          "l.imageSizes='(max-width: 700px) 30vw, 200px';document.head.appendChild(l)}"
        return [{ tag: 'script', children: code, injectTo: 'head' }]
      },
    },
  }
}

/** Torna absolutas as URLs de compartilhamento quando SITE_URL está definido. */
function absoluteSocialUrls() {
  return {
    name: 'absolute-social-urls',
    transformIndexHtml(html) {
      if (!SITE_URL) return html
      return html
        .replace('content="/og-image.jpg"', `content="${SITE_URL}/og-image.jpg"`)
        .replace(
          '<meta property="og:type"',
          `<link rel="canonical" href="${SITE_URL}/" />\n    <meta property="og:url" content="${SITE_URL}/" />\n    <meta property="og:type"`
        )
    },
  }
}

export default defineConfig({
  plugins: [react(), preloadFonts(), preloadHeroImage(), absoluteSocialUrls()],
  root: '.',
  publicDir: 'public',
  build: {
    // Imagens pequenas (ícones) viram data URI; fotos continuam arquivos com hash.
    assetsInlineLimit: 2048,
  },
})
