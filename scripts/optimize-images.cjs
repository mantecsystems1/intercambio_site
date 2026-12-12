#!/usr/bin/env node
// Gera as imagens otimizadas usadas pelo site (AVIF + WebP em 2 larguras) em
// src/imagens/otimizadas/, além da imagem de compartilhamento (Open Graph) e dos
// ícones do manifest em public/. Rode quando trocar alguma foto de destaque:
//
//   node scripts/optimize-images.cjs
//
// As fotos de destaque são baixadas da versão "medium" publicada no servidor de mídia
// (via derivatives-manifest.json). Nada em media/ é lido ou alterado.
const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'src', 'imagens', 'otimizadas')
const PUBLIC = path.join(ROOT, 'public')
const CONFIG = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'config.json'), 'utf8'))
const MEDIA = 'https://galeria.portalmantec.com.br'

// name: nome do arquivo gerado · src: foto original no servidor · widths: larguras geradas
const PHOTOS = [
  { name: 'card-boston', src: '/Boston/Proximidades%20da%20escola/20250611_125136.jpg', widths: [480, 900] },
  { name: 'card-newyork', src: '/NewYork/Ponte/25-06-14%2014-05-28%203608.jpg', widths: [480, 900] },
  { name: 'card-retorno', src: '/Retorno/25-06-29%2013-01-37%206913.jpg', widths: [480, 900] },
  { name: 'mosaico-1', src: '/Boston/Pier/20250603_153749.jpg', widths: [320, 640] },
  { name: 'mosaico-2', src: '/Boston/EC%20College/25-06-27%2013-16-41%206828.jpg', widths: [320, 640] },
  {
    name: 'mosaico-3',
    src: '/NewYork/Estatua%20da%20Liberdade/25-06-14%2018-01-39%203952.jpg',
    widths: [320, 640],
  },
  { name: 'mosaico-4', src: '/NewYork/times%20square/25-06-14%2020-34-18%204055.jpg', widths: [320, 640] },
  { name: 'mosaico-5', src: '/Boston/Quincy%20Center/25-06-21%2010-14-48%206436.jpg', widths: [320, 640] },
  { name: 'mosaico-6', src: '/NewYork/Pier/25-06-15%2013-40-30%204600.jpg', widths: [320, 640] },
]

// Ilustrações locais (selos das cidades). Só são convertidas se o PNG de origem existir.
const LOCAL = [
  { name: 'selo-boston', file: 'src/imagens/boston.png', widths: [200, 400] },
  { name: 'selo-newyork', file: 'src/imagens/newyork.png', widths: [200, 400] },
]

async function fetchBuffer(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

async function writeVariants(name, input, widths) {
  const meta = await sharp(input).metadata()
  const result = []
  for (const width of widths) {
    const w = Math.min(width, meta.width)
    const base = sharp(input).rotate().resize({ width: w })
    await base
      .clone()
      .avif({ quality: 52, effort: 6 })
      .toFile(path.join(OUT, `${name}-${width}.avif`))
    await base
      .clone()
      .webp({ quality: 74 })
      .toFile(path.join(OUT, `${name}-${width}.webp`))
    result.push(w)
  }
  const height = Math.round((meta.height * widths[widths.length - 1]) / meta.width)
  console.log(`${name}: ${widths.join(', ')} px (proporção ${meta.width}×${meta.height})`)
  return { width: widths[widths.length - 1], height }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const manifest = await fetch(CONFIG.derivativesManifestUrl).then((r) => r.json())
  const buffers = {}
  const sizes = {}

  for (const photo of PHOTOS) {
    const original = MEDIA + photo.src
    const derived = manifest.items?.[original]
    const url = derived?.mediumWebp || derived?.medium || original
    buffers[photo.name] = await fetchBuffer(url)
    sizes[photo.name] = await writeVariants(photo.name, buffers[photo.name], photo.widths)
  }

  for (const item of LOCAL) {
    const file = path.join(ROOT, item.file)
    if (!fs.existsSync(file)) {
      console.log(`${item.name}: origem ausente, mantendo os arquivos já gerados`)
      continue
    }
    sizes[item.name] = await writeVariants(item.name, file, item.widths)
  }

  fs.writeFileSync(path.join(OUT, 'dimensoes.json'), `${JSON.stringify(sizes, null, 2)}\n`)

  // Imagem de compartilhamento 1200×630: quatro fotos lado a lado.
  const og = ['card-boston', 'mosaico-4', 'mosaico-3', 'card-retorno']
  const tiles = await Promise.all(
    og.map((name) => sharp(buffers[name]).rotate().resize(300, 630, { fit: 'cover' }).toBuffer())
  )
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#1f1b16' } })
    .composite(tiles.map((input, index) => ({ input, left: index * 300, top: 0 })))
    .jpeg({ quality: 78, mozjpeg: true })
    .toFile(path.join(PUBLIC, 'og-image.jpg'))

  // Favicon e ícones do manifest a partir da arte original do ícone (1254×1254).
  const icon = path.join(ROOT, 'src', 'imagens', 'icones', 'icone1.png')
  if (fs.existsSync(icon)) {
    await sharp(icon).resize(64, 64).png({ palette: true }).toFile(path.join(PUBLIC, 'favicon.png'))
    for (const size of [180, 192, 512]) {
      await sharp(icon)
        .resize(size, size, { kernel: 'lanczos3' })
        .png({ palette: true })
        .toFile(path.join(PUBLIC, size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`))
    }
  }
  console.log('Pronto.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
