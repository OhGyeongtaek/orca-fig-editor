import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { materializeFigArchive, readZipDirectory } from '@open-pencil/fig'
import { loadFigDataDecompressor } from '@open-pencil/kiwi/fig/container'
import { folderId, validName } from './scope.mjs'

const maxBytes = 32 * 1024 * 1024

function requireSafe(ok) {
  if (!ok) throw Error('Cannot verify a valid FIG in the permitted folder.')
}

function sameFile(a, b) {
  return b.isFile() && b.nlink === 1n && a.dev === b.dev && a.ino === b.ino &&
    a.size === b.size && a.ctimeNs === b.ctimeNs && a.mtimeNs === b.mtimeNs
}

function markdownPath(path) {
  return path.replace(/[\s%#?()\[\]]/gu, value =>
    value === '(' ? '%28' : value === ')' ? '%29' : encodeURIComponent(value))
}

export async function createVerifier(root, expectedId) {
  requireSafe(folderId(root) === expectedId)
  // 전용 stdio 프로세스의 cwd를 고정해 검사 도중 부모 경로가 바뀌어도 새 경로를 열지 않는다.
  process.chdir(root)
  function checkFolder() {
    requireSafe(folderId(root) === expectedId && folderId(process.cwd()) === expectedId)
  }
  checkFolder()
  await loadFigDataDecompressor()

  return input => {
    requireSafe(input && Object.keys(input).length === 1 && validName(input.name))
    const { name } = input
    checkFolder()
    const before = lstatSync(name, { bigint: true })
    requireSafe(before.isFile() && before.nlink === 1n && before.size > 0 && before.size <= maxBytes)
    const fd = openSync(name, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      requireSafe(sameFile(before, fstatSync(fd, { bigint: true })))
      const bytes = new Uint8Array(Number(before.size))
      requireSafe(readSync(fd, bytes) === bytes.length)
      const entries = readZipDirectory(bytes)
      requireSafe(entries && entries.filter(entry => entry.name === 'canvas.fig').length === 1 &&
        entries.reduce((size, entry) => size + entry.size, 0) <= maxBytes * 4)
      const { graph } = materializeFigArchive(bytes.buffer)
      requireSafe(graph.getPages().some(page => graph.getChildren(page.id).length))
      checkFolder()
      requireSafe(sameFile(before, fstatSync(fd, { bigint: true })) &&
        sameFile(before, lstatSync(name, { bigint: true })))
      const path = join(root, name)
      requireSafe(realpathSync.native(name).normalize('NFC') === path.normalize('NFC'))
      return path + '\n[' + name + '](' + markdownPath(path) + ')'
    } finally {
      closeSync(fd)
    }
  }
}
