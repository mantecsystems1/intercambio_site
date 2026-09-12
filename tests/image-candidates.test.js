import { test } from 'node:test'
import assert from 'node:assert/strict'
import { imageCandidates, applyDerivativeManifest } from '../src/utils/imageCandidates.js'

test('fallback preserves JPEG before original and deduplicates candidates', () => {
  assert.deepEqual(imageCandidates({ thumbWebp: 'webp', thumb: 'jpg', medium: 'medium', src: 'original' }), ['webp', 'jpg', 'medium', 'original'])
  assert.deepEqual(imageCandidates({ thumb: 'same', medium: 'same', src: 'same' }), ['same'])
  assert.deepEqual(imageCandidates({ mediumWebp: 'webp', medium: 'jpg', src: 'original' }, 'medium'), ['webp', 'jpg', 'original'])
})

test('manifest only accepts HTTPS outputs from the original media origin', () => {
  const item = { src: 'https://media.test/foto.jpg', thumb: 'old.jpg' }
  const result = applyDerivativeManifest(item, { version: 1, items: { [item.src]: {
    thumb: 'https://media.test/thumb.jpg', thumbWebp: 'https://unrelated.test/a.webp', medium: 'javascript:alert(1)',
  } } })
  assert.equal(result.thumb, 'https://media.test/thumb.jpg')
  assert.equal(result.thumbWebp, undefined)
  assert.equal(result.medium, undefined)
  assert.equal(applyDerivativeManifest(item, null), item)
})
