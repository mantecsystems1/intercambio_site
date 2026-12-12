// Acesso aos JSON do site, com cache em memória por URL: cada arquivo é baixado uma vez
// por visita, mesmo trocando de página ou de categoria.
const cache = new Map()

export function fetchJson(url, { timeout = 20000 } = {}) {
  if (!cache.has(url)) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    const request = fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
        return response.json()
      })
      .finally(() => clearTimeout(timer))
    request.catch(() => cache.delete(url))
    cache.set(url, request)
  }
  return cache.get(url)
}

/** Rejeita assim que o sinal for abortado, sem cancelar o download compartilhado. */
export function withSignal(promise, signal) {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(signal.reason || new DOMException('Abortado', 'AbortError'))
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason || new DOMException('Abortado', 'AbortError'))
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

let configPromise = null
/** /config.json, carregado uma vez só. Em caso de erro, usa um objeto vazio. */
export function getConfig() {
  if (!configPromise) configPromise = fetchJson('/config.json').catch(() => ({}))
  return configPromise
}

/** Roda tarefas assíncronas com no máximo `limit` ao mesmo tempo, preservando a ordem. */
export async function mapLimit(values, limit, task) {
  const results = new Array(values.length)
  let next = 0
  async function worker() {
    while (next < values.length) {
      const index = next++
      results[index] = await task(values[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, worker))
  return results
}
