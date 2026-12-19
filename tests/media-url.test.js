import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safeHref } from '../src/utils/mediaUrl.js'

test('safeHref mantém URLs relativas, http e https', () => {
  assert.equal(
    safeHref('https://galeria.portalmantec.com.br/Boston/a.jpg'),
    'https://galeria.portalmantec.com.br/Boston/a.jpg'
  )
  assert.equal(safeHref('http://exemplo.com/a.mp4'), 'http://exemplo.com/a.mp4')
  assert.equal(safeHref('/media/a.jpg'), '/media/a.jpg')
  assert.equal(safeHref('media/Boston/foto%201.jpg'), 'media/Boston/foto%201.jpg')
})

test('safeHref descarta esquemas perigosos e valores vazios', () => {
  assert.equal(safeHref('javascript:alert(1)'), undefined)
  assert.equal(safeHref(' JavaScript:alert(1)'), undefined)
  assert.equal(safeHref('data:text/html,<script>alert(1)</script>'), undefined)
  assert.equal(safeHref(''), undefined)
  assert.equal(safeHref(undefined), undefined)
})
