import { createApp } from 'vue'
import { setCanvasKitLocator } from '@open-pencil/core/canvaskit'
import { fontManager, sfntFont } from '@open-pencil/core/text'
import { cachedFontLoader } from './woff2.js'
import Editor from './Editor.vue'
import { detectKind, openDocument } from './fig.js'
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
function fail(error, label = 'FIG') {
  console.error(error.message)
  root.textContent = 'Could not open this ' + label + '. Check the file format and integrity.'
  root.setAttribute('role', 'alert')
  root.setAttribute('aria-busy', 'false')
}

async function load(session, bytes, fileType) {
  const current = ++generation
  app?.unmount()
  app = null
  // Block saves scheduled for the previous document while the next one is read.
  session.lock(true)
  root.setAttribute('aria-busy', 'true')
  root.setAttribute('role', 'status')
  root.textContent = 'Opening document…'
  try {
    await korean
    const file = await openDocument(bytes, fileType)
    if (current !== generation) return
    session.lock(file.readOnly)
    app = createApp(Editor, { file, session })
    root.removeAttribute('role')
    app.mount(root)
    root.setAttribute('aria-busy', 'false')
  } catch (error) {
    if (current === generation) fail(error, detectKind(bytes, fileType) === 'pen' ? '.pen' : 'FIG')
  }
}

try {
  const session = await openSession(() => {
    if (document.activeElement?.matches('input, textarea')) document.activeElement.blur()
  })
  const { fileType } = (await orca.document.get?.()) ?? {}
  const loadFile = (bytes) => load(session, bytes, session.isPen ? 'pen' : fileType)
  session.onReplace(loadFile)
  await loadFile(session.value)
} catch (error) {
  fail(error)
}
