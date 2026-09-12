const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const sharp = require('sharp')

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.heic', '.webp', '.avif'])
const VIDEO_EXT = new Set(['.mp4', '.mov', '.avi', '.mkv', '.webm'])
const DERIVATIVE_DIRS = new Set(['thumbnails', 'medium'])

function loadConfig() {
  if (!fs.existsSync('server-config.json')) return {}
  return JSON.parse(fs.readFileSync('server-config.json', 'utf8'))
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function canUseFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch (e) {
    return false
  }
}

function isImage(file) {
  return IMAGE_EXT.has(path.extname(file).toLowerCase())
}

function isVideo(file) {
  return VIDEO_EXT.has(path.extname(file).toLowerCase())
}

function walk(dir, base, files = []) {
  if (!fs.existsSync(dir)) return files
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (DERIVATIVE_DIRS.has(item.name)) continue
    const full = path.join(dir, item.name)
    if (item.isDirectory()) walk(full, base, files)
    if (item.isFile() && (isImage(item.name) || isVideo(item.name))) {
      files.push({ full, relative: path.relative(base, full) })
    }
  }
  return files
}

function targetWithExt(mediaRoot, folder, relative, ext) {
  return path.join(mediaRoot, folder, relative).replace(/\.[^/.]+$/, ext)
}

async function createImageVariant(source, target, resize, format, quality) {
  if (fs.existsSync(target)) return 'skipped'
  ensureDir(path.dirname(target))
  let pipeline = sharp(source).rotate().resize(resize)
  if (format === 'webp') pipeline = pipeline.webp({ quality, effort: 4 })
  else if (format === 'avif') pipeline = pipeline.avif({ quality: Math.max(45, quality - 12), effort: 4 })
  else pipeline = pipeline.jpeg({ quality, mozjpeg: true })
  await pipeline.toFile(target)
  return 'created'
}

async function createImageDerivatives(source, mediaRoot, relative) {
  const stats = { created: 0, skipped: 0 }
  const variants = [
    { folder: 'thumbnails', ext: '.jpg', resize: { width: 600, height: 450, fit: 'cover', withoutEnlargement: true }, format: 'jpeg', quality: 80 },
    { folder: 'thumbnails', ext: '.webp', resize: { width: 600, height: 450, fit: 'cover', withoutEnlargement: true }, format: 'webp', quality: 78 },
    { folder: 'medium', ext: '.jpg', resize: { width: 1920, fit: 'inside', withoutEnlargement: true }, format: 'jpeg', quality: 86 },
    { folder: 'medium', ext: '.webp', resize: { width: 1920, fit: 'inside', withoutEnlargement: true }, format: 'webp', quality: 82 },
  ]

  if (process.env.MEDIA_DERIVATIVE_AVIF === '1') {
    variants.push(
      { folder: 'thumbnails', ext: '.avif', resize: { width: 600, height: 450, fit: 'cover', withoutEnlargement: true }, format: 'avif', quality: 70 },
      { folder: 'medium', ext: '.avif', resize: { width: 1920, fit: 'inside', withoutEnlargement: true }, format: 'avif', quality: 76 },
    )
  }

  for (const variant of variants) {
    const result = await createImageVariant(source, targetWithExt(mediaRoot, variant.folder, relative, variant.ext), variant.resize, variant.format, variant.quality)
    stats.created += result === 'created' ? 1 : 0
    stats.skipped += result === 'skipped' ? 1 : 0
  }

  return stats
}

function createVideoThumbnail(source, target, ffmpegAvailable) {
  if (fs.existsSync(target)) return 'skipped'
  if (!ffmpegAvailable) return 'missing-ffmpeg'
  ensureDir(path.dirname(target))
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel', 'error',
    '-ss', '00:00:01',
    '-i', source,
    '-frames:v', '1',
    '-q:v', '3',
    '-vf', 'scale=600:450:force_original_aspect_ratio=decrease,pad=600:450:(ow-iw)/2:(oh-ih)/2,format=yuvj420p',
    target,
  ], { stdio: 'inherit' })
  return 'created'
}

async function main() {
  const config = loadConfig()
  const configuredPath = config.mediaPath && fs.existsSync(config.mediaPath) ? config.mediaPath : null
  const mediaRoot = configuredPath || path.join(process.cwd(), 'media')
  const files = walk(mediaRoot, mediaRoot)
  const ffmpegAvailable = canUseFfmpeg()
  const stats = { thumbCreated: 0, mediumCreated: 0, webpCreated: 0, avifCreated: 0, skipped: 0, errors: 0, missingFfmpeg: 0 }
  const concurrency = Number(process.env.MEDIA_DERIVATIVE_CONCURRENCY || Math.min(6, Math.max(2, os.cpus().length - 1)))
  let cursor = 0
  let done = 0

  console.log(`Origem: ${mediaRoot}`)
  console.log(`Arquivos encontrados: ${files.length}`)
  console.log(`Concorrência: ${concurrency}`)

  async function processFile(file) {
    try {
      if (isImage(file.full)) {
        const before = listExistingDerivativeCount(mediaRoot, file.relative)
        const result = await createImageDerivatives(file.full, mediaRoot, file.relative)
        const after = listExistingDerivativeCount(mediaRoot, file.relative)
        stats.skipped += result.skipped
        stats.thumbCreated += Math.max(0, after.thumbnails - before.thumbnails)
        stats.mediumCreated += Math.max(0, after.medium - before.medium)
        stats.webpCreated += Math.max(0, after.webp - before.webp)
        stats.avifCreated += Math.max(0, after.avif - before.avif)
      } else if (isVideo(file.full)) {
        const thumbTarget = targetWithExt(mediaRoot, 'thumbnails', file.relative, '.jpg')
        const thumb = createVideoThumbnail(file.full, thumbTarget, ffmpegAvailable)
        stats.thumbCreated += thumb === 'created' ? 1 : 0
        stats.skipped += thumb === 'skipped' ? 1 : 0
        stats.missingFfmpeg += thumb === 'missing-ffmpeg' ? 1 : 0
      }
    } catch (error) {
      stats.errors += 1
      console.error(`Erro em ${file.relative}: ${error.message}`)
    } finally {
      done += 1
      if (done % 100 === 0 || done === files.length) {
        console.log(`Progresso: ${done}/${files.length}`)
      }
    }
  }

  async function worker() {
    while (cursor < files.length) {
      const file = files[cursor]
      cursor += 1
      await processFile(file)
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))

  console.log(JSON.stringify(stats, null, 2))
}

function listExistingDerivativeCount(mediaRoot, relative) {
  const counts = { thumbnails: 0, medium: 0, webp: 0, avif: 0 }
  for (const folder of ['thumbnails', 'medium']) {
    for (const ext of ['.jpg', '.webp', '.avif']) {
      if (fs.existsSync(targetWithExt(mediaRoot, folder, relative, ext))) {
        counts[folder] += 1
        if (ext === '.webp') counts.webp += 1
        if (ext === '.avif') counts.avif += 1
      }
    }
  }
  return counts
}

if (require.main === module) main().catch((error) => {
  console.error(error)
  process.exit(1)
})
