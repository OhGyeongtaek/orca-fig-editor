import assert from 'node:assert/strict'
import { SceneGraph } from '@open-pencil/scene-graph'
import { exportFigFile } from '@open-pencil/core/io/formats/fig'

export async function fontSample() {
  let id = 0
  const graph = new SceneGraph(() => `413:${++id}`)
  const fill = (r, g, b) => [{ type: 'SOLID', color: { r, g, b, a: 1 }, visible: true, opacity: 1, blendMode: 'NORMAL' }]
  const frame = graph.createNode('FRAME', graph.getPages()[0].id, {
    name: 'Offline fonts', x: 0, y: 0, width: 710, height: 400, fills: fill(1, 1, 1)
  })
  const rows = [
    ['한글 오프라인 테스트'],
    ['العربية مرحباً بالعالم', 'Noto Naskh Arabic'],
    ['A 😀 🌞 🚀 Z'],
    ['Inter Regular 400'],
    ['Inter Bold 800', 'Inter', 800],
    ['Italic 600', 'Inter', 600, true]
  ]
  for (const [i, [text, fontFamily = 'Inter', fontWeight = 400, italic = false]] of rows.entries()) {
    graph.createNode('TEXT', frame.id, {
      name: 'Sample ' + (i + 1), x: 26, y: 13 + i * 64, width: 650, height: 58,
      text, fontSize: 34, fontFamily, fontWeight, italic, fills: fill(0.03, 0.09, 0.13)
    })
  }
  return exportFigFile(graph, { documentName: 'Fonts' })
}

export async function checkFonts(page, open, exportFile) {
  await page.evaluate(data => sessionStorage.setItem('saved', data), Buffer.from(await fontSample()).toString('base64'))
  await open()
  const png = await exportFile('PNG, current page')
  const ink = await page.evaluate(async data => {
    const image = await createImageBitmap(new Blob([Uint8Array.fromBase64(data)], { type: 'image/png' }))
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    return Array.from({ length: 6 }, (_, i) => {
      const row = ctx.getImageData(0, i * 64, 680, 64).data
      return row.filter((value, index) => index % 4 === 0 && value < 200).length
    })
  }, png.bytes)
  assert.ok(ink.every(count => count > 400))
  assert.ok(ink[4] > ink[3])
  const pdf = Buffer.from((await exportFile('PDF, current page')).bytes, 'base64').toString('latin1')
  for (const name of ['OrbitHangul-Regular', 'NotoNaskhArabic-Regular', 'OpenPencilEmojiMetrics-Regular',
    'InterVariable_32opsz', 'InterVariable_32opsz_800wght', 'InterVariableItalic_32opsz_600wght']) {
    assert.ok(pdf.includes('+' + name + '\n'), name)
  }
  await page.evaluate(() => sessionStorage.removeItem('saved'))
}
