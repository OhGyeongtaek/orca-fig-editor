import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openFig, saveFig } from '../src/fig.js'
import { selectionInfo } from '../src/selection.js'

const sample = () => Uint8Array.from(readFileSync('samples/Orbit.fig')).buffer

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

test('오프라인 배포본에 나눔고딕 원본과 OFL 고지를 포함한다', async () => {
  const { createHash } = await import('node:crypto')
  assert.equal(createHash('sha256').update(readFileSync('editor/NanumGothic-Regular.ttf')).digest('hex'),
    '76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31')
  assert.match(readFileSync('licenses/NanumGothic-OFL.txt', 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/)
})
