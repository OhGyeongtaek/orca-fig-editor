import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { constants, copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { folderId } from './scope.mjs'

function configure(root, output) {
  if (process.platform !== 'darwin' || Number(process.versions.node.split('.')[0]) < 24) {
    throw Error('Requires Node.js 24 or later on macOS.')
  }
  const id = folderId(root)
  if (!isAbsolute(output) || resolve(output) !== output || /[\p{Cc}\p{Cf}*\\]/u.test(output) ||
      output.startsWith(root + sep) || output === root) {
    throw Error('Choose a new absolute installation path outside the allowed folder.')
  }
  folderId(dirname(output))
  const bundle = join(output, 'fig-links.cjs')
  const manifest = {
    manifestVersion: 2,
    id: 'openpencil-fig-links-mcp',
    name: 'FIG Editor for Orca — FIG Links MCP',
    version: '0.6.0',
    license: 'MIT',
    description: 'Verify saved FIG files in one approved folder and return their paths and links.',
    engines: { orca: '>=1.4.315' },
    execution: 'declarative',
    contributes: {
      mcpServers: [{
        name: 'openpencil_fig_links',
        command: process.execPath,
        args: ['--permission', '--allow-fs-read=' + bundle, '--allow-fs-read=' + root,
          bundle, root, id],
        env: { NODE_OPTIONS: '', NODE_PATH: '' }
      }]
    }
  }
  mkdirSync(output, { mode: 0o700 })
  for (const file of ['fig-links.cjs', '../LICENSE', '../THIRD_PARTY_NOTICES.txt']) {
    copyFileSync(new URL(file, import.meta.url), join(output, file.split('/').at(-1)), constants.COPYFILE_EXCL)
  }
  const licenses = new URL('../licenses/', import.meta.url)
  mkdirSync(join(output, 'licenses'), { mode: 0o700 })
  for (const file of readdirSync(licenses, { withFileTypes: true })) {
    if (file.isFile() && file.name.endsWith('.txt')) {
      copyFileSync(new URL(file.name, licenses), join(output, 'licenses', file.name), constants.COPYFILE_EXCL)
    }
  }
  copyFileSync(new URL('manifest-check.mjs', import.meta.url), join(output, 'manifest.test.mjs'), constants.COPYFILE_EXCL)
  writeFileSync(join(output, 'orca-plugin.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
}

if (![3, 4].includes(process.argv.length)) {
  console.error('node mcp/configure.mjs "<absolute-folder>" [absolute-output]')
  process.exitCode = 1
} else {
  try {
    const output = process.argv[3] ?? join(homedir(), '.openpencil-links-' + randomUUID())
    configure(process.argv[2], output)
    console.log(output)
  } catch (error) {
    console.error(error.code || error.message)
    process.exitCode = 1
  }
}
