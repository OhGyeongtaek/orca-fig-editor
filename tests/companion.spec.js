import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { folderId } from '../mcp/scope.mjs'

const configure = (...args) => execFileSync(process.execPath, ['mcp/configure.mjs', ...args], { stdio: 'pipe' })

test('설정 도구는 절대 경로로 지정한 폴더 하나만 허용하는 선택 플러그인을 만들고 기존 파일은 보존한다', t => {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'fig-links-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, '사용자 파일')
  const output = join(base, '설치 폴더')
  const bundle = join(output, 'fig-links.cjs')
  mkdirSync(root)
  symlinkSync(root, join(base, 'link'))
  for (const invalid of ['', '.', '/', join(base, 'link'), join(base, 'missing')]) {
    assert.throws(() => configure(invalid, output))
  }
  assert.throws(() => configure(root, join(root, 'plugin')))
  assert.throws(() => configure(root, output, base))
  configure(root, output)
  assert.throws(() => configure(root, output))
  const manifest = JSON.parse(readFileSync(join(output, 'orca-plugin.json')))
  assert.equal(manifest.execution, 'declarative')
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.id, 'openpencil-fig-links-mcp')
  assert.equal(manifest.capabilities, undefined)
  assert.deepEqual(Object.keys(manifest.contributes), ['mcpServers'])
  assert.deepEqual(manifest.contributes.mcpServers, [{
    name: 'openpencil_fig_links',
    command: process.execPath,
    args: ['--permission', '--allow-fs-read=' + bundle, '--allow-fs-read=' + root,
      bundle, root, folderId(root)],
    env: { NODE_OPTIONS: '', NODE_PATH: '' }
  }])
  for (const path of ['LICENSE', 'THIRD_PARTY_NOTICES.txt', ...readdirSync('licenses').map(n => 'licenses/' + n)]) {
    assert.deepEqual(readFileSync(join(output, path)), readFileSync(path))
  }
  assert.deepEqual(readFileSync(bundle), readFileSync('mcp/fig-links.cjs'))
  assert.match(readFileSync(join(output, 'manifest.test.mjs'), 'utf8'), /openpencil_fig_links/)
})

test('허용 폴더 하나를 주면 전용 설치 폴더를 자동 생성한다', t => {
  const home = mkdtempSync(join(realpathSync(tmpdir()), 'pencil-home-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const root = join(home, '디자인')
  mkdirSync(root)
  const create = () => execFileSync(process.execPath, ['mcp/configure.mjs', root], {
    env: { ...process.env, HOME: home }, encoding: 'utf8', stdio: 'pipe'
  }).trim()
  const dir = create()
  assert.ok(dir.startsWith(join(home, '.openpencil-links-')))
  assert.notEqual(dir, create())
  const manifest = JSON.parse(readFileSync(join(dir, 'orca-plugin.json')))
  assert.equal(manifest.version, '0.6.0')
  assert.equal(manifest.contributes.mcpServers[0].args.at(-2), root)
})
