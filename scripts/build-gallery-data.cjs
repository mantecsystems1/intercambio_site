const fs = require('fs')
const path = require('path')

const ITEMS_PER_PAGE = 20

const CITY_FILES = [
  { key: 'boston', source: 'boston.json' },
  { key: 'newyork', source: 'newyork.json' },
  { key: 'retorno', source: 'retorno.json' },
]

const CATEGORY_LABELS = {
  'Estatua da Liberdade': 'Estátua da Liberdade',
  'Memorial world Trade Center': 'Memorial World Trade Center',
  'Primeiro Tratejo à escola': 'Primeiro trajeto à escola',
  'Suprema Corte Michigan': 'Suprema Corte Massachusetts',
  'times square': 'Times Square',
  Videos: 'Vídeos',
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true })
  ensureDir(dir)
}

function slugify(value) {
  return (
    String(value || 'outros')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'outros'
  )
}

function pagePath(city, page) {
  return `/data/${city}/pages/page-${page}.json`
}

function categoryPagePath(city, slug, page) {
  return `/data/${city}/categories/${slug}/page-${page}.json`
}

function isVideo(item) {
  return item.type === 'video' || /\.(mov|mp4|webm|avi|mkv)(?:\?.*)?$/i.test(item.src || item.filename || '')
}

function withExtension(url, ext) {
  return String(url || '').replace(/\.[^/.?]+(\?.*)?$/i, `${ext}$1`)
}

function withJpgExtension(url) {
  return withExtension(url, '.jpg')
}

function derivedUrl(src, folder) {
  if (!src) return ''
  try {
    const url = new URL(src)
    const parts = url.pathname.split('/').filter(Boolean)
    const mediaIndex = parts.findIndex((part) => ['Boston', 'NewYork', 'Retorno'].includes(part))
    if (mediaIndex >= 0) {
      const prefix = parts.slice(0, mediaIndex)
      const rest = parts.slice(mediaIndex)
      url.pathname = `/${[...prefix, folder, ...rest].join('/')}`
      return url.toString()
    }
  } catch {
    const clean = String(src).replace(/^media\//, '')
    return `media/${folder}/${clean}`
  }
  return src
}

function normalizeItem(item) {
  const src = item.src || ''
  const video = isVideo(item)
  const thumbJpg = item.thumb || withJpgExtension(derivedUrl(src, 'thumbnails'))
  const mediumJpg = item.medium || (video ? src : withJpgExtension(derivedUrl(src, 'medium')))
  // Only advertise known formats: missing WebP does not trigger native JPEG fallback.
  const thumbWebp = video ? '' : item.thumbWebp || ''
  const mediumWebp = video ? '' : item.mediumWebp || ''
  const category = item.category || 'Outros'
  const categoryLabel = CATEGORY_LABELS[category] || category
  const { localPath, serverPath, ...publicItem } = item

  return {
    ...publicItem,
    category,
    categoryLabel,
    thumb: video ? withJpgExtension(thumbJpg) : thumbJpg,
    thumbWebp,
    medium: mediumJpg,
    mediumWebp,
    title: item.title ? replaceKnownLabels(item.title) : item.title,
  }
}

function replaceKnownLabels(value) {
  return Object.entries(CATEGORY_LABELS).reduce(
    (text, [from, to]) => text.replaceAll(from, to),
    String(value)
  )
}

// Data real de captura, lida do nome do arquivo quando ele segue o padrão das câmeras:
//   Samsung: 20250530_203458.jpg  ·  iPhone exportado: 25-06-14 08-01-38 3389.jpg
// O campo "date" original costuma ser a data da cópia do arquivo (ex.: 2025-09-16).
// Retorna "AAAA-MM-DDTHH:mm:ss" (hora local da câmera, sem fuso) ou ''.
function takenAtFromFilename(filename) {
  const name = String(filename || '')
  let match = name.match(/(?:^|[^0-9])(20\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/)
  if (!match) {
    const short = name.match(/^(\d{2})-(\d{2})-(\d{2}) (\d{2})-(\d{2})-(\d{2})/)
    if (short) match = [short[0], `20${short[1]}`, ...short.slice(2)]
  }
  if (!match) return ''
  const [, y, mo, d, h, mi, se] = match
  const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +se))
  if (date.getUTCMonth() !== +mo - 1 || date.getUTCDate() !== +d || +h > 23 || +mi > 59 || +se > 59) return ''
  return `${y}-${mo}-${d}T${h}:${mi}:${se}`
}

