#!/usr/bin/env node
// Orchestration only: pixel decoding/resizing/encoding happens on Android.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const net = require('node:net')
const sharp = require('sharp')
const { imageMetadata } = require('./image-metadata.cjs')
sharp.cache(false)
sharp.concurrency(1)

const RECIPE = 'android-orientation-v1'
const VARIANTS = [
  { name: 'thumb', folder: 'thumbnails', width: 600, format: 'jpeg', ext: '.jpg', quality: 80 },
  { name: 'thumbWebp', folder: 'thumbnails', width: 600, format: 'webp', ext: '.webp', quality: 78 },
  { name: 'medium', folder: 'medium', width: 1920, format: 'jpeg', ext: '.jpg', quality: 86 },
  { name: 'mediumWebp', folder: 'medium', width: 1920, format: 'webp', ext: '.webp', quality: 82 },
]
const TERMINAL = new Set(['Failed', 'Canceled', 'Cancelled', 'DeadLetter'])
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex')

function safePath(root, relative) {
  if (!relative || /[\x00-\x1f]/.test(relative)) throw new Error('Caminho de mídia inválido')
  const clean = relative.replace(/\\/g, '/')
  if (clean.startsWith('/') || clean.includes(':') || clean.split('/').some(p => p === '..' || p === '.')) {
    throw new Error('Caminho fora da pasta de mídia')
  }
  const base = path.resolve(root)
  const target = path.resolve(base, clean)
  if (!target.startsWith(base + path.sep)) throw new Error('Caminho fora da pasta de mídia')
  // Do not follow directory symlinks when publishing downloaded artifacts.
  let current = base
  for (const segment of clean.split('/')) {
    current = path.join(current, segment)
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('Link simbólico não permitido')
  }
  return target
}

function atomicJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const content = JSON.stringify(value, null, 2) + '\n'
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, content, { mode: 0o600 })
  for (let attempt = 0; ; attempt++) {
    try { fs.renameSync(temp, file); break }
    catch (error) {
      // Antivirus may briefly hold a newly read destination on Windows.
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY'].includes(error.code) || attempt >= 4) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  }
}

function mediaUrl(base, relative) {
  const url = new URL(base)
  if (url.protocol !== 'https:') throw new Error('As imagens precisam de URL HTTPS')
  return `${base.replace(/\/$/, '')}/${relative.split('/').map(encodeURIComponent).join('/')}`
}

function discover(mediaRoot) {
  const files = []
  function walk(dir) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.name.startsWith('.') || ['thumbnails', 'medium'].includes(item.name)) continue
      const full = path.join(dir, item.name)
      if (item.isDirectory()) walk(full)
      // HEIC/AVIF decoding depends on Android version: keep them visible in the
      // inventory as unsupported rather than repeatedly filling the queue.
      if (item.isFile() && /\.(jpe?g|png|webp|heic|avif)$/i.test(item.name)) {
        const stat = fs.statSync(full)
        const relative = path.relative(mediaRoot, full).replace(/\\/g, '/')
        files.push({ relative, size: stat.size, mtimeMs: stat.mtimeMs,
          fingerprint: hash(`${relative}:${stat.size}:${stat.mtimeMs}:${RECIPE}`).slice(0, 20) })
      }
    }
  }
  walk(mediaRoot)
  return files.sort((a, b) => a.relative.localeCompare(b.relative))
}

