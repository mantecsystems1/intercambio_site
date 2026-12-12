#!/usr/bin/env node
// Baixa o derivatives-manifest.json publicado no servidor de mídia (URL em public/config.json)
// e grava uma cópia em data-source/derivatives-manifest.json. O build-gallery-data.cjs usa
// essa cópia para preencher thumb/thumbWebp/medium/mediumWebp de cada item já no build,
// sem depender de CORS nem de rede no navegador (nem no docker build).
//
// Rode depois de publicar novos derivados:  node scripts/sync-derivatives-manifest.cjs
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const OUTPUT = path.join(ROOT, 'data-source', 'derivatives-manifest.json')

async function main() {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'config.json'), 'utf8'))
  const url = process.argv[2] || config.derivativesManifestUrl
  if (!url) throw new Error('derivativesManifestUrl ausente em public/config.json')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} ao baixar ${url}`)
  const manifest = await response.json()
  if (manifest?.version !== 1 || typeof manifest.items !== 'object') throw new Error('Manifesto inválido')
  const items = Object.fromEntries(Object.entries(manifest.items).sort(([a], [b]) => a.localeCompare(b)))
  fs.writeFileSync(OUTPUT, `${JSON.stringify({ version: 1, items })}\n`)
  console.log(`${Object.keys(items).length} itens gravados em ${OUTPUT}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
