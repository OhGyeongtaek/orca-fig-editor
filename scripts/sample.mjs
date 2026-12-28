import { setCanvasKitLocator } from '@open-pencil/core/canvaskit'
import { SceneGraph } from '@open-pencil/scene-graph'
import { exportFigFile } from '@open-pencil/core/io/formats/fig'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

setCanvasKitLocator(file => new URL('../editor/' + file, import.meta.url).href)

let id = 0
let session = 334
const graph = new SceneGraph(() => `${session}:${++id}`)
const page = graph.getPages()[0]
graph.updateNode(page.id, { name: 'Orbit · Symbols' })
const alternate = graph.addPage('Palette')
function shape(parent, type, name, x, y, width, height, color, radius = 0) {
  const [r, g, b] = Array.isArray(color) ? color : color.match(/../g).map(v => parseInt(v, 16) / 255)
  return graph.createNode(type, parent.id, {
    name,
    x,
    y,
    width,
    height,
    cornerRadius: radius,
    fills: [{ type: 'SOLID', color: { r, g, b, a: 1 }, visible: true, opacity: 1, blendMode: 'NORMAL' }]
  })
}
const navy = '172444',
  mint = '67EAC7',
  violet = '655AE8',
  ivory = 'F4F0D8'
const moon = shape(page, 'FRAME', 'Lunar', 0, 0, 240, 306, navy, 22)
shape(moon, 'ELLIPSE', 'Moon', 44, 52, 152, 152, mint)
shape(moon, 'ELLIPSE', 'Shadow', 81, 30, 132, 132, navy)
shape(moon, 'ELLIPSE', 'Star', 156, 74, 24, 24, ivory)
const star = shape(page, 'FRAME', 'Solar', 256, 0, 240, 306, violet, 22)
for (let i = 0; i < 12; i++) {
  const angle = (i * Math.PI) / 6
  shape(star, 'ELLIPSE', 'Ray ' + (i + 1), 106 + 79 * Math.cos(angle), 118 + 79 * Math.sin(angle), 28, 28, ivory)
}
shape(star, 'ELLIPSE', 'Sun', 72, 84, 96, 96, ivory)
for (const [i, color] of [navy, mint, violet, ivory].entries()) {
  shape(alternate, 'RECTANGLE', '#' + color, i * 128, 0, 112, 112, color, 18)
}

export const orbit = await exportFigFile(graph, { documentName: 'Orbit' })

// Preserve the second editing session’s node IDs in the regression fixture.
session = 1338480853
id = 0
graph.updateNode(page.id, { name: 'Gallery' })
const greeting = shape(page, 'TEXT', 'Greeting', 12, 321, 300, 50, [0.12, 0.23, 0.62])
graph.updateNode(greeting.id, { text: '오늘의 달빛', fontSize: 31, fontFamily: 'Nanum Gothic' })
const image = await readFile(new URL('../scripts/landscape.png', import.meta.url))
const imageHash = createHash('sha1').update(image).digest('hex')
graph.images.set(imageHash, image)
const landscape = shape(page, 'RECTANGLE', 'Landscape', 400, 320, 96, 72, '000000')
graph.updateNode(landscape.id, {
  fills: [{ ...landscape.fills[0], type: 'IMAGE', imageHash, imageScaleMode: 'FILL' }]
})
shape(page, 'RECTANGLE', 'Left edge', -16, -8, 13, 400, [0.96, 0.42, 0.16])
const hidden = shape(page, 'RECTANGLE', 'Hidden', -456, -52, 900, 500, 'FF0000')
graph.updateNode(hidden.id, { visible: false })
export const study = await exportFigFile(graph, { documentName: 'Orbit Study' })
