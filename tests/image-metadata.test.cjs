const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const sharp = require('sharp')
const { jpegMetadata } = require('../scripts/image-metadata.cjs')

test('JPEG headers match dimensions and all EXIF orientations without decoding pixels', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-metadata-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  for (let orientation = 1; orientation <= 8; orientation++) {
    const file = path.join(root, `${orientation}.jpg`)
    await sharp({ create: { width: 90, height: 120, channels: 3, background: '#abcdef' } })
      .withMetadata({ orientation }).jpeg({ progressive: orientation % 2 === 0 }).toFile(file)
    assert.deepEqual(jpegMetadata(file), { format: 'jpeg', width: 90, height: 120, orientation })
  }
  const bad = path.join(root, 'bad.jpg')
  fs.writeFileSync(bad, Buffer.from([255, 216, 255, 225, 255, 255]))
  assert.throws(() => jpegMetadata(bad), /Segmento/)
})