function takenAt(item) {
  return takenAtFromFilename(item.filename) || String(item.date || '')
}

function mediaKey(item) {
  return String(item.serverPath || '').replace(/\\/g, '/')
}

function baseKey(item) {
  return (mediaKey(item) || String(item.src || '')).replace(/\.[^./]+$/, '').toLowerCase()
}

// O iPhone grava cada "Live Photo" como uma foto .jpg + um vídeo .mov curto com o mesmo nome.
// O vídeo passa a ser o campo "motion" da foto, para não duplicar cada foto na grade.
function mergeLivePhotos(items) {
  const photos = new Map()
  items.forEach((item) => {
    if (!isVideo(item)) photos.set(baseKey(item), item)
  })
  const motions = new Map()
  const result = []
  items.forEach((item) => {
    const photo = isVideo(item) ? photos.get(baseKey(item)) : null
    if (photo) motions.set(photo, item.src)
    else result.push(item)
  })
  return result.map((item) => (motions.has(item) ? { ...item, motion: motions.get(item) } : item))
}

function applyDimensions(item, dimensions) {
  const size = dimensions?.[mediaKey(item)]
  if (!Array.isArray(size) || !(size[0] > 0) || !(size[1] > 0)) return item
  const [w, h] = size
  const tw = Math.min(600, w)
  return { ...item, w, h, tw, th: Math.round((h * tw) / w) }
}

// Derivados publicados (miniatura e versão média, JPEG e WebP, com hash no nome).
// Só aceita URLs https da mesma origem do original.
function applyDerivatives(item, manifest) {
  const published = manifest?.items?.[item.src]
  if (!published) return item
  const result = { ...item }
  for (const field of ['thumb', 'thumbWebp', 'medium', 'mediumWebp']) {
    try {
      const url = new URL(published[field])
      if (url.protocol === 'https:' && url.origin === new URL(item.src).origin) result[field] = url.href
    } catch {
      /* campo ausente ou inválido: mantém o valor original */
    }
  }
  return result
}

function loadManifest() {
  const file = path.join(process.cwd(), 'data-source', 'derivatives-manifest.json')
  if (!fs.existsSync(file)) return null
  try {
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
    return manifest?.version === 1 ? manifest : null
  } catch (error) {
    console.warn(`derivatives-manifest.json inválido, ignorado: ${error.message}`)
    return null
  }
}

function loadDimensions() {
  const file = path.join(process.cwd(), 'data-source', 'dimensions.json')
  if (!fs.existsSync(file)) return {}
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    console.warn(`dimensions.json inválido, ignorado: ${error.message}`)
    return {}
  }
}

// Ordem de diário: por dia; dentro do dia, as categorias na ordem em que começaram
// naquele dia; dentro da categoria, por horário. Assim cada (dia, categoria) fica contínuo.
function prepareItems(rawItems, dimensions = {}, manifest = null) {
  const items = mergeLivePhotos(rawItems)
    .map((item) => applyDimensions(item, dimensions))
    .map((item) => (isVideo(item) ? item : applyDerivatives(item, manifest)))
    .map((item, index) => ({ ...item, takenAt: takenAt(item), _index: index }))
  const dayOf = (item) => item.takenAt.slice(0, 10)
  const groupStart = new Map()
  items.forEach((item) => {
    const key = `${dayOf(item)}|${item.category || 'Outros'}`
    const current = groupStart.get(key)
    if (current === undefined || item.takenAt < current) groupStart.set(key, item.takenAt)
  })
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
  return items
    .sort((a, b) => {
      const ga = groupStart.get(`${dayOf(a)}|${a.category || 'Outros'}`)
      const gb = groupStart.get(`${dayOf(b)}|${b.category || 'Outros'}`)
      return (
        compare(dayOf(a), dayOf(b)) ||
        compare(ga, gb) ||
        compare(a.category || '', b.category || '') ||
        compare(a.takenAt, b.takenAt) ||
        a._index - b._index
      )
    })
    .map(({ _index, ...item }) => normalizeItem(item))
}

