const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  takenAtFromFilename,
  mergeLivePhotos,
  applyDimensions,
  prepareItems,
  dateRange,
  countTypes,
} = require('../scripts/build-gallery-data.cjs')

test('lê a data de captura dos padrões Samsung e iPhone', () => {
  assert.equal(takenAtFromFilename('20250530_203458.jpg'), '2025-05-30T20:34:58')
  assert.equal(takenAtFromFilename('25-06-14 08-01-38 3389.jpg'), '2025-06-14T08:01:38')
  assert.equal(takenAtFromFilename('IMG_1234.JPG'), '')
  assert.equal(takenAtFromFilename('20251340_203458.jpg'), '')
})

test('junta o vídeo de uma Live Photo à foto com o mesmo nome', () => {
  const items = [
    { type: 'photo', src: 'a.jpg', serverPath: 'NY\\Viagem\\a.jpg' },
    { type: 'video', src: 'a.mov', serverPath: 'NY\\Viagem\\a.mov' },
    { type: 'video', src: 'b.mp4', serverPath: 'NY\\Viagem\\b.mp4' },
  ]
  const result = mergeLivePhotos(items)
  assert.equal(result.length, 2)
  assert.equal(result[0].motion, 'a.mov')
  assert.equal(result[1].src, 'b.mp4')
})

test('aplica dimensões reais e recalcula a miniatura proporcional', () => {
  const item = { serverPath: 'Boston\\x.jpg', w: 1920, h: 1080 }
  assert.deepEqual(applyDimensions(item, { 'Boston/x.jpg': [3000, 4000] }), {
    serverPath: 'Boston\\x.jpg',
    w: 3000,
    h: 4000,
    tw: 600,
    th: 800,
  })
  assert.equal(applyDimensions(item, {}), item)
})

test('ordena por data de captura e calcula período e contagens', () => {
  const items = prepareItems([
    { type: 'photo', src: 'https://m.test/Boston/2.jpg', filename: '20250602_100000.jpg', category: 'B' },
    { type: 'photo', src: 'https://m.test/Boston/1.jpg', filename: '20250601_100000.jpg', category: 'A' },
    {
      type: 'video',
      src: 'https://m.test/Boston/v.mp4',
      filename: 'v.mp4',
      date: '2025-06-03T00:00:00.000Z',
      category: 'A',
    },
  ])
  assert.deepEqual(
    items.map((item) => item.filename),
    ['20250601_100000.jpg', '20250602_100000.jpg', 'v.mp4']
  )
  assert.deepEqual(dateRange(items), {
    firstDate: '2025-06-01T10:00:00',
    lastDate: '2025-06-03T00:00:00.000Z',
  })
  assert.deepEqual(countTypes(items), { photos: 2, videos: 1, livePhotos: 0 })
  assert.equal(items[0].serverPath, undefined)
})

test('mantém cada par (dia, categoria) contínuo, na ordem em que começou no dia', () => {
  const items = prepareItems([
    { type: 'photo', src: 'https://m.test/Boston/a1.jpg', filename: '20250601_080000.jpg', category: 'A' },
    { type: 'photo', src: 'https://m.test/Boston/b1.jpg', filename: '20250601_090000.jpg', category: 'B' },
    { type: 'photo', src: 'https://m.test/Boston/a2.jpg', filename: '20250601_100000.jpg', category: 'A' },
    { type: 'photo', src: 'https://m.test/Boston/c1.jpg', filename: '20250602_070000.jpg', category: 'B' },
  ])
  assert.deepEqual(
    items.map((item) => `${item.takenAt.slice(8, 10)}${item.category}`),
    ['01A', '01A', '01B', '02B']
  )
})

test('preenche os derivados do manifesto só com URLs https da mesma origem', () => {
  const { applyDerivatives } = require('../scripts/build-gallery-data.cjs')
  const item = { src: 'https://m.test/Boston/a.jpg', thumb: 'https://m.test/thumbnails/Boston/a.jpg' }
  const manifest = {
    version: 1,
    items: {
      [item.src]: {
        thumb: 'https://m.test/thumbnails/Boston/a.jpg.abc.jpg',
        thumbWebp: 'https://m.test/thumbnails/Boston/a.jpg.abc.webp',
        medium: 'https://outro.test/medium/a.jpg',
        mediumWebp: 'javascript:alert(1)',
      },
    },
  }
  const result = applyDerivatives(item, manifest)
  assert.equal(result.thumb, 'https://m.test/thumbnails/Boston/a.jpg.abc.jpg')
  assert.equal(result.thumbWebp, 'https://m.test/thumbnails/Boston/a.jpg.abc.webp')
  assert.equal(result.medium, undefined)
  assert.equal(result.mediumWebp, undefined)
  assert.equal(applyDerivatives(item, null), item)
})
