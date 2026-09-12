const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const sharp = require('sharp')
const { Pipeline, safePath, discover, boundedBytes } = require('../scripts/media-pipeline.cjs')

async function fixture(t, overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'intercambio-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const mediaRoot = path.join(root, 'media')
  fs.mkdirSync(path.join(mediaRoot, 'Boston'), { recursive: true })
  const original = await sharp({ create: { width: 800, height: 1200, channels: 3, background: '#ca7231' } }).jpeg().toBuffer()
  fs.writeFileSync(path.join(mediaRoot, 'Boston', 'foto.jpg'), original)
  const jobs = [], artifacts = new Map()
  let tickets = 0
  const api = async (route, body) => {
    if (route === '/artifacts/upload-url') return { id: `a${++tickets}`, uploadUrl: `https://artifacts.test/a${tickets}`, expiresAtUtc: new Date(Date.now() + 1800000).toISOString() }
    if (route === '/jobs' && body) {
      const p = body.payload.parameters
      // Test double stands for the Android processor, never used by production.
      const bytes = await sharp(original).resize({ width: p.width }).toFormat(p.format).toBuffer()
      artifacts.set(p.outputArtifactId, bytes)
      const job = { id: `j${jobs.length + 1}`, jobType: 'image.optimize.v1', createdAtUtc: new Date().toISOString(), status: 'Queued', payloadJson: JSON.stringify(body.payload), resultJson: JSON.stringify({ bytes: bytes.length }) }
      jobs.push(job)
      return job
    }
    if (route === '/jobs') return jobs.map(({ payloadJson, ...summary }) => summary)
    if (route.endsWith('/cancel')) { jobs.find(j => route.includes(j.id)).status = 'Canceled'; return {} }
    if (route.startsWith('/jobs/')) return jobs.find(j => route === `/jobs/${j.id}`)
    if (route.includes('/download-url')) return { downloadUrl: `https://artifacts.test/${route.split('/')[2]}` }
    throw new Error('Unexpected route ' + route)
  }
  const options = { mediaRoot, stateFile: path.join(root, 'state.json'), manifestFile: path.join(mediaRoot, 'derivatives-manifest.json'),
    apiBase: 'https://compute.test', publicBase: 'https://media.test', api, maxActive: 2,
    fetchImpl: async url => new Response(artifacts.get(new URL(url).pathname.slice(1))), ...overrides }
  return { options, pipeline: new Pipeline(options), jobs, artifacts, original, root, get tickets() { return tickets } }
}

test('bounded queue, restart, publication and repeat do not duplicate jobs or touch originals', async t => {
  const f = await fixture(t)
  await f.pipeline.cycle()
  assert.equal(f.jobs.length, 2)
  assert.deepEqual(JSON.parse(fs.readFileSync(f.options.manifestFile)).items, {})
  f.jobs.forEach(j => { j.status = 'Succeeded' })
  const resumed = new Pipeline(f.options)
  await resumed.cycle()
  assert.equal(f.jobs.length, 4)
  f.jobs.forEach(j => { j.status = 'Succeeded' })
  await resumed.cycle()
  await resumed.cycle()
  assert.equal(f.jobs.length, 4)
  const manifest = JSON.parse(fs.readFileSync(f.options.manifestFile))
  assert.equal(Object.keys(manifest.items['https://media.test/Boston/foto.jpg']).length, 4)
  assert.ok(!JSON.stringify(manifest).includes('artifacts.test'))
  assert.ok(!fs.readFileSync(f.options.stateFile, 'utf8').includes('uploadUrl'))
  assert.deepEqual(fs.readFileSync(path.join(f.options.mediaRoot, 'Boston/foto.jpg')), f.original)
  const v = resumed.state.entries['Boston/foto.jpg'].variants.thumb
  const meta = await sharp(safePath(f.options.mediaRoot, v.destination)).metadata()
  assert.equal(meta.width, 600)
  assert.equal(meta.height, 900)
})

test('unknown POST response reconciles using job details and does not resubmit', async t => {
  const f = await fixture(t, { maxActive: 1 })
  const realApi = f.options.api
  let dropped = false
  f.options.api = async (route, body) => {
    const result = await realApi(route, body)
    if (route === '/jobs' && body && !dropped) { dropped = true; throw new Error('network dropped') }
    return result
  }
  let pipeline = new Pipeline(f.options)
  await pipeline.cycle()
  assert.equal(f.jobs.length, 1)
  assert.equal(pipeline.state.entries['Boston/foto.jpg'].variants.thumb.status, 'submitting')
  pipeline = new Pipeline(f.options)
  await pipeline.cycle()
  assert.equal(f.jobs.length, 1)
  assert.equal(pipeline.state.entries['Boston/foto.jpg'].variants.thumb.jobId, 'j1')
})

test('stalled job is canceled before retry and gets a fresh artifact ticket', async t => {
  const f = await fixture(t, { maxActive: 1, jobTimeoutMs: 0 })
  await f.pipeline.cycle()
  const variant = f.pipeline.state.entries['Boston/foto.jpg'].variants.thumb
  variant.submittedAt -= 1000
  await f.pipeline.cycle()
  assert.equal(f.jobs[0].status, 'Canceled')
  assert.equal(f.jobs.length, 2)
  assert.equal(variant.artifactId, 'a2')
})

test('invalid artifacts are never published, even with Succeeded status', async t => {
  const f = await fixture(t, { fetchImpl: async () => new Response('<html>login</html>') })
  await f.pipeline.cycle()
  f.jobs.forEach(j => { j.status = 'Succeeded' })
  await f.pipeline.cycle()
  assert.deepEqual(JSON.parse(fs.readFileSync(f.options.manifestFile)).items, {})
  assert.equal(f.pipeline.state.entries['Boston/foto.jpg'].variants.thumb.status, 'failed')
})

test('path traversal is rejected and derived images are excluded from discovery', async t => {
  const f = await fixture(t)
  for (const relative of ['../outside.jpg', '/outside.jpg', 'D:\\outside.jpg', 'Boston/../../outside.jpg']) {
    assert.throws(() => safePath(f.options.mediaRoot, relative))
  }
  fs.mkdirSync(path.join(f.options.mediaRoot, 'thumbnails'))
  fs.writeFileSync(path.join(f.options.mediaRoot, 'thumbnails', 'copy.jpg'), f.original)
  assert.equal(discover(f.options.mediaRoot).length, 1)
})

test('stream size limit rejects content without content-length', async () => {
  await assert.rejects(boundedBytes(new Response(Buffer.alloc(10)), 5), /limite/)
})

test('state cannot be reused against a different Compute API', async t => {
  const f = await fixture(t)
  await f.pipeline.inventory()
  assert.throws(() => new Pipeline({ ...f.options, apiBase: 'https://other.test' }), /outra configuração/)
})
