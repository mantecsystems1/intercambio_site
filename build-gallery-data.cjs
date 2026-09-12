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
  return String(value || 'outros')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'outros'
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
  } catch (e) {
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

function buildCity(sourceDir, city, sourceFile) {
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
  const items = (raw.items || []).map(normalizeItem)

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
      const categoryPages = writePages(
        sourceDir,
        city,
        categoryItems,
        (page) => categoryPagePath(city, slug, page)
      )
      return {
        name,
        label: CATEGORY_LABELS[name] || name,
        slug,
        count: categoryItems.length,
        totalPages: categoryPages.totalPages,
        pages: categoryPages.pages,
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

  writeJson(path.join(cityDir, 'index.json'), {
    city,
    itemsPerPage: ITEMS_PER_PAGE,
    totalItems: items.length,
    totalPages: allPages.totalPages,
    pages: allPages.pages,
    categories,
    generatedAt: new Date().toISOString(),
  })

  console.log(`${city}: ${items.length} itens, ${allPages.totalPages} páginas, ${categories.length} categorias`)
}

function main() {
  const sourceDir = path.join(process.cwd(), 'public', 'data')
  CITY_FILES.forEach((city) => buildCity(sourceDir, city.key, city.source))
}

if (require.main === module) main()