function dateRange(items) {
  const dates = items
    .map((item) => item.takenAt)
    .filter(Boolean)
    .sort()
  return { firstDate: dates[0] || null, lastDate: dates[dates.length - 1] || null }
}

function countTypes(items) {
  const videos = items.filter(isVideo).length
  return { photos: items.length - videos, videos, livePhotos: items.filter((item) => item.motion).length }
}

function writeJson(file, data) {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

function writePages(baseDir, city, items, getPath) {
  const pages = []
  const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE))

  for (let page = 1; page <= totalPages; page += 1) {
    const pageItems = items.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE)
    const publicPath = getPath(page)
    const file = path.join(baseDir, publicPath.replace(/^\/data\//, ''))
    ensureDir(path.dirname(file))
    writeJson(file, {
      city,
      page,
      totalPages,
      totalItems: items.length,
      items: pageItems,
    })
    pages.push({ page, path: publicPath, count: pageItems.length })
  }

  return { pages, totalPages }
}

function buildCity(sourceDir, city, sourceFile, dimensions = {}, manifest = null) {
  const rawPath = fs.existsSync(path.join(process.cwd(), 'data-source', sourceFile))
    ? path.join(process.cwd(), 'data-source', sourceFile)
    : path.join(sourceDir, sourceFile)
  if (!fs.existsSync(rawPath)) {
    console.warn(`Arquivo ignorado, não encontrado: ${rawPath}`)
    return
  }

  const cityDir = path.join(sourceDir, city)
  cleanDir(cityDir)

  const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'))
  const items = prepareItems(raw.items || [], dimensions, manifest)

  const allPages = writePages(sourceDir, city, items, (page) => pagePath(city, page))
  const categoryMap = new Map()
  items.forEach((item) => {
    const category = item.category || 'Outros'
    if (!categoryMap.has(category)) categoryMap.set(category, [])
    categoryMap.get(category).push(item)
  })

  const categories = Array.from(categoryMap.entries())
    .map(([name, categoryItems]) => {
      const slug = slugify(name)
      const categoryPages = writePages(sourceDir, city, categoryItems, (page) =>
        categoryPagePath(city, slug, page)
      )
      return {
        name,
        label: CATEGORY_LABELS[name] || name,
        slug,
        count: categoryItems.length,
        ...countTypes(categoryItems),
        ...dateRange(categoryItems),
        totalPages: categoryPages.totalPages,
        pages: categoryPages.pages,
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

  writeJson(path.join(cityDir, 'index.json'), {
    city,
    itemsPerPage: ITEMS_PER_PAGE,
    totalItems: items.length,
    ...countTypes(items),
    ...dateRange(items),
    totalPages: allPages.totalPages,
    pages: allPages.pages,
    categories,
    generatedAt: new Date().toISOString(),
  })

  console.log(
    `${city}: ${items.length} itens, ${allPages.totalPages} páginas, ${categories.length} categorias`
  )
  return summarizeCity(city, items, categories)
}

// Resumo pequeno usado pela Home (contadores, período e principais categorias).
function summarizeCity(city, items, categories) {
  return {
    city,
    totalItems: items.length,
    ...countTypes(items),
    ...dateRange(items),
    categories: categories
      .slice()
      .sort((a, b) => String(a.firstDate).localeCompare(String(b.firstDate)) || b.count - a.count)
      .map(({ name, label, slug, count, firstDate, lastDate }) => ({
        name,
        label,
        slug,
        count,
        firstDate,
        lastDate,
      })),
  }
}

function main() {
  const sourceDir = path.join(process.cwd(), 'public', 'data')
  const dimensions = loadDimensions()
  const manifest = loadManifest()
  const cities = CITY_FILES.map((city) =>
    buildCity(sourceDir, city.key, city.source, dimensions, manifest)
  ).filter(Boolean)
  const summaryFile = path.join(process.cwd(), 'src', 'data', 'summary.json')
  ensureDir(path.dirname(summaryFile))
  writeJson(summaryFile, { cities })
}

if (require.main === module) main()

module.exports = {
  takenAtFromFilename,
  mergeLivePhotos,
  applyDimensions,
  applyDerivatives,
  prepareItems,
  dateRange,
  countTypes,
  summarizeCity,
  slugify,
  normalizeItem,
}
