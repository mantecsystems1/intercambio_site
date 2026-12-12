// Funções puras da galeria (sem React), cobertas por testes em tests/gallery.test.js.

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/* ---------- Estado na URL ---------- */

/** Lê ?categoria=<slug>&pagina=<n>&foto=<arquivo> com valores seguros. */
export function parseGalleryParams(params) {
  const categoria = (params.get('categoria') || '').trim() || null
  const rawPage = Number.parseInt(params.get('pagina') || '1', 10)
  const pagina = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(rawPage, 999) : 1
  const foto = (params.get('foto') || '').trim() || null
  return { categoria, pagina, foto }
}

/** Nova query string com as mudanças; valores padrão (pagina 1, nulos) saem da URL. */
export function galleryParamsWith(params, changes) {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === '' || (key === 'pagina' && Number(value) <= 1)) next.delete(key)
    else next.set(key, String(value))
  }
  return next
}

/* ---------- Datas ---------- */

function parts(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/)
  if (!match) return null
  return { y: +match[1], m: +match[2], d: +match[3], hh: match[4], mm: match[5] }
}

/** "2025-05-30T20:34:58" → "30 de maio de 2025" */
export function formatDay(value) {
  const p = parts(value)
  if (!p) return ''
  return `${p.d} de ${MONTHS[p.m - 1]} de ${p.y}`
}

/** "2025-05-30T20:34:58" → "30 de maio de 2025, 20:34" */
export function formatDateTime(value) {
  const p = parts(value)
  if (!p) return ''
  return p.hh ? `${formatDay(value)}, ${p.hh}:${p.mm}` : formatDay(value)
}

/** Período curto: "30 mai – 28 jun 2025" (ou "14 jun 2025" quando é um dia só). */
export function formatPeriod(first, last) {
  const a = parts(first)
  const b = parts(last)
  if (!a) return ''
  const day = (p, withYear) => `${p.d} ${MONTHS_SHORT[p.m - 1]}${withYear ? ` ${p.y}` : ''}`
  if (!b || (a.y === b.y && a.m === b.m && a.d === b.d)) return day(a, true)
  return `${day(a, a.y !== b.y)} – ${day(b, true)}`
}

export function dayKey(value) {
  return String(value || '').slice(0, 10)
}

/* ---------- Itens ---------- */

/** Proporção largura/altura usada para reservar espaço (CLS zero). */
export function aspectRatio(item) {
  const w = Number(item.tw || item.w)
  const h = Number(item.th || item.h)
  if (w > 0 && h > 0) {
    const ratio = w / h
    return Math.min(Math.max(ratio, 0.4), 2.6)
  }
  return item.type === 'video' ? 16 / 9 : 3 / 4
}

/** Identificador do item usado em ?foto= (nome do arquivo). */
export function itemId(item) {
  return (
    item.filename ||
    String(item.src || '')
      .split('/')
      .pop() ||
    ''
  )
}

export function categoryLabel(item) {
  return item.categoryLabel || item.category || 'Outros'
}

/** Título sem o nome do arquivo no fim ("Viagem - 25-06-14 08-01-38 3389" → "Viagem"). */
export function cleanTitle(item) {
  const title = String(item.title || '').trim()
  const base = String(item.filename || '').replace(/\.[^.]+$/, '')
  if (base && title.endsWith(` - ${base}`)) return title.slice(0, -(base.length + 3)).trim()
  return title === base ? '' : title
}

/** Texto alternativo útil: título, categoria e data. */
export function altText(item) {
  const what = item.type === 'video' ? 'Vídeo' : 'Foto'
  const title = cleanTitle(item)
  const label = categoryLabel(item)
  const date = formatDay(item.takenAt || item.date)
  return [`${what}: ${title || label}`, title && title !== label ? label : null, date]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Agrupa itens consecutivos do mesmo dia (e, sem filtro, da mesma categoria) em seções
 * com cabeçalho, como num diário: "30 de maio de 2025 · Começo".
 */
export function groupIntoSections(items, { byCategory = true } = {}) {
  const sections = []
  let current = null
  items.forEach((item, index) => {
    const day = dayKey(item.takenAt || item.date)
    const category = byCategory ? categoryLabel(item) : null
    const key = `${day}|${category ?? ''}`
    if (!current || current.groupKey !== key) {
      current = { key: `${key}|${index}`, groupKey: key, day, category, start: index, items: [] }
      sections.push(current)
    }
    current.items.push(item)
  })
  return sections.map(({ groupKey, ...section }) => ({
    ...section,
    title: [formatDay(section.day), section.category].filter(Boolean).join(' · ') || 'Sem data',
  }))
}

/** Categorias na ordem cronológica da viagem (primeira foto de cada uma). */
export function sortCategoriesChronologically(categories = []) {
  return categories
    .slice()
    .sort(
      (a, b) =>
        String(a.firstDate || '9').localeCompare(String(b.firstDate || '9')) ||
        String(a.label || a.name).localeCompare(String(b.label || b.name), 'pt-BR')
    )
}

/** Fonte (arquivo JSON) da página `page` da categoria (ou de todas). */
export function pageSource(index, categorySlug, page) {
  if (!index?.pages) return null
  if (!categorySlug) return index.pages[page - 1] || null
  const category = index.categories?.find((item) => item.slug === categorySlug)
  return category?.pages?.[page - 1] || null
}

export function totalPagesFor(index, categorySlug) {
  if (!index) return 0
  if (!categorySlug) return index.totalPages || index.pages?.length || 0
  const category = index.categories?.find((item) => item.slug === categorySlug)
  return category?.totalPages || category?.pages?.length || 0
}

export function totalItemsFor(index, categorySlug) {
  if (!index) return 0
  if (!categorySlug) return index.totalItems || 0
  return index.categories?.find((item) => item.slug === categorySlug)?.count || 0
}

export function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR').format(value || 0)
}
