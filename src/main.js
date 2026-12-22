import { createApp } from 'vue'
import { setCanvasKitLocator } from '@open-pencil/core/canvaskit'
import { fontManager } from '@open-pencil/core/text'
import Editor from './Editor.vue'
import { openFig } from './fig.js'
import { openSession } from './sync.js'

const asset = (file) => new URL(file, import.meta.url).href
setCanvasKitLocator(asset)
fontManager.setBundledFontLocator(asset)
fontManager.setOnlineFontProviders({ google: false, fontsource: false, bunny: false, fontshare: false })

const korean = fetch(asset('NanumGothic-Regular.ttf'))
  .then(response => response.arrayBuffer())
  .then(async bytes => {
    await fontManager.markLoaded('Nanum Gothic', 'Regular', bytes)
    fontManager.setCJKFallbackFamily('Nanum Gothic')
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
