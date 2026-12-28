import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, symlinkSync, linkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import * as paths from '../worker/path.mjs'

test('경로가 명시된 같은 바이트의 FIG만 통과하고 링크·충돌·대체는 차단한다', t => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'fig-links-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const folder = join(dir, '카드')
  mkdirSync(folder)
  const path = join(folder, '여행 카드.fig')
  copyFileSync('samples/Orbit.fig', path)
  const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex')
  const check = (p, sha = sha256) => paths.sameSavedFile({ path: p, sha256: sha })
  assert.equal(check(path), true)
  symlinkSync(path, join(dir, 'link.fig'))
  symlinkSync(folder, join(dir, 'shortcut'))
  for (const p of ['', 'foo.fig', path + '.txt', path + '/..', join(dir, 'link.fig'),
    join(dir, 'shortcut', '여행 카드.fig'), folder + '/../카드/여행 카드.fig']) assert.equal(check(p), false)
  assert.equal(check(path, '0'.repeat(64)), false)
  writeFileSync(path, 'different')
  assert.equal(check(path), false)
  copyFileSync('samples/Orbit.fig', path)
  linkSync(path, join(dir, 'copy.fig'))
  assert.equal(check(path), false)
})

test('경로는 요청 본문이나 같은 내용의 사본이 아닌 이 탭의 일회성 표식에서만 얻는다', async t => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'bound-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const a = join(dir, '여행 버튼.fig')
  const b = join(dir, '같은 바이트.fig')
  for (const p of [a, b]) copyFileSync('samples/Orbit.fig', p)
  const sha256 = createHash('sha256').update(readFileSync(a)).digest('hex')
  const marker = 'openpencil-' + crypto.randomUUID()
  const input = { marker, sha256, path: b }
  const caller = { panel: { surface: 'editor', contributionId: 'openpencil' } }
  const { activeFile } = await import('../worker/active.mjs')
  const read = async key => key === marker ? { path: a, status: 'verified' } : null
  assert.equal((await activeFile(input, caller, read)).path, a)
  assert.equal((await activeFile(input, caller, async () => ({ path: b, status: 'verified' }))).path, b)
  for (const altered of [{ marker: 'unknown' }, { sha256: '1'.repeat(64) }]) {
    assert.ok(!(await activeFile({ ...input, ...altered }, caller, read))?.path)
  }
  assert.equal(await activeFile(input, { panel: { surface: 'panel' } }, read), null)
  assert.equal(await activeFile(input, caller, async () => null), null)
  assert.equal(await activeFile(input, caller, async () => { throw Error() }), null)
  writeFileSync(a, 'outside change')
  assert.deepEqual(await activeFile(input, caller, read), { status: 'conflict' })
})
