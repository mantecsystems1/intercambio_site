export function imageCandidates(item, size = 'thumb') {
  const options =
    size === 'thumb'
      ? [item.thumbWebp, item.thumb, item.mediumWebp, item.medium, item.src]
      : [item.mediumWebp, item.medium, item.src]
  return [...new Set(options.filter(Boolean))]
}

export function applyDerivativeManifest(item, manifest) {
  const published = manifest?.version === 1 ? manifest.items?.[item.src] : null
  if (!published) return item
  const result = { ...item }
  for (const field of ['thumb', 'thumbWebp', 'medium', 'mediumWebp']) {
    try {
      const url = new URL(published[field])
      if (url.protocol === 'https:' && url.origin === new URL(item.src).origin) result[field] = url.href
    } catch {
      /* Ignore malformed or absent manifest fields. */
    }
  }
  return result
}
