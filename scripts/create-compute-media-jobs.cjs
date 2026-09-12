#!/usr/bin/env node
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const DEFAULT_API = 'https://compute.portalmantec.com.br'
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.heic', '.webp', '.avif'])

function parseArgs(argv) {
  const args = {}
  for (let i = 2; i < argv.length; i += 1) {
    const value = argv[i]
    if (!value.startsWith('--')) continue
    const key = value.slice(2)
    const next = argv[i + 1]
    if (!next || next.startsWith('--')) args[key] = true
    else {
      args[key] = next
      i += 1
    }
  }
  return args
}

function loadConfig() {
  if (!fs.existsSync('server-config.json')) return {}
  return JSON.parse(fs.readFileSync('server-config.json', 'utf8'))
}

function normalizeRelative(value) {
  return String(value || '').replace(/\\/g, '/')
}

function walk(dir, base, limit, files = []) {
  if (!fs.existsSync(dir) || files.length >= limit) return files
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === 'thumbnails' || item.name === 'medium') continue
    const full = path.join(dir, item.name)
    if (item.isDirectory()) walk(full, base, limit, files)
    if (item.isFile() && IMAGE_EXT.has(path.extname(item.name).toLowerCase())) {
      files.push({ full, relative: normalizeRelative(path.relative(base, full)) })
      if (files.length >= limit) break
    }
  }
  return files
}

function readFromDataSources(limit) {
  const sourceDir = path.join(process.cwd(), 'data-source')
  if (!fs.existsSync(sourceDir)) return []

  const files = []
  for (const name of ['boston.json', 'newyork.json', 'retorno.json']) {
    const file = path.join(sourceDir, name)
    if (!fs.existsSync(file)) continue
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const item of data.items || []) {
      if (files.length >= limit) break
      const src = item.src || ''
      const ext = path.extname(src.split('?')[0]).toLowerCase()
      if (!IMAGE_EXT.has(ext)) continue
      files.push({
        full: null,
        relative: normalizeRelative(item.serverPath || item.filename || src),
        publicUrl: src,
        sha256: item.sha256 || null,
      })
    }
    if (files.length >= limit) break
  }
  return files
}

function sha256(file) {
  if (!file) return null
  const hash = crypto.createHash('sha256')
  hash.update(fs.readFileSync(file))
  return hash.digest('hex')
}

function outputRelativePath(file, folder, ext) {
  return normalizeRelative(path.join(folder, file.relative)).replace(/\.[^/.]+$/, ext)
}

function fileBaseName(file, suffix, ext) {
  const parsed = path.parse(normalizeRelative(file.relative))
  return `${parsed.name}-${suffix}${ext}`.replace(/[^a-zA-Z0-9._-]+/g, '-')
}

async function requestJson(url, options) {
  const response = await fetch(url, options)
  const text = await response.text()
  if (!response.ok) throw new Error(`${url} respondeu ${response.status}: ${text}`)
  return text ? JSON.parse(text) : null
}

async function createArtifactUpload(apiBase, apiKey, fileName, contentType, dryRun) {
  const body = {
    direction: 'Output',
    fileName,
    contentType,
  }

  if (dryRun) {
    return {
      id: `dry-run-${fileName}`,
      uploadUrl: `https://compute.example/upload/${encodeURIComponent(fileName)}`,
      dryRun: true,
    }
  }

  return requestJson(`${apiBase.replace(/\/$/, '')}/api/v1/artifacts/upload-url`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Compute-Api-Key': apiKey,
    },
    body: JSON.stringify(body),
  })
}

async function createJob(apiBase, apiKey, request, dryRun) {
  if (dryRun) return { dryRun: true, request }

  return requestJson(`${apiBase.replace(/\/$/, '')}/api/v1/jobs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Compute-Api-Key': apiKey,
    },
    body: JSON.stringify(request),
  })
}

async function createDerivativeJob(apiBase, apiKey, file, derivative, dryRun) {
  const artifact = await createArtifactUpload(
    apiBase,
    apiKey,
    fileBaseName(file, derivative.name, derivative.ext),
    derivative.contentType,
    dryRun,
  )

  const destination = outputRelativePath(file, derivative.folder, derivative.ext)
  const request = {
    jobType: derivative.jobType,
    priority: 4,
    maxAttempts: 3,
    payload: {
      parameters: {
        inputUrl: file.publicUrl || file.relative,
        outputUrl: artifact.uploadUrl,
        width: derivative.width,
        height: derivative.height || undefined,
        quality: derivative.quality,
        format: derivative.format,
        sourcePath: file.relative,
        sourceSha256: file.sha256 || sha256(file.full),
        outputArtifactId: artifact.id,
        outputRelativePath: destination,
        project: 'intercambio-site',
      },
    },
  }

  const job = await createJob(apiBase, apiKey, request, dryRun)
  return { derivative: derivative.name, destination, artifact, job }
}

async function main() {
  const args = parseArgs(process.argv)
  const config = loadConfig()
  const mediaRoot = args.mediaPath || config.mediaPath || path.join(process.cwd(), 'media')
  const apiBase = args.api || process.env.MANTEC_COMPUTE_URL || DEFAULT_API
  const apiKey = args.apiKey || process.env.MANTEC_COMPUTE_API_KEY
  const limit = Number(args.limit || 10)
  const dryRun = Boolean(args['dry-run'])

  if (!dryRun && !apiKey) {
    throw new Error('Informe MANTEC_COMPUTE_API_KEY ou use --apiKey. Para simular, use --dry-run.')
  }

  let files = walk(mediaRoot, mediaRoot, limit)
  const source = files.length > 0 ? 'arquivos locais' : 'data-source'
  if (files.length === 0) files = readFromDataSources(limit)

  const derivatives = [
    { name: 'thumbnail', folder: 'thumbnails', jobType: 'image.thumbnail', width: 600, height: 450, quality: 82, format: 'jpeg', ext: '.jpg', contentType: 'image/jpeg' },
    { name: 'medium', folder: 'medium', jobType: 'image.resize', width: 1920, quality: 88, format: 'jpeg', ext: '.jpg', contentType: 'image/jpeg' },
  ]

  console.log(`Imagens selecionadas: ${files.length}`)
  console.log(`Origem: ${files.length > 0 ? source : mediaRoot}`)
  console.log(`Compute: ${apiBase}`)

  const results = []
  for (const file of files) {
    const fileResults = []
    for (const derivative of derivatives) {
      const result = await createDerivativeJob(apiBase, apiKey, file, derivative, dryRun)
      fileResults.push(result)
      console.log(`${dryRun ? 'Simulado' : 'Criado'}: ${file.relative} -> ${result.destination}`)
    }
    results.push({ file: file.relative, publicUrl: file.publicUrl || null, derivatives: fileResults })
  }

  const outDir = path.join(process.cwd(), 'tmp')
  fs.mkdirSync(outDir, { recursive: true })
  const outFile = path.join(outDir, `compute-media-jobs-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(outFile, JSON.stringify({ apiBase, createdAt: new Date().toISOString(), files: results }, null, 2))
  console.log(`Relatório: ${outFile}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
