import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { exportFigFile } from '@open-pencil/core/io/formats/fig'
import { openFig, saveFig } from '../src/fig.js'
import * as links from '../src/selection.js'

const sample = Uint8Array.from(readFileSync('samples/Orbit.fig')).buffer
const digest = createHash('sha256').update(new Uint8Array(sample)).digest('hex')

test('파일 경로나 이름 없이 단일·다중 요소 링크를 같은 사본에서 다시 연다', async () => {
  const file = await openFig(sample)
  assert.equal(file.stamp, digest)
  for (const ids of [['334:4'], ['334:5', '334:8']]) {
    const info = links.selectionInfo(file, '334:2', new Set(ids))
    const link = links.elementLink(info, digest)
    assert.equal(link, '#openpencil-fig/v1/334:1/334:2/' + ids.join(',') + '/' + digest)
    const next = await openFig(sample.slice(0))
    assert.deepEqual(links.resolveLink(link, next), { pageId: '334:2', ids })
  }
})

test('같은 ID를 가진 별도 문서는 거절하고 수정·저장한 같은 문서에서는 링크를 유지한다', async () => {
  const file = await openFig(sample)
  const info = links.selectionInfo(file, '334:2', new Set(['334:4']))
  assert.equal(links.elementLink(info, ''), '')
  assert.equal(links.elementLink(null, digest), '')
  const old = links.elementLink(info, digest)
  file.name = '한글 공백 문서'
  file.graph.updateNode('334:4', { name: '카드 하나' })
  const bytes = await saveFig(file)
  const changed = await openFig(bytes)
  const stamp = changed.stamp
  assert.notEqual(stamp, digest)
  assert.equal(changed.originalStamp, digest)
  const source = await openFig(sample)
  const other = await exportFigFile(source.graph, { documentName: '별도 문서' })
  const independent = await openFig(other.slice().buffer)
  assert.equal(independent.graph.rootId, changed.graph.rootId)
  assert.notEqual(independent.stamp, stamp)
  assert.throws(() => links.resolveLink(old, independent), /original FIG/)
  assert.deepEqual(links.resolveLink(old, changed).ids, ['334:4'])
  const fresh = links.elementLink(links.selectionInfo(changed, '334:2', new Set(['334:4'])), stamp)
  assert.deepEqual(links.resolveLink(fresh, changed).ids, ['334:4'])
  assert.equal(changed.graph.getNode('334:4').name, '카드 하나')
})

test('경로, 스킴, 외부 링크, 중복, 과도한 길이, 페이지 불일치와 부분 삭제는 전체 거절한다', async () => {
  const file = await openFig(sample)
  const link = links.elementLink(links.selectionInfo(file, '334:2', new Set(['334:4', '334:8'])), digest)
  for (const bad of ['', 'https://host/a.fig', 'file:///a.fig', 'javascript:alert(1)', '/a.fig' + link,
    link + '?node=x', link + '\nend', link.slice(0, -1), link.replace('v1', 'v2'), link.replace('334:4', '..'),
    link.replace('334:1', '123:1'), link.replace('334:2', '334:3'), link.replace('334:2', '334:999'),
    link.replace('334:8', '334:5'), link.replace('334:4', '334:2'), link.replace('334:4', '334:8'), link.replace('334:4', '0:1,'.repeat(10000))]) {
    assert.throws(() => links.resolveLink(bad, file))
  }
  file.graph.deleteNode('334:8')
  const reopened = await openFig(await saveFig(file))
  assert.throws(() => links.resolveLink(link, reopened), /deleted or moved/)
})

test('새 요소는 저장하기 전 디스크 사본에서 열 수 없고 두 번 저장해도 링크가 유지된다', async () => {
  const file = await openFig(sample)
  const node = file.graph.createNode('RECTANGLE', '334:2', { name: '새 도형' })
  const link = links.elementLink(links.selectionInfo(file, '334:2', new Set([node.id])), file.stamp)
  assert.deepEqual(links.resolveLink(link, file).ids, [node.id])
  const disk = await openFig(sample)
  assert.throws(() => links.resolveLink(link, disk), /deleted or moved/)
  const first = await openFig(await saveFig(file))
  first.graph.updateNode('334:8', { name: '기존 도형 편집' })
  const second = await openFig(await saveFig(first))
  assert.deepEqual(links.resolveLink(link, second).ids, [node.id])
  const data = second.graph.getNode(second.graph.rootId).pluginData
  assert.equal(data.filter(x => x.pluginId === 'orca-fig-elements').length, 1)
  assert.ok(data.some(x => x.pluginId === 'open-pencil' && x.key === 'documentId'))
})

test('동일한 초기 파일에서 별도로 편집한 사본 간에는 편집 후 복사한 링크가 통하지 않는다', async () => {
  async function branch(name) {
    const file = await openFig(sample)
    file.graph.updateNode('334:8', { name })
    return openFig(await saveFig(file))
  }
  const a = await branch('해 A')
  const b = await branch('해 B')
  const link = links.elementLink(links.selectionInfo(a, '334:2', new Set(['334:4'])), a.stamp)
  assert.notEqual(a.stamp, b.stamp)
  assert.throws(() => links.resolveLink(link, b), /original FIG/)
  assert.deepEqual(links.resolveLink(link, await openFig(await saveFig(a))).ids, ['334:4'])
})
