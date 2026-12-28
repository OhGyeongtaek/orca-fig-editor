import { createApp } from 'vue'
import { setCanvasKitLocator } from '@open-pencil/core/canvaskit'
import { fontManager, sfntFont } from '@open-pencil/core/text'
import { cachedFontLoader } from './woff2.js'
import Editor from './Editor.vue'
import { openFig } from './fig.js'
import { openSession } from './sync.js'

const asset = (file) => new URL(file, import.meta.url).href
setCanvasKitLocator(asset)
fontManager.setBundledFontLocator(file => asset(file.replace(/\.ttf$/, '.woff2')))
// OpenPencil 0.18 passes bundled bytes directly to HarfBuzz and PDF table readers.
const fetchBundled = fontManager.fetchBundledFont.bind(fontManager)
fontManager.fetchBundledFont = cachedFontLoader(async url => {
  const bytes = await fetchBundled(url)
  return bytes && sfntFont(bytes)
})
fontManager.setOnlineFontProviders({ google: false, fontsource: false, bunny: false, fontshare: false })

const korean = fontManager.fetchBundledFont('/OrbitHangul-Regular.woff2')
  .then(async bytes => {
    await fontManager.markLoaded('Orbit Hangul', 'Regular', bytes)
    fontManager.setCJKFallbackFamily('Orbit Hangul')
  })
  .catch(() => console.warn('Could not load the Korean fallback font.'))

const root = document.getElementById('app')
let app
let generation = 0
function fail(error) {
  console.error(error.message)
  root.textContent = 'Could not open this FIG. Check the file format and integrity.'
  root.setAttribute('aria-busy', 'false')
}

async function load(session, bytes) {
  const current = ++generation
  app?.unmount()
  app = null
  root.setAttribute('aria-busy', 'true')
  root.textContent = 'Opening FIG…'
  try {
    await korean
    const file = await openFig(bytes)
    if (current !== generation) return
    app = createApp(Editor, { file, session })
    app.mount(root)
    root.setAttribute('aria-busy', 'false')
  } catch (error) {
    if (current === generation) fail(error)
  }
}

try {
  const session = await openSession(() => {
    if (document.activeElement?.matches('input, textarea')) document.activeElement.blur()
  })
  session.onReplace((bytes) => load(session, bytes))
  await load(session, session.value)
} catch (error) {
  fail(error)
}
