import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { openFig } from '../src/fig.js'

import * as api from '../src/export.js'
const sample = () => openFig(Uint8Array.from(readFileSync('samples/Orbit.fig')).buffer)

test('page export includes all visible roots in page order and excludes hidden layers', async () => {
  const { graph } = await sample()
  assert.deepEqual(api.pageSpecs(graph, '334:2').map(s => s.nodeIds), [['334:4', '334:8']])
  graph.updateNode('334:4', { visible: false })
  assert.deepEqual(api.pageSpecs(graph, '334:2', true).map(s => s.nodeIds),
    [['334:8'], ['334:22', '334:23', '334:24', '334:25']])
  graph.updateNode('334:8', { visible: false })
  assert.throws(() => api.pageSpecs(graph, '334:2'), /visible/)
  assert.deepEqual(api.pageSpecs(graph, '334:2', true).map(s => s.pageId), ['334:3'])
})

test('export suggests safe names and keeps Korean and spaces', () => {
  assert.equal(api.exportName('고객 화면.FIG', '첫 페이지', 'png'), '고객 화면 - 첫 페이지.png')
  assert.equal(api.exportName('Orbit.fig', null, 'pdf'), 'Orbit.pdf')
  assert.doesNotMatch(api.exportName('../a/', 'x:y?*', 'pdf'), /[/:?*]/)
  assert.ok(Buffer.byteLength(api.exportName('별'.repeat(200), '쪽'.repeat(100), 'png')) < 255)
})

test('PNG preserves normal resolution and scales down oversized content without cropping', () => {
  assert.equal(api.pngScale(4800, 900), 1)
  assert.equal(api.pngScale(16384, 2048), 0.5)
  assert.throws(() => api.pngScale(0, 400))
})
