import { orbit } from '../scripts/sample.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { openFig, saveFig, openDocument, detectKind } from '../src/fig.js'
import { penFormat } from '@open-pencil/core/io'
import { selectionInfo } from '../src/selection.js'

const sample = () => Uint8Array.from(orbit).buffer

test('FIG를 편집 후 재열면 문서명, 페이지, 노드 ID와 수정값이 유지된다', async () => {
  const file = await openFig(sample())
  const [page] = file.graph.getPages()
  const [node] = file.graph.getChildren(page.id)
  file.graph.updateNode(node.id, { name: '새 이름', x: 47 })
  const next = await openFig(await saveFig(file))
  assert.equal(next.name, 'Orbit')
  assert.equal(next.graph.rootId, file.graph.rootId)
  assert.equal(next.graph.getPages().length, 2)
  assert.equal(next.graph.getPages()[0].id, page.id)
  assert.equal(next.graph.getNode(node.id).name, '새 이름')
  assert.equal(next.graph.getNode(node.id).x, 47)
})

test('잘못된 FIG를 빈 문서로 덮지 않는다', async () => {
  await assert.rejects(openFig(new Uint8Array([0, 255]).buffer))
})

test('단일 및 다중 선택은 현재 문서와 페이지 ID 및 선택한 레이어를 제공한다', async () => {
  const file = await openFig(sample())
  const one = selectionInfo(file, '334:2', new Set(['334:4']))
  assert.deepEqual(one, {
    rootId: '334:1',
    pageId: '334:2',
    nodes: [{ id: '334:4', name: 'Lunar' }]
  })
  const many = selectionInfo(file, '334:2', new Set(['334:4', '334:8']))
  assert.deepEqual(many.nodes, [...one.nodes, { id: '334:8', name: 'Solar' }])
})

test('빈 선택과 삭제된 노드, 이전 페이지가 섞인 선택을 차단한다', async () => {
  const file = await openFig(sample())
  assert.equal(selectionInfo(file, '334:2', new Set()), null)
  assert.equal(selectionInfo(file, '334:2', new Set(['334:4', '334:999'])), null)
  assert.equal(selectionInfo(file, '334:3', new Set(['334:4'])), null)
})

test('오프라인 웹폰트 7종을 디코딩하고 배포본에 원본 TTF를 남기지 않는다', async () => {
  const { default: decode } = await import('../src/woff2.js')
  const fonts = ['CaveatVariable', 'Inter-SemiBold', 'InterVariable', 'InterVariable-Italic',
    'NotoNaskhArabic-Regular', 'OpenPencilEmojiMetrics-Regular', 'OrbitHangul-Regular']
  assert.deepEqual(readdirSync('editor').filter(f => /\.(ttf|otf|woff2?)$/i.test(f)).sort(),
    fonts.map(name => name + '.woff2').sort())
  for (const name of fonts) {
    const bytes = readFileSync('editor/' + name + '.woff2')
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2')
    const decoded = await decode(bytes)
    const sfnt = new DataView(decoded.buffer, decoded.byteOffset)
    assert.equal(sfnt.getUint32(0), 0x00010000)
    if (name === 'OpenPencilEmojiMetrics-Regular') {
      // An empty glyf table makes Chromium reject this metrics-only font.
      const tables = Array.from({ length: sfnt.getUint16(4) }, (_, i) => 12 + i * 16)
      const glyphs = tables.find(offset => sfnt.getUint32(offset) === 0x676c7966)
      assert.equal(sfnt.getUint32(glyphs + 12), 10)
    }
  }
  for (const name of ['NanumGothic', 'NotoNaskhArabic']) {
    assert.match(readFileSync('licenses/' + name + '-OFL.txt', 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/)
  }
})

test('같은 웹폰트의 동시 디코딩을 공유하고 실패한 요청만 재시도한다', async () => {
  const { cachedFontLoader } = await import('../src/woff2.js')
  let calls = 0
  const load = cachedFontLoader(async key => {
    calls++
    if (calls === 1) throw Error('Unavailable')
    return key
  })
  await assert.rejects(load('A'), /Unavailable/)
  assert.deepEqual(await Promise.all([load('A'), load('A'), load('B')]), ['A', 'A', 'B'])
  assert.equal(calls, 3)
})

const pen = (extra = {}) =>
  new TextEncoder().encode(
    JSON.stringify({
      version: '2.26',
      children: [
        {
          type: 'page',
          id: 'p1',
          name: 'Board',
          children: [
            { type: 'frame', id: 'f1', name: '화면', x: 0, y: 0, width: 200, height: 100, fill: '#FFFFFF', ...extra }
          ]
        }
      ]
    })
  ).buffer

test('.pen opens with the existing reader as a read-only document without link identity', async () => {
  const file = await openDocument(pen(), 'pen')
  assert.equal(file.kind, 'pen')
  assert.equal(file.readOnly, true)
  assert.equal(file.stamp, '')
  assert.equal(file.name, 'Board.pen')
  assert.equal(file.graph.getChildren(file.graph.getPages()[0].id)[0].name, '화면')
})

test('Missing file type falls back to content sniffing and FIG stays editable', async () => {
  assert.equal((await openDocument(pen())).kind, 'pen')
  const fig = await openDocument(sample())
  assert.equal(fig.kind, 'fig')
  assert.equal(fig.readOnly, false)
  assert.equal(fig.name, 'Orbit')
  assert.ok(fig.stamp)
})

test('Corrupt .pen is never opened as an empty document', async () => {
  await assert.rejects(openDocument(new TextEncoder().encode('{"version":').buffer, 'pen'))
  await assert.rejects(openDocument(new TextEncoder().encode('not json').buffer, 'pen'))
  await assert.rejects(openDocument(new Uint8Array([0, 255]).buffer, 'pen'))
})

test('Content detection survives long leading whitespace and a BOM, and picks the right label', async () => {
  const text = new TextDecoder().decode(new Uint8Array(pen()))
  const padded = new TextEncoder().encode(' '.repeat(200) + '\n' + text).buffer
  assert.equal((await openDocument(padded)).kind, 'pen')
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)]).buffer
  assert.equal((await openDocument(bom)).kind, 'pen')
  assert.equal(detectKind(padded), 'pen')
  assert.equal(detectKind(new Uint8Array([0, 255]).buffer), 'fig')
  assert.equal(detectKind(new Uint8Array([0, 255]).buffer, 'pen'), 'pen')
  assert.equal(detectKind(padded, '.FIG'), 'fig')
})

test('.pen preview preserves the default reader’s text and paint', async () => {
  const bytes = pen({ layout: 'none', children: [
    { type: 'icon_font', id: 'glyph', iconFontName: 'home', fontSize: 24, fill: '#000000' },
    { type: 'text', id: 'label', content: 'home', fontSize: 24, x: 60, fill: '#000000' }
  ] })
  const read = await penFormat.readDocument({ name: 'document.pen', data: new Uint8Array(bytes) })
  const preview = await openDocument(bytes, 'pen')
  const text = (graph) => ['glyph', 'label'].map(id => {
    const { type, text, fills, opacity } = graph.getNode(id)
    return { type, text, fills, opacity }
  })
  assert.deepEqual(text(preview.graph), text(read.graph))
})
