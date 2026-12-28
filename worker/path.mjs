import { createHash } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs'
import { isAbsolute } from 'node:path'

const limit = 32 * 1024 * 1024

export function sameSavedFile(input) {
  const { path, sha256 } = input ?? {}
  if (typeof path !== 'string' || !isAbsolute(path) || !/\.fig$/i.test(path) ||
      /[\p{Cc}\p{Cf}]/u.test(path) || !/^[a-f0-9]{64}$/.test(sha256)) return false
  let fd
  try {
    const direct = () => realpathSync.native(path).normalize('NFC') === path.normalize('NFC')
    if (!direct()) return false
    const file = lstatSync(path, { bigint: true })
    if (!file.isFile() || file.nlink !== 1n || file.size <= 0 || file.size > limit) return false
    const unchanged = stat => file.ino === stat.ino && file.dev === stat.dev &&
      file.ctimeNs === stat.ctimeNs && file.size === stat.size && stat.nlink === 1n
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    if (!unchanged(fstatSync(fd, { bigint: true }))) return false
    const bytes = Buffer.alloc(Number(file.size))
    let offset = 0
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null)
      if (!count) return false
      offset += count
    }
    return createHash('sha256').update(bytes).digest('hex') === sha256 &&
      unchanged(fstatSync(fd, { bigint: true })) && unchanged(lstatSync(path, { bigint: true })) && direct()
  } catch {
    return false
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