async function boundedBytes(response, max = 20 * 1024 * 1024) {
  if (Number(response.headers.get('content-length')) > max) throw new Error('Artefato excede o limite de tamanho')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > max) throw new Error('Artefato excede o limite de tamanho')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function client(apiBase, key, fetchImpl = fetch) {
  const parsed = new URL(apiBase)
  if (parsed.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error('Compute precisa de HTTPS')
  }
  return async (route, body) => {
    const response = await fetchImpl(`${apiBase.replace(/\/$/, '')}/api/v1${route}`, {
      method: body === undefined ? 'GET' : 'POST', redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { 'X-Compute-Api-Key': key, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    // Never echo response bodies or presigned URLs into logs.
    if (!response.ok) throw new Error(`Compute ${route.split('?')[0]}: HTTP ${response.status}`)
    return response.json()
  }
}

function summarize(state) {
  const counts = {}
  for (const entry of Object.values(state.entries)) {
    for (const variant of Object.values(entry.variants || {})) {
      counts[variant.status] = (counts[variant.status] || 0) + 1
    }
    if (entry.error) counts.unsupported = (counts.unsupported || 0) + 1
  }
  return { sources: Object.keys(state.entries).length, ...counts }
}

class Pipeline {
  constructor(options) {
    Object.assign(this, { maxActive: 4, maxAttempts: 3, jobTimeoutMs: 15 * 60000,
      now: () => Date.now(), fetchImpl: fetch, ...options })
    this.api = options.api || client(this.apiBase, this.apiKey, this.fetchImpl)
    this.state = fs.existsSync(this.stateFile) ? JSON.parse(fs.readFileSync(this.stateFile, 'utf8')) : { version: 1, entries: {} }
    if (this.state.version !== 1) throw new Error('Versão de estado não suportada')
    const scope = { mediaRoot: path.resolve(this.mediaRoot), apiBase: this.apiBase, publicBase: this.publicBase }
    if (this.state.scope && JSON.stringify(this.state.scope) !== JSON.stringify(scope)) throw new Error('O estado pertence a outra configuração')
    this.state.scope = scope
  }

  save() { this.state.updatedAt = new Date(this.now()).toISOString(); atomicJson(this.stateFile, this.state) }

  async inventory() {
    for (const file of discover(this.mediaRoot)) {
      let entry = this.state.entries[file.relative]
      if (entry && entry.fingerprint === file.fingerprint) continue
      // Finish old work before replacing the source version, avoiding orphan jobs.
      if (entry && Object.values(entry.variants).some(v => ['pending', 'submitting'].includes(v.status))) continue
      entry = { ...file, variants: {} }
      this.state.entries[file.relative] = entry
      try {
        if (/\.(heic|avif)$/i.test(file.relative)) throw new Error('Formato requer worker com suporte específico; utilize JPG/PNG/WebP')
        if (file.size > 64 * 1024 * 1024) throw new Error('Imagem acima de 64 MB')
        const meta = await imageMetadata(safePath(this.mediaRoot, file.relative))
        if (!meta.width || !meta.height) throw new Error('Dimensões da imagem indisponíveis')
        const rotated = meta.orientation >= 5 && meta.orientation <= 8
        entry.width = rotated ? meta.height : meta.width
        entry.height = rotated ? meta.width : meta.height
        for (const recipe of VARIANTS) {
          entry.variants[recipe.name] = {
            status: 'ready', attempts: 0,
            destination: `${recipe.folder}/${file.relative}.${file.fingerprint}${recipe.ext}`,
          }
        }
      } catch (error) { entry.error = error.message }
    }
    this.save()
  }

  async submit(entry, recipe, variant) {
    const ticket = await this.api('/artifacts/upload-url', {
      direction: 'Output', fileName: path.basename(variant.destination), contentType: `image/${recipe.format}`,
    })
    variant.attempts++
    variant.operationKey = `intercambio:${entry.fingerprint}:${recipe.name}:${variant.attempts}`
    variant.artifactId = ticket.id
    variant.expiresAt = ticket.expiresAtUtc
    variant.submittedAt = this.now()
    variant.status = 'submitting'
    this.save() // Record intent BEFORE sending; an uncertain POST is reconciled, never blindly retried.
    const job = await this.api('/jobs', {
      jobType: 'image.optimize.v1', priority: 4, maxAttempts: 2,
      payload: { parameters: {
        inputUrl: mediaUrl(this.publicBase, entry.relative), outputUrl: ticket.uploadUrl,
        width: Math.min(recipe.width, entry.width), quality: recipe.quality, format: recipe.format,
        outputArtifactId: ticket.id, project: 'intercambio-site', operationKey: variant.operationKey,
      } },
    })
    variant.jobId = job.id
    variant.status = 'pending'
    this.save()
  }

  async reconcile(variant) {
    const jobs = await this.api('/jobs')
    const matches = []
    for (const summary of (Array.isArray(jobs) ? jobs : jobs.items || [])) {
      if (summary.jobType !== 'image.optimize.v1' || Date.parse(summary.createdAtUtc) < variant.submittedAt - 60000) continue
      const job = summary.payloadJson ? summary : await this.api(`/jobs/${summary.id}`)
      try {
        if (JSON.parse(job.payloadJson).parameters?.operationKey === variant.operationKey) matches.push(job)
      } catch { /* An unrelated malformed payload is not our job. */ }
    }
    if (matches.length === 1) {
      variant.jobId = matches[0].id
      variant.status = 'pending'
    } else {
      variant.error = 'Criação sem confirmação; aguardando conciliação, sem duplicar o job'
    }
  }

  async promote(entry, recipe, variant, job) {
    const ticket = await this.api(`/artifacts/${variant.artifactId}/download-url`)
    if (new URL(ticket.downloadUrl).protocol !== 'https:') throw new Error('Download do artefato precisa de HTTPS')
    const response = await this.fetchImpl(ticket.downloadUrl, { redirect: 'error', signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw new Error(`Download do artefato: HTTP ${response.status}`)
    const bytes = await boundedBytes(response)
    let meta
    try { meta = await sharp(bytes, { limitInputPixels: 24000000 }).metadata() }
    catch { throw new Error('Artefato inválido: imagem não reconhecida') }
    const ratio = Math.min(1, recipe.width / entry.width, 4096 / entry.height)
    const expectedWidth = Math.max(1, Math.round(entry.width * ratio))
    const expectedHeight = Math.max(1, Math.round(entry.height * ratio))
    if (meta.format !== recipe.format || meta.width !== expectedWidth || Math.abs(meta.height - expectedHeight) > 1) {
      throw new Error('Artefato inválido: formato ou proporções divergentes')
    }
    const result = job.resultJson ? JSON.parse(job.resultJson) : null
    if (result?.bytes && result.bytes !== bytes.length) throw new Error('Tamanho do artefato diverge do resultado')
    if (result?.sha256 && result.sha256.toLowerCase() !== hash(bytes)) throw new Error('Checksum do artefato diverge do resultado')
    const target = safePath(this.mediaRoot, variant.destination)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const temp = `${target}.${process.pid}.tmp`
    fs.writeFileSync(temp, bytes, { mode: 0o644 })
    fs.renameSync(temp, target)
    Object.assign(variant, { status: 'published', bytes: bytes.length, sha256: hash(bytes), publishedAt: this.now() })
    delete variant.error
  }

  async poll(entry, recipe, variant) {
    if (variant.status === 'submitting') await this.reconcile(variant)
    if (variant.status !== 'pending') return
    const job = await this.api(`/jobs/${variant.jobId}`)
    if (job.status === 'Succeeded') {
      await this.promote(entry, recipe, variant, job)
      return
    }
    const expired = variant.expiresAt && Date.parse(variant.expiresAt) <= this.now() + 60000
    if (!TERMINAL.has(job.status) && (expired || this.now() - variant.submittedAt > this.jobTimeoutMs)) {
      await this.api(`/jobs/${variant.jobId}/cancel`, {})
      // Cancellation must be confirmed before allocating another upload ticket.
      const confirmed = await this.api(`/jobs/${variant.jobId}`)
      if (!TERMINAL.has(confirmed.status)) return
    } else if (!TERMINAL.has(job.status)) return
    variant.status = variant.attempts >= this.maxAttempts ? 'failed' : 'ready'
    variant.error = `Tentativa encerrada (${job.status}); ${variant.status === 'ready' ? 'nova tentativa com URL renovada' : 'limite atingido'}`
  }

  publishManifest() {
    const items = {}
    for (const entry of Object.values(this.state.entries)) {
      if (!fs.existsSync(safePath(this.mediaRoot, entry.relative))) continue
      const fields = {}
      for (const recipe of VARIANTS) {
        const variant = entry.variants[recipe.name]
        if (variant?.status === 'published' && fs.existsSync(safePath(this.mediaRoot, variant.destination))) {
          fields[recipe.name] = mediaUrl(this.publicBase, variant.destination)
        }
      }
      if (Object.keys(fields).length) items[mediaUrl(this.publicBase, entry.relative)] = fields
    }
    // Public manifest contains only original/derived URLs, never keys or jobs.
    atomicJson(this.manifestFile, { version: 1, items })
    fs.chmodSync(this.manifestFile, 0o644)
  }

  async cycle() {
    if (!this.lastInventory || this.now() - this.lastInventory >= 300000) {
      await this.inventory()
      this.lastInventory = this.now()
    }
    let submitted = 0
    for (const entry of Object.values(this.state.entries)) {
      for (const recipe of VARIANTS) {
        const variant = entry.variants[recipe.name]
        if (!variant || !['pending', 'submitting'].includes(variant.status)) continue
        try { await this.poll(entry, recipe, variant) }
        catch (error) {
          variant.error = error.message.replace(/https?:\/\/\S+/g, '[URL]')
          if (error.message.startsWith('Artefato inválido:')) variant.status = 'failed'
        }
        this.save()
      }
    }
    let active = Object.values(this.state.entries).flatMap(e => Object.values(e.variants))
      .filter(v => ['pending', 'submitting'].includes(v.status)).length
    if (this.requireOnlineWorkers) {
      const workers = await this.api('/workers')
      if (!workers.some(w => w.platform?.toLowerCase() === 'android' && w.status === 'Online' &&
          /^1\.0\.(\d+)$/.test(w.appVersion || '') && Number(w.appVersion.split('.')[2]) >= 27 &&
          this.now() - Date.parse(w.lastSeenAtUtc) < 120000)) {
        this.publishManifest()
        return { ...summarize(this.state), waitingForWorkers: true }
      }
    }
    for (const entry of Object.values(this.state.entries)) {
      for (const recipe of VARIANTS) {
        const variant = entry.variants[recipe.name]
        if (!variant || variant.status !== 'ready' || active >= this.maxActive || submitted >= this.maxActive) continue
        try { await this.submit(entry, recipe, variant) }
        catch (error) { variant.error = error.message.replace(/https?:\/\/\S+/g, '[URL]') }
        if (['pending', 'submitting'].includes(variant.status)) active++
        submitted++
        this.save()
      }
    }
    this.publishManifest()
    return summarize(this.state)
  }
}

async function main() {
  const args = require('node:util').parseArgs({ options: {
    once: { type: 'boolean' }, status: { type: 'boolean' },
    'media-path': { type: 'string' }, state: { type: 'string' },
    'public-base': { type: 'string' }, 'max-active': { type: 'string' },
  } }).values
  const stateFile = path.resolve(args.state || process.env.MEDIA_PIPELINE_STATE || 'tmp/media-pipeline/state.json')
  if (args.status) {
    console.log(JSON.stringify(summarize(JSON.parse(fs.readFileSync(stateFile, 'utf8'))), null, 2))
    return
  }
  const mediaRoot = path.resolve(args['media-path'] || process.env.MEDIA_ROOT || 'media')
  const keyFile = process.env.MANTEC_COMPUTE_API_KEY_FILE
  const apiKey = keyFile ? fs.readFileSync(keyFile, 'utf8').trim() : process.env.MANTEC_COMPUTE_API_KEY
  if (!apiKey) throw new Error('Configure MANTEC_COMPUTE_API_KEY_FILE ou MANTEC_COMPUTE_API_KEY')
  if (!fs.existsSync(mediaRoot)) throw new Error('Pasta de mídia não encontrada')
  const maxActive = Number(args['max-active'] || process.env.MEDIA_MAX_ACTIVE || 4)
  if (!Number.isInteger(maxActive) || maxActive < 1 || maxActive > 8) throw new Error('max-active precisa estar entre 1 e 8')
  fs.mkdirSync(path.dirname(stateFile), { recursive: true })
  // OS releases this local-only lock even on kill/power loss. Swarm runs exactly
  // one stop-first replica; no stale lock file blocks recovery after a restart.
  const lock = net.createServer()
  await new Promise((resolve, reject) => {
    lock.once('error', reject)
    lock.listen(Number(process.env.MEDIA_PIPELINE_LOCK_PORT || 17893), '127.0.0.1', resolve)
  })
  let stopping = false
  process.on('SIGTERM', () => { stopping = true })
  process.on('SIGINT', () => { stopping = true })
  try {
    const pipeline = new Pipeline({ mediaRoot, stateFile, apiKey, maxActive,
      requireOnlineWorkers: true,
      apiBase: process.env.MANTEC_COMPUTE_URL || 'https://compute.portalmantec.com.br',
      publicBase: args['public-base'] || process.env.MEDIA_PUBLIC_BASE || 'https://galeria.portalmantec.com.br',
      manifestFile: path.join(mediaRoot, 'derivatives-manifest.json'),
    })
    do {
      try { console.log(JSON.stringify({ at: new Date().toISOString(), ...await pipeline.cycle() })) }
      catch (error) {
        if (args.once) throw error
        console.error(JSON.stringify({ at: new Date().toISOString(), error: error.message.replace(/https?:\/\/\S+/g, '[URL]') }))
      }
      if (args.once || stopping) break
      for (let i = 0; i < 15 && !stopping; i++) await new Promise(r => setTimeout(r, 1000))
    } while (!stopping)
  } finally { lock.close() }
}

module.exports = { Pipeline, safePath, atomicJson, discover, mediaUrl, summarize, VARIANTS, boundedBytes }
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
