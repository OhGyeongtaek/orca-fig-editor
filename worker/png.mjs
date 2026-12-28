import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'

const helper = fileURLToPath(new URL('./mac-link.js', import.meta.url))
const maxEncoded = 24 * 1024 * 1024

function writePng(bytes, signal) {
  if (process.platform !== 'darwin') return 'unsupported'
  return new Promise(resolve => {
    const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', helper, 'png', String(bytes.length)],
      { stdio: ['pipe', 'pipe', 'ignore'] })
    let reply = ''
    let committed = false
    const cancel = () => { if (!committed) child.kill() }
    const timer = setTimeout(cancel, 5000)
    signal?.addEventListener('abort', cancel, { once: true })
    child.stdin.on('error', () => {})
    child.stdout.setEncoding('utf8').on('data', data => {
      reply += data
      if (!committed && reply === 'ready\n' && !child.killed && !signal?.aborted) {
        // Let the helper finish verification or rollback after it takes ownership.
        committed = true
        reply = ''
        child.stdin.end('1')
      }
    })
    child.on('error', () => resolve('failed'))
    child.on('close', code => {
      signal?.removeEventListener('abort', cancel)
      clearTimeout(timer)
      resolve(committed && code === 0 && reply.trim() === 'copied' ? 'copied' : 'failed')
    })
    child.stdin.write(bytes)
  })
}

function validPng(bytes) {
  if (bytes.length < 57 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      bytes.toString('hex', 8, 16) !== '0000000d49484452') return false
  for (const offset of [16, 20]) {
    const size = bytes.readUInt32BE(offset)
    if (!size || size > 2048) return false
  }
  let data = false
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const end = offset + 8 + bytes.readUInt32BE(offset)
    if (end + 4 > bytes.length || crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)) return false
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    if (type === 'IDAT') data = true
    if (type === 'IEND') return data && end === offset + 8 && end + 4 === bytes.length
    offset = end + 4
  }
  return false
}

export function makePngHandler(write = writePng) {
  // Bound incomplete transfers and keep each editor's pending image separate.
  const pending = new Map()
  return async (input, { panel, signal }) => {
    if (panel?.surface !== 'editor' || panel.contributionId !== 'openpencil' || !panel.id || signal?.aborted) return 'failed'
    let encoded = input
    if (typeof input !== 'string') {
      const { id, chunk, offset, total } = input ?? {}
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) ||
          typeof chunk !== 'string' || !chunk.length || !Number.isInteger(total) || total > maxEncoded) return 'failed'
      if (offset === 0) {
        if (pending.size >= 4 && !pending.has(panel.id)) return 'failed'
        clearTimeout(pending.get(panel.id)?.timer)
        const timer = setTimeout(() => pending.delete(panel.id), 15000)
        timer.unref()
        pending.set(panel.id, { id, total, value: '', timer })
      }
      const entry = pending.get(panel.id)
      if (!entry || entry.id !== id || entry.total !== total || offset !== entry.value.length ||
          offset + chunk.length > total) return 'failed'
      entry.value += chunk
      if (entry.value.length !== total) return 'more'
      encoded = entry.value
    }
    clearTimeout(pending.get(panel.id)?.timer)
    pending.delete(panel.id)
    if (encoded.length > maxEncoded) return 'failed'
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.toString('base64') !== encoded || !validPng(bytes)) return 'failed'
    return write(bytes, signal)
  }
}
