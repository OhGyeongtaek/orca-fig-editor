// The default decoder builds functions at runtime, which Orca's isolated frame disallows.
export { woff2Decode as default } from 'woff-lib/woff2/decode'

export function cachedFontLoader(load) {
  const fonts = new Map()
  return url => {
    if (!fonts.has(url)) {
      const pending = load(url).then(bytes => {
        if (!bytes) fonts.delete(url)
        return bytes
      }).catch(error => {
        fonts.delete(url)
        throw error
      })
      fonts.set(url, pending)
    }
    return fonts.get(url)
  }
}
