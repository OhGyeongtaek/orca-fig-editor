import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'

test('설치 매니페스트는 고정된 폴더와 번들만 읽는 로컬 stdio 하나를 등록한다', () => {
  const plugin = JSON.parse(readFileSync(new URL('./orca-plugin.json', import.meta.url)))
  assert.equal(plugin.execution, 'declarative')
  assert.deepEqual(Object.keys(plugin.contributes), ['mcpServers'])
  const [server, ...others] = plugin.contributes.mcpServers
  assert.equal(others.length, 0)
  assert.equal(server.name, 'openpencil_fig_links')
  assert.ok(isAbsolute(server.command))
  const [, , , bundle, folder, id] = server.args
  assert.ok(isAbsolute(bundle) && isAbsolute(folder) && folder !== '/')
  assert.match(id, /^\d+:\d+$/)
  assert.deepEqual(server.args, ['--permission', '--allow-fs-read=' + bundle,
    '--allow-fs-read=' + folder, bundle, folder, id])
  assert.deepEqual(server.env, { NODE_OPTIONS: '', NODE_PATH: '' })
  assert.deepEqual(readFileSync(bundle), readFileSync(new URL('./fig-links.cjs', import.meta.url)))
})
