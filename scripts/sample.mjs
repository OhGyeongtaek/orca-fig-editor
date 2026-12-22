import { SceneGraph } from '@open-pencil/scene-graph'
import { exportFigFile } from '@open-pencil/core/io/formats/fig'
import { mkdir, writeFile } from 'node:fs/promises'

let id = 0
const graph = new SceneGraph(() => `334:${++id}`)
const page = graph.getPages()[0]
graph.updateNode(page.id, { name: 'Orbit · Symbols' })
const alternate = graph.addPage('Palette')
function shape(parent, type, name, x, y, width, height, hex, radius = 0) {
  const [r, g, b] = hex.match(/../g).map((v) => parseInt(v, 16) / 255)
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
await mkdir('samples', { recursive: true })
await writeFile('samples/Orbit.fig', await exportFigFile(graph, { documentName: 'Orbit' }))
