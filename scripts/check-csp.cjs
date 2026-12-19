#!/usr/bin/env node
// Confere se a CSP do nginx (nginx-security-headers.conf) libera cada <script> inline do
// dist/index.html pelo hash sha256. Roda no fim do `npm run build`: se um script inline mudar
// e o hash não for atualizado, o build falha em vez de o site quebrar quando a CSP for ativada.
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')

/** Hashes CSP ('sha256-...') de cada <script> sem src do HTML. */
function inlineScriptHashes(html) {
  const hashes = []
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(match[1])) continue
    const digest = crypto.createHash('sha256').update(match[2], 'utf8').digest('base64')
    hashes.push(`'sha256-${digest}'`)
  }
  return hashes
}

/** Hashes que faltam no texto da CSP. */
function missingHashes(html, csp) {
  return inlineScriptHashes(html).filter((hash) => !csp.includes(hash))
}

function main() {
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8')
  const csp = fs.readFileSync(path.join(ROOT, 'nginx-security-headers.conf'), 'utf8')
  const missing = missingHashes(html, csp)
  if (missing.length) {
    console.error('CSP desatualizada: adicione em script-src do nginx-security-headers.conf:')
    for (const hash of missing) console.error(`  ${hash}`)
    console.error('e remova os hashes antigos que não aparecem mais.')
    process.exit(1)
  }
  console.log(`CSP ok: ${inlineScriptHashes(html).length} script(s) inline com hash liberado.`)
}

if (require.main === module) main()

module.exports = { inlineScriptHashes, missingHashes }
