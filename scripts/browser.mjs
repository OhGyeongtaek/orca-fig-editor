import { checkFonts } from '../tests/font-render.mjs'
import { orbit, study } from './sample.mjs'
import { interactions } from './interaction.mjs'
import { chromium } from 'playwright'
import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { openFig } from '../src/fig.js'

const assets = new Set(await readdir('editor'))
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  channel: process.env.CHROME_CHANNEL,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await browser.newPage({ viewport: { width: 1050, height: 630 } })
  const errors = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || /Korean fallback font|Bundled font load failed|Failed to load font|OTS parsing error/.test(msg.text())) errors.push(msg.text())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const file = url.pathname.slice(1)
    if (url.origin !== 'https://editor.test' || !assets.has(file)) {
      errors.push('허용되지 않은 요청 ' + url.pathname)
      return route.abort()
    }
    return route.fulfill({
      path: 'editor/' + file,
      headers: {
        'Content-Security-Policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
      }
    })
  })
  await page.addInitScript(
    (base64) => {
      if (location.origin !== 'https://editor.test') return
      const bytes = Uint8Array.fromBase64(sessionStorage.getItem('saved') || base64).buffer
      const readOnly = location.search === '?readonly'
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          async write(items) {
            globalThis.copiedPng = await items[0].getType('image/png')
          },
          async writeText(value) {
            if (globalThis.block) { globalThis.attempted = true; throw Error('blocked') }
            globalThis.copied = value
          }
        }
      })
      document.execCommand = command => {
        if (command !== 'copy') return false
        globalThis.attemptedLegacy = true
        return true
      }
      globalThis.orca = {
        on() {},
        plugin: {
          async request(method, input) {
            if (method === 'fig.copyPng') {
              globalThis.pngCalls = (globalThis.pngCalls || 0) + 1
              globalThis.nativePng = input
              return globalThis.pngStatus ?? 'unsupported'
            }
            if (method === 'fig.matches') return !globalThis.mismatch
            if (method !== 'fig.active' || !globalThis.activePath) return null
            if (!document.getElementById(input.marker)) throw Error('No active tab marker')
            if (globalThis.delay) await new Promise(resolve => { globalThis.release = resolve })
            return { path: globalThis.activePath, status: globalThis.result || 'verified' }
          }
        },
        document: {
          onDidChange(handler) {
            globalThis.changeAccess = handler
            return { dispose() {} }
          },
          session: async (opts) => ({
            value: opts.decode({ kind: 'bytes', bytes }),
            readOnly,
            onReplace() {},
            async flush() {
              if (globalThis.hold) await new Promise((resolve) => { globalThis.unblock = resolve })
            },
            change(next) {
              this.value = next
              globalThis.updated = new Uint8Array(opts.encode(next).bytes).toBase64()
            }
          })
        },
        files: {
          saveAs({ data, mimeType, suggestedName }) {
            globalThis.lastExport = { mimeType, suggestedName, bytes: new Uint8Array(data).toBase64() }
            if (globalThis.rejectSave) throw Error('Save failed')
            globalThis.png = [...new Uint8Array(data).slice(0, 8)]
            return { status: globalThis.saveStatus || 'cancelled' }
          }
        }
      }
    },
    Buffer.from(orbit).toString('base64')
  )
  const open = async (suffix = '') => {
    await page.goto('https://editor.test/index.html' + suffix)
    await page.locator('canvas[data-ready="1"]').waitFor()
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const source = '/designs/별자리 여행.fig'
  const target = page.getByLabel('Element link', { exact: true })
  const zoom = () => button('Fit to window').innerText()
  const follow = async (link) => {
    if (!await target.count()) await button('Open element link').click()
    await target.fill(link)
    if (await page.getByLabel('Saved FIG path').count()) await page.getByLabel('Saved FIG path').fill(source)
    await button('Open').click()
  }
  const copy = async () => {
    await button('Layer actions').click()
    await page.getByRole('menuitem', { name: 'Copy element link' }).click()
    if (await page.getByLabel('Saved FIG path').count()) {
      await page.getByLabel('Saved FIG path').fill(source)
      await button('Copy link').click()
    }
    return page.evaluate(() => globalThis.copied)
  }
  try {
    await open()
    const manifest = JSON.parse(await readFile('orca-plugin.json', 'utf8'))
    const editor = manifest.contributes.customEditors.find(item => item.id === 'openpencil')
    assert.equal(await page.title(), 'FIG Editor for Orca')
    assert.equal(manifest.name, await page.title())
    assert.equal(editor.title, manifest.name)
    assert.equal(await page.locator('header .brand').innerText(), editor.title)
    assert.equal(await button('Export').count(), 1, 'Export is available without a selection')
    async function exportFile(label) {
      await page.evaluate(() => { globalThis.lastExport = null })
      await button('Export').click()
      await button(label).click()
      await page.waitForFunction(() => !!globalThis.lastExport)
      return page.evaluate(() => globalThis.lastExport)
    }
    const first = await exportFile('PNG, current page')
    assert.equal(first.mimeType, 'image/png')
    assert.equal(first.suggestedName, 'Orbit - Orbit · Symbols.png')
    const bytes = Buffer.from(first.bytes, 'base64')
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [496, 306])
    await page.getByText('Export cancelled.').waitFor()
    await button('Lunar').click()
    await button('Zoom in').click()
    await button('Properties panel').click()
    await page.evaluate(() => { globalThis.saveStatus = 'saved' })
    assert.equal((await exportFile('PNG, current page')).bytes === first.bytes, true)
    await page.getByText('PNG exported.').waitFor()
    assert.equal(await button('Lunar').getAttribute('aria-pressed'), 'true')
    await button('Export').focus()
    await page.keyboard.press('Enter')
    await button('PDF, current page').waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await button('Lunar').getAttribute('aria-pressed'), 'true')
    await button('Export').focus()
    await page.keyboard.press('Escape')
    assert.equal(await button('Lunar').getAttribute('aria-pressed'), 'false', 'Escape resets the selection when Export is closed')
    const all = await exportFile('PDF, all pages')
    assert.equal(all.suggestedName, 'Orbit.pdf')
    assert.equal(all.mimeType, 'application/pdf')
    assert.ok(Buffer.from(all.bytes, 'base64').toString('latin1').startsWith('%PDF-'))
    await page.getByLabel('Page', { exact: true }).selectOption('334:3')
    await page.waitForFunction(() => document.querySelector('[data-layer-id="334:22"]'))
    const second = await exportFile('PNG, current page')
    assert.equal(Buffer.from(second.bytes, 'base64').readUInt32BE(20), 112)
    await page.evaluate(() => { globalThis.rejectSave = true })
    const pdf = await exportFile('PDF, current page')
    assert.equal(pdf.suggestedName, 'Orbit - Palette.pdf')
    await page.getByText(/Could not save PDF/).waitFor()
    await page.evaluate(data => sessionStorage.setItem('saved', data),
      Buffer.from(study).toString('base64'))
    await open()
    const gallery = await exportFile('PDF, all pages')
    const pdfText = Buffer.from(gallery.bytes, 'base64').toString('latin1')
    assert.deepEqual(pdfText.match(/\/MediaBox \[[^\]]+\]/g), ['/MediaBox [0 0 512 400]', '/MediaBox [0 0 496 112]'])
    assert.match(pdfText, /\/Subtype \/Image/)
    assert.match(pdfText, /\/ToUnicode /)
    const png = await exportFile('PNG, current page')
    const pixels = await page.evaluate(async data => {
      const image = await createImageBitmap(new Blob([Uint8Array.fromBase64(data)], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
      ctx.drawImage(image, 0, 0)
      const sample = (x, y) => [...ctx.getImageData(x, y, 1, 1).data]
      const ink = [28, 57, 86, 115, 144].map(x =>
        ctx.getImageData(x, 320, 29, 78).data.filter((v, i) => i % 4 === 3 && v >= 192).length)
      return { sun: sample(482, 348), edge: sample(0, 399), ink }
    }, png.bytes)
    assert.deepEqual(pixels.sun, [255, 226, 115, 255])
    assert.equal(pixels.edge[3], 255)
    assert.ok(pixels.ink.every(count => count > 65) && new Set(pixels.ink).size > 2)
    await page.evaluate(() => sessionStorage.removeItem('saved'))
    await checkFonts(page, open, exportFile)
    await interactions(page, open)
    await open()
    assert.equal(await button('Copy link').count(), 0)
    await button('Lunar').click()
    await button('Add text').click()
    const content = page.getByLabel('Text content', { exact: true })
    await content.fill('오늘의 별')
    await content.evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', isComposing: true, bubbles: true
    })))
    assert.ok(await content.evaluate(el => el === document.activeElement))
    await content.press('Enter')
    await page.getByText(/Tab updated/).waitFor()
    await button('Solar').click()
    await button('오늘의 별').click()
    assert.equal(await content.inputValue(), '오늘의 별')
    const priorText = await exportFile('PNG, current page')
    await content.fill('내일의 별')
    await content.press('Enter')
    await page.getByText(/Tab updated/).waitFor()
    assert.notEqual((await exportFile('PNG, current page')).bytes === priorText.bytes, true)
    await button('Undo').click()
    assert.equal(await content.inputValue(), '오늘의 별')
    await button('Redo').click()
    assert.equal(await content.inputValue(), '내일의 별')
    await page.getByText(/Tab updated/).waitFor()
    await page.evaluate(() => sessionStorage.setItem('saved', globalThis.updated))
    await open()
    await button('Lunar children').click()
    await button('내일의 별').click()
    assert.equal(await content.inputValue(), '내일의 별')
    await page.evaluate(() => sessionStorage.removeItem('saved'))
    await open()
    await button('Lunar children').click()
    await button('Star').waitFor()
    assert.ok(await page.evaluate(async () => (await document.fonts.load('13px "Orbit Hangul"', '달빛')).length))
    await button('Lunar').click()
    const one = await copy()
    assert.equal(one, source + '#node=334:4')
    await button('Solar').click({ modifiers: ['Shift'] })
    const many = await copy()
    assert.ok(many.includes('/334:4,334:8/'))
    await page.evaluate(() => { globalThis.block = true })
    await copy()
    assert.equal(await page.evaluate(() => !!globalThis.attemptedLegacy), false)
    const manual = page.getByRole('textbox', { name: 'Copy manually' })
    assert.equal(await manual.inputValue(), many)
    assert.equal(await page.evaluate(() => globalThis.attempted), true)
    assert.ok(await manual.evaluate(el => el === document.activeElement &&
      el.selectionStart === 0 && el.selectionEnd === el.value.length))
    await page.keyboard.press('Escape')
    await page.getByLabel('Page', { exact: true }).selectOption('334:3')
    await button('#172444').waitFor()
    assert.equal(await manual.count(), 0)
    await button('Zoom out').click()
    const far = await zoom()
    await follow(one)
    await page.getByText('Fitted 1 layer to the canvas.').waitFor()
    assert.equal(await button('Lunar').getAttribute('aria-pressed'), 'true')
    assert.notEqual(await zoom(), far)
    assert.equal(await target.count(), 0)
    await follow(many)
    await page.getByText('Fitted 2 layers to the canvas.').waitFor()
    for (const layer of ['Lunar', 'Solar']) assert.equal(await button(layer).getAttribute('aria-pressed'), 'true')
    await follow('file:///tmp/a.fig')
    await page.getByText(/A file link/).waitFor()
    assert.equal(await button('Lunar').getAttribute('aria-pressed'), 'true')
    await follow(many.replace('334:8','334:99'))
    await page.getByText(/deleted or moved/).waitFor()
    assert.equal(await button('Solar').getAttribute('aria-pressed'), 'true')
    await follow(one.replace('334:4', '334:5'))
    assert.equal(await button('Moon').getAttribute('aria-pressed'), 'true')
    await button('Lunar').click()
    const name = page.getByLabel('Layer name')
    await page.evaluate(() => { globalThis.hold = true })
    await name.fill('Luna')
    await name.press('Enter')
    await page.waitForFunction(() => !!globalThis.unblock)
    await button('Layer actions').click()
    assert.ok(await page.getByRole('menuitem', { name: 'Copy element link' }).isDisabled())
    await page.keyboard.press('Escape')
    await page.evaluate(() => { globalThis.hold = false; globalThis.unblock() })
    await page.getByText(/Tab updated/).waitFor()
    await page.evaluate(() => { globalThis.mismatch = true })
    await follow(one)
    await page.getByText(/Check the path/).waitFor()
    await page.evaluate(() => { globalThis.mismatch = false })
    await follow(one)
    await page.getByText(/Fitted 1 layer/).waitFor()
    const saved = await page.evaluate(() => globalThis.updated)
    const file = await openFig(Uint8Array.from(Buffer.from(saved, 'base64')).buffer)
    assert.equal(file.graph.getNode('334:4').name, 'Luna')
    await button('Undo').click()
    assert.equal(await name.inputValue(), 'Lunar')
    await page.evaluate(() => globalThis.changeAccess?.({ readOnly: true }))
    assert.ok(await name.isDisabled(), '권한이 바뀌면 즉시 Read-only으로 전환')
    await page.evaluate(() => globalThis.changeAccess?.({ readOnly: false }))
    assert.ok(await name.isEnabled())
    await page.getByLabel('Page', { exact: true }).selectOption('334:3')
    await button('#172444').waitFor()
    assert.equal(await button('Copy link').count(), 0)
    await page.evaluate(value => sessionStorage.setItem('saved', value), saved)
    await open()
    await follow(one)
    assert.equal(await name.inputValue(), 'Luna')
    await page.evaluate(path => { globalThis.activePath = path }, source)
    await button('Layer actions').click()
    await page.getByRole('menuitem', { name: 'Copy element link' }).click()
    assert.equal(await page.getByLabel('Saved FIG path').count(), 0)
    assert.equal(await page.evaluate(() => globalThis.copied), one)
    await page.evaluate(() => sessionStorage.removeItem('saved'))
    await open('?readonly')
    assert.ok(await button('Add text').isDisabled())
    await follow(one)
    await name.waitFor()
    assert.equal(await name.inputValue(), 'Lunar')
    assert.ok(await name.isDisabled())
    for (const width of [1000, 950, 680, 400, 320]) {
      await page.setViewportSize({ width, height: 700 })
      if (width > 480) {
        assert.ok(await page.locator('header .title').evaluate(el => el.clientWidth >= el.scrollWidth),
          'The longer editor name must leave room for the Orbit filename at ' + width)
      }
      const trigger = await button('Export').boundingBox()
      assert.ok(trigger.x + trigger.width >= width - 20, 'Keep Export on the right at ' + width)
      await button('Export').click()
      const options = page.getByRole('group', { name: 'Export options' })
      await options.waitFor()
      const rect = await options.boundingBox()
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width && rect.y >= 0 && rect.y + rect.height <= 700)
      await page.keyboard.press('Escape')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width))
    }
  } finally {
    if (errors.length) console.error(errors)
  }
  assert.deepEqual(errors, [])
  console.log('Chromium 모의 호스트 검증 통과')
} finally {
  await browser.close()
}
