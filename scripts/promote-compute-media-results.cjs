#!/usr/bin/env node
const fs = require('fs')
const path = require('path')

const DEFAULT_API = 'https://compute.portalmantec.com.br'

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

function assertInside(baseDir, targetFile) {
  const base = path.resolve(baseDir)
  const target = path.resolve(targetFile)
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error(`Destino fora da pasta de mídia: ${target}`)
  }
}

async function requestJson(url, apiKey) {
  const response = await fetch(url, {
    headers: { 'X-Compute-Api-Key': apiKey },
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${url} respondeu ${response.status}: ${text}`)
  return text ? JSON.parse(text) : null
}

async function downloadBytes(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} respondeu ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

function flattenDerivatives(report) {
  const files = Array.isArray(report) ? report : report.files || []
  const items = []
  for (const file of files) {
    for (const derivative of file.derivatives || []) {
      const jobId = derivative.job?.id || derivative.job?.Id || derivative.job?.request?.payload?.parameters?.outputArtifactId || null
      const artifactId = derivative.artifact?.id || derivative.artifact?.Id || derivative.job?.request?.payload?.parameters?.outputArtifactId || null
      const destination = derivative.destination || derivative.job?.request?.payload?.parameters?.outputRelativePath
      if (!destination) continue
      if ((!jobId || !artifactId) && !derivative.job?.dryRun) continue
      items.push({
        sourceFile: file.file,
        derivative: derivative.derivative,
        destination: normalizeRelative(destination),
        jobId,
        artifactId,
      })
    }
  }
  return items
}

async function promoteOne({ apiBase, apiKey, mediaRoot, item, dryRun, offlinePlan }) {
  const targetFile = path.join(mediaRoot, item.destination)
  assertInside(mediaRoot, targetFile)

  if (offlinePlan) {
    return { ...item, promoted: false, status: 'Planned', targetFile, reason: 'offline-plan' }
  }

  const job = await requestJson(`${apiBase.replace(/\/$/, '')}/api/v1/jobs/${item.jobId}`, apiKey)
  const status = job.status || job.Status
  if (status !== 'Succeeded') {
    return { ...item, promoted: false, status, reason: `job ${status}` }
  }

  const ticket = await requestJson(`${apiBase.replace(/\/$/, '')}/api/v1/artifacts/${item.artifactId}/download-url`, apiKey)
  const downloadUrl = ticket.downloadUrl || ticket.DownloadUrl
  if (!downloadUrl) throw new Error(`Artefato sem downloadUrl: ${item.artifactId}`)

  if (dryRun) {
    return { ...item, promoted: false, status, targetFile, reason: 'dry-run' }
  }

  const bytes = await downloadBytes(downloadUrl)
  fs.mkdirSync(path.dirname(targetFile), { recursive: true })
  fs.writeFileSync(targetFile, bytes)
  return { ...item, promoted: true, status, targetFile, bytes: bytes.length }
}

async function main() {
  const args = parseArgs(process.argv)
  const config = loadConfig()
  const reportFile = args.report
  const apiBase = args.api || process.env.MANTEC_COMPUTE_URL || DEFAULT_API
  const apiKey = args.apiKey || process.env.MANTEC_COMPUTE_API_KEY
  const mediaRoot = args.mediaPath || config.mediaPath || path.join(process.cwd(), 'media')
  const dryRun = Boolean(args['dry-run'])
  const offlinePlan = Boolean(args['offline-plan'])

  if (!reportFile) throw new Error('Informe --report caminho-do-relatorio.json')
  if (!offlinePlan && !apiKey) throw new Error('Informe MANTEC_COMPUTE_API_KEY ou use --apiKey.')
  if (!fs.existsSync(reportFile)) throw new Error(`Relatório não encontrado: ${reportFile}`)
  if (!offlinePlan && !fs.existsSync(mediaRoot)) throw new Error(`Pasta de mídia não encontrada: ${mediaRoot}`)

  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  const items = flattenDerivatives(report)
  console.log(`Derivados no relatório: ${items.length}`)
  console.log(`Destino base: ${mediaRoot}`)

  const results = []
  for (const item of items) {
    const result = await promoteOne({ apiBase, apiKey, mediaRoot, item, dryRun, offlinePlan })
    results.push(result)
    const marker = result.promoted ? 'Publicado' : 'Pendente'
    console.log(`${marker}: ${item.destination} (${result.status || result.reason})`)
  }

  const promoted = results.filter((item) => item.promoted).length
  const pending = results.length - promoted
  const outFile = reportFile.replace(/\.json$/i, '.promote.json')
  fs.writeFileSync(outFile, JSON.stringify({ promoted, pending, results }, null, 2))
  console.log(`Resumo: ${promoted} publicados, ${pending} pendentes`)
  console.log(`Relatório: ${outFile}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})



