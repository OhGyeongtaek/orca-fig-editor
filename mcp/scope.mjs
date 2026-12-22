import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, parse } from 'node:path'

const unsafePath = /[\p{Cc}\p{Cf}*\\<>`]/u

export function folderId(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || path === parse(path).root ||
      unsafePath.test(path) || realpathSync.native(path).normalize('NFC') !== path.normalize('NFC')) {
    throw Error('Choose a real dedicated folder with an absolute path and no symlinks.')
  }
  const info = lstatSync(path, { bigint: true })
  if (!info.isDirectory()) throw Error('Expected a directory.')
  return info.dev + ':' + info.ino
}

export function validName(name) {
  return typeof name === 'string' && !unsafePath.test(name) && !/[\/\[\]]/.test(name) &&
    !name.startsWith('.') && name.trim() === name && name.length > 4 && /\.fig$/i.test(name)
}
