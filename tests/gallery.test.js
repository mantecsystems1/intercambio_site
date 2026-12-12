import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseGalleryParams,
  galleryParamsWith,
  formatDay,
  formatDateTime,
  formatPeriod,
  aspectRatio,
  altText,
  cleanTitle,
  groupIntoSections,
  sortCategoriesChronologically,
  pageSource,
  totalPagesFor,
} from '../src/lib/gallery.js'
import { resolveMediaUrls } from '../src/utils/mediaUrl.js'

test('lê o estado da URL com valores seguros', () => {
  assert.deepEqual(parseGalleryParams(new URLSearchParams('categoria=harvard&pagina=3&foto=IMG_1.JPG')), {
    categoria: 'harvard',
    pagina: 3,
    foto: 'IMG_1.JPG',
  })
  assert.deepEqual(parseGalleryParams(new URLSearchParams('pagina=-2')), {
    categoria: null,
    pagina: 1,
    foto: null,
  })
  assert.equal(parseGalleryParams(new URLSearchParams('pagina=abc')).pagina, 1)
  assert.equal(parseGalleryParams(new URLSearchParams('pagina=99999')).pagina, 999)
})

test('monta a query string sem valores padrão', () => {
  const base = new URLSearchParams('categoria=mit&pagina=4')
  assert.equal(galleryParamsWith(base, { foto: 'a.jpg' }).toString(), 'categoria=mit&pagina=4&foto=a.jpg')
  assert.equal(galleryParamsWith(base, { pagina: 1 }).toString(), 'categoria=mit')
  assert.equal(galleryParamsWith(base, { categoria: null, pagina: null }).toString(), '')
  assert.equal(base.toString(), 'categoria=mit&pagina=4', 'não altera o original')
})

test('formata datas em português sem depender do fuso', () => {
  assert.equal(formatDay('2025-05-30T20:34:58'), '30 de maio de 2025')
  assert.equal(formatDateTime('2025-05-30T20:34:58'), '30 de maio de 2025, 20:34')
  assert.equal(formatPeriod('2025-05-30T10:00:00', '2025-06-28T16:00:00'), '30 mai – 28 jun 2025')
  assert.equal(formatPeriod('2025-06-14T08:00:00', '2025-06-14T20:00:00'), '14 jun 2025')
  assert.equal(formatPeriod('2024-12-30', '2025-01-02'), '30 dez 2024 – 2 jan 2025')
  assert.equal(formatDay(''), '')
})

test('proporção vem da miniatura e tem limites', () => {
  assert.equal(aspectRatio({ tw: 600, th: 800 }), 0.75)
  assert.equal(aspectRatio({ w: 4000, h: 100 }), 2.6)
  assert.equal(aspectRatio({ type: 'video' }), 16 / 9)
})

test('título e texto alternativo sem o nome do arquivo', () => {
  const item = {
    title: 'Viagem - 25-06-14 08-01-38 3389',
    filename: '25-06-14 08-01-38 3389.jpg',
    category: 'Viagem',
    takenAt: '2025-06-14T08:01:38',
  }
  assert.equal(cleanTitle(item), 'Viagem')
  assert.equal(altText(item), 'Foto: Viagem · 14 de junho de 2025')
  assert.equal(
    altText({ ...item, title: 'Início da Jornada - x', filename: 'x.jpg', categoryLabel: 'Começo' }),
    'Foto: Início da Jornada · Começo · 14 de junho de 2025'
  )
})

test('agrupa itens consecutivos por dia e categoria', () => {
  const items = [
    { takenAt: '2025-06-01T08:00:00', category: 'A' },
    { takenAt: '2025-06-01T09:00:00', category: 'A' },
    { takenAt: '2025-06-01T10:00:00', category: 'B' },
    { takenAt: '2025-06-02T10:00:00', category: 'B' },
  ]
  const sections = groupIntoSections(items)
  assert.deepEqual(
    sections.map((section) => [section.title, section.items.length]),
    [
      ['1 de junho de 2025 · A', 2],
      ['1 de junho de 2025 · B', 1],
      ['2 de junho de 2025 · B', 1],
    ]
  )
  assert.equal(groupIntoSections(items, { byCategory: false }).length, 2)
})

test('ordena categorias pela data da primeira foto', () => {
  const sorted = sortCategoriesChronologically([
    { name: 'Harvard', firstDate: '2025-06-10' },
    { name: 'Começo', firstDate: '2025-05-30' },
    { name: 'Sem data' },
  ])
  assert.deepEqual(
    sorted.map((category) => category.name),
    ['Começo', 'Harvard', 'Sem data']
  )
})

test('encontra o JSON da página certa para cada categoria', () => {
  const index = {
    totalPages: 2,
    pages: [{ path: '/p1' }, { path: '/p2' }],
    categories: [{ slug: 'mit', totalPages: 1, pages: [{ path: '/mit1' }] }],
  }
  assert.equal(pageSource(index, null, 2).path, '/p2')
  assert.equal(pageSource(index, 'mit', 1).path, '/mit1')
  assert.equal(pageSource(index, 'mit', 2), null)
  assert.equal(pageSource(index, 'nada', 1), null)
  assert.equal(totalPagesFor(index, 'mit'), 1)
  assert.equal(totalPagesFor(index, 'nada'), 0)
})

test('resolve URLs de mídia relativas para o servidor configurado', () => {
  const [item] = resolveMediaUrls(
    [{ src: 'media/Boston/Começo/a b.jpg', thumb: 'media/thumbnails/Boston/a.jpg', type: 'photo' }],
    'https://galeria.test/'
  )
  assert.equal(item.src, 'https://galeria.test/Boston/Come%C3%A7o/a%20b.jpg')
  assert.equal(item.thumb, 'https://galeria.test/thumbnails/Boston/a.jpg')
  assert.equal(item.medium, item.src)
})
