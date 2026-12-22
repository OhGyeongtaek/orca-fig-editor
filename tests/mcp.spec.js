import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  copyFileSync, linkSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync,
  symlinkSync, writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { folderId } from '../mcp/scope.mjs'
import { createVerifier } from '../mcp/verify.mjs'

const sample = resolve('samples/Orbit.fig')

function fixture(t) {
  const before = process.cwd()
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'fig-check-'))
  const root = join(base, '허용 폴더')
  mkdirSync(root)
  t.after(() => {
    process.chdir(before)
    rmSync(base, { recursive: true, force: true })
  })
  return { base, root }
}

test('저장한 FIG를 디코딩하고 한글·공백 및 기호를 한 번만 인코딩한다', async t => {
  const { root } = fixture(t)
  const verify = await createVerifier(root, folderId(root))
  const name = '카드 100% (A)#1?.fig'
  copyFileSync(sample, join(root, name))
  const href = root.replaceAll(' ', '%20') + '/카드%20100%25%20%28A%29%231%3F.fig'
  assert.equal(verify({ name }), join(root, name) + '\n[' + name + '](' + href + ')')
})

test('미지정, 상대 경로, 루트, 임의 식별자, 심볼릭 링크와 교체된 폴더를 거부한다', async t => {
  const { base, root } = fixture(t)
  symlinkSync(root, join(base, 'link'))
  for (const path of [undefined, '', '.', '/', root + '/../', join(base, 'link')]) {
    assert.throws(() => folderId(path))
  }
  await assert.rejects(createVerifier(root, '0:1'))
  const pinned = folderId(root)
  const verify = await createVerifier(root, pinned)
  renameSync(root, join(base, 'old'))
  mkdirSync(root)
  copyFileSync(sample, join(root, 'a.fig'))
  assert.throws(() => verify({name: 'a.fig'}))
  await assert.rejects(createVerifier(root, pinned))
})

test('도구 인자로 폴더를 정할 수 없고 하위 폴더와 외부 파일, 링크 및 잘못된 FIG를 거부한다', async t => {
  const { base, root } = fixture(t)
  copyFileSync(sample, join(base, 'outside.fig'))
  copyFileSync(sample, join(root, 'ok.fig'))
  mkdirSync(join(root, 'sub'))
  copyFileSync(sample, join(root, 'sub', 'a.fig'))
  symlinkSync(join(base, 'outside.fig'), join(root, 'alias.fig'))
  symlinkSync(base, join(root, 'bypass'))
  linkSync(join(base, 'outside.fig'), join(root, 'hard.fig'))
  writeFileSync(join(root, 'corrupt.fig'), 'PK not a FIG')
  mkdirSync(join(root, 'folder.fig'))
  const verify = await createVerifier(root, folderId(root))
  assert.match(verify({ name: 'ok.fig' }), /ok\.fig/)
  assert.throws(() => verify({ name: 'ok.fig', root: base }))
  for (const name of [
    '../outside.fig', join(base, 'outside.fig'), 'alias.fig', 'hard.fig', 'bypass/outside.fig',
    'sub/a.fig', 'sub\\a.fig', 'missing.fig', 'corrupt.fig', 'folder.fig', '.fig', '.hidden.fig',
    'ok.fig\n', 'x\0.fig', 'fake.png', 'text](https://bad).fig', null, undefined
  ]) assert.throws(() => verify({name}), String(name))
})
