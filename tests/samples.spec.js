import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openFig } from '../src/fig.js'

test('배포 생성기는 실행할 때마다 새 폴더에 기존 Orbit과 내보내기 실습 자료를 만든다', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'orbit-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const dir of ['editor', 'scripts']) mkdirSync(join(cwd, dir))
  for (const file of ['editor/sample.mjs', 'editor/canvaskit.wasm', 'editor/taffy.wasm',
    'scripts/create-samples.mjs', 'scripts/landscape.png']) {
    copyFileSync(file, join(cwd, file))
  }
  const generate = () => execFileSync(process.execPath, ['scripts/create-samples.mjs'],
    { cwd, encoding: 'utf8' }).trim()
  const output = generate()
  assert.notEqual(output, generate())
  const orbit = readFileSync(join(output, 'Orbit.fig'))
  assert.equal(createHash('sha256').update(orbit).digest('hex'),
    '42c251c2937fd8a5da375199e71e22ab85592fc4868e601223d0cf09e5dd6d2d')
  const fixture = readFileSync(join(output, 'Orbit-Study.fig'))
  assert.equal(createHash('sha256').update(fixture).digest('hex'),
    'ae3d96bc688dd0ce4c3e476e0a8ca9b27a0c14f3c8b5de599b78f5fe19991159')
  const study = await openFig(Uint8Array.from(fixture).buffer)
  assert.deepEqual(study.graph.getPages().map(page => page.name), ['Gallery', 'Palette'])
  // Baseline d3e43c49, including all nodes and image bytes except the old editing session identity.
  assert.equal(studyDigest(study.graph), '8ce4e1096044fa5103d63f7e53145f09e334340bc6e07bf586b43cc3396fce2d')
  assert.equal(study.graph.images.size, 1)
  assert.equal(study.graph.getNode('1338480853:1').text, '오늘의 달빛')
})

function studyDigest(graph) {
  const visit = id => {
    const node = graph.getNode(id)
    const pluginData = id === graph.rootId
      ? node.pluginData?.filter(entry => entry.pluginId !== 'orca-fig-elements' || entry.key !== 'identity')
      : node.pluginData
    return [{ ...node, pluginData }, ...graph.getChildren(id).flatMap(child => visit(child.id))]
  }
  const hash = createHash('sha256').update(JSON.stringify(visit(graph.rootId)))
  for (const [id, bytes] of graph.images) hash.update(id).update(bytes)
  return hash.digest('hex')
}
