const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { inlineScriptHashes, missingHashes } = require('../scripts/check-csp.cjs')

const hashOf = (code) => `'sha256-${crypto.createHash('sha256').update(code, 'utf8').digest('base64')}'`

test('calcula o hash só dos scripts inline', () => {
  const html = '<script>var a=1</script><script type="module" src="/x.js"></script><script>b()</script>'
  assert.deepEqual(inlineScriptHashes(html), [hashOf('var a=1'), hashOf('b()')])
})

test('aponta hashes ausentes da CSP', () => {
  const html = '<script>var a=1</script><script>b()</script>'
  const csp = `script-src 'self' ${hashOf('var a=1')}`
  assert.deepEqual(missingHashes(html, csp), [hashOf('b()')])
})
