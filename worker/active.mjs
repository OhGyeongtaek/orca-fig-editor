import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { sameSavedFile } from './path.mjs'

const helper = fileURLToPath(new URL('./mac-link.js', import.meta.url))

function activeEditor(marker, id, verify, signal) {
  if (process.platform !== 'darwin') return null
  return new Promise(resolve => {
    const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', helper, String(process.ppid), marker, id], {
      timeout: 3500, signal, stdio: ['pipe', 'pipe', 'ignore']
    })
    let path
    let response = ''
    let verified = false
    child.stdin.on('error', () => {})
    child.on('error', () => resolve(null))
    child.stdout.setEncoding('utf8').on('data', data => {
      response += data
      if (!response.includes('\n')) return
      try {
        if (!path) {
          path = JSON.parse(response.trim())
          response = ''
          // Never authorize the write before checking the bytes for this exact path.
          child.stdin.write(verify(path) && !signal?.aborted ? '1' : '0')
        } else if (response.trim() === 'check') {
          response = ''
          verified = verify(path) && !signal?.aborted
          child.stdin.end(verified ? '1' : '0')
        }
      } catch {
        child.kill()
      }
    })
    child.on('close', code => {
      if (!path) return resolve(null)
      const status = response.trim()
      if (code !== 0 || (status === 'copied' && !verified)) return resolve({ status: 'uncertain' })
      resolve({ path, status })
    })
  })
}

export async function activeFile(input, context, inspect = activeEditor) {
  const { marker, sha256, id = '' } = input ?? {}
  const { panel, signal } = context
  if (panel.surface !== 'editor' || panel.contributionId !== 'openpencil' || signal?.aborted ||
      typeof marker !== 'string' || !/^openpencil-[a-f0-9-]{36}$/.test(marker) ||
      typeof id !== 'string' || (id && !/^\d{1,10}:\d{1,10}$/.test(id)) ||
      typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) return null
  const verify = path => typeof path === 'string' && path.length <= 4096 &&
    !/[#\p{Zl}\p{Zp}]/u.test(path) && sameSavedFile({ path, sha256 })
  try {
    const result = await inspect(marker, id, verify, signal)
    if (!result || signal?.aborted) return null
    if (result.status === 'uncertain') return { status: 'uncertain' }
    if (result.status === 'copied' && id) return result
    if (result.status !== 'verified' || !verify(result.path)) return { status: 'conflict' }
    return result
  } catch {
    return null
  }
}
