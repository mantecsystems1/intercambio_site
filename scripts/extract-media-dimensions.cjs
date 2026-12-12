#!/usr/bin/env node
// Lê SOMENTE os cabeçalhos das fotos em media/ (nada é decodificado, copiado ou alterado)
// e grava data-source/dimensions.json com a largura e a altura reais de cada foto,
// já corrigidas pela orientação EXIF. O build-gallery-data.cjs usa esse arquivo para
// que a galeria reserve o espaço certo de cada foto (vertical ou horizontal).
//
// Uso: node scripts/extract-media-dimensions.cjs [pastaDeMidia]
const fs = require('node:fs')
const path = require('node:path')
const { imageMetadata } = require('./image-metadata.cjs')

const ROOT = path.resolve(__dirname, '..')
const MEDIA_DIR = path.resolve(process.argv[2] || path.join(ROOT, 'media'))
const SOURCES = ['boston.json', 'newyork.json', 'retorno.json']
const OUTPUT = path.join(ROOT, 'data-source', 'dimensions.json')

function mediaKey(item) {
  return String(item.serverPath || '').replace(/\\/g, '/')
}

async function main() {
  if (!fs.existsSync(MEDIA_DIR)) {
    console.error(`Pasta de mídia não encontrada: ${MEDIA_DIR}`)
    process.exit(1)
  }
  const previous = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, 'utf8')) : {}
  const result = { ...previous }
  let read = 0
  let missing = 0
  let failed = 0

  for (const source of SOURCES) {
    const file = path.join(ROOT, 'data-source', source)
    if (!fs.existsSync(file)) continue
    const items = JSON.parse(fs.readFileSync(file, 'utf8')).items || []
    for (const item of items) {
      if (item.type !== 'photo') continue
      const key = mediaKey(item)
      if (!key) continue
      const local = path.join(MEDIA_DIR, key)
      if (!fs.existsSync(local)) {
        missing += 1
        continue
      }
      try {
        const meta = await imageMetadata(local)
        const rotated = meta.orientation >= 5 && meta.orientation <= 8
        result[key] = rotated ? [meta.height, meta.width] : [meta.width, meta.height]
        read += 1
      } catch (error) {
        failed += 1
        console.warn(`Falha ao ler ${key}: ${error.message}`)
      }
    }
  }

  const sorted = Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)))
  fs.writeFileSync(OUTPUT, `${JSON.stringify(sorted)}\n`)
  console.log(`Dimensões lidas: ${read}, ausentes: ${missing}, falhas: ${failed}. Gravado em ${OUTPUT}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
