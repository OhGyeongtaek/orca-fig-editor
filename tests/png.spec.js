import test from 'node:test'
import assert from 'node:assert/strict'
import { makePngHandler } from '../worker/png.mjs'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const panel = { id: 'one', surface: 'editor', contributionId: 'openpencil' }
const context = { panel }

test('only PNG bytes from this editor can reach the pasteboard', async () => {
  const writes = []
  const handle = makePngHandler(bytes => { writes.push(bytes); return 'copied' })
  assert.equal(await handle(png, context), 'copied')
  for (const input of [undefined, '', {}, 'data:image/png;base64,' + png, png.slice(4), png.slice(0, -8)]) {
    assert.notEqual(await handle(input, context), 'copied')
  }
  for (const invalid of [{ panel: { ...panel, surface: 'panel' } }, { panel: { ...panel, contributionId: 'other' } },
    { panel, signal: AbortSignal.abort() }]) {
    assert.notEqual(await handle(png, invalid), 'copied')
  }
  assert.deepEqual(writes, [Buffer.from(png, 'base64')])
})

test('incomplete PNG chunks cannot cross tabs, arrive out of order or replay', async () => {
  const writes = []
  const handle = makePngHandler(bytes => { writes.push(bytes); return 'copied' })
  const id = crypto.randomUUID()
  const start = { id, chunk: png.slice(0, 40), offset: 0, total: png.length }
  const end = { ...start, chunk: png.slice(40), offset: 40 }
  assert.equal(await handle(start, context), 'more')
  assert.notEqual(await handle(end, { panel: { ...panel, id: 'two' } }), 'copied')
  assert.notEqual(await handle({ ...end, id: crypto.randomUUID() }, context), 'copied')
  assert.equal(writes.length, 0)
  assert.equal(await handle(end, context), 'copied')
  assert.notEqual(await handle(end, context), 'copied')
  assert.notEqual(await handle({ ...start, total: 100_000_000 }, context), 'more')
  assert.deepEqual(writes, [Buffer.from(png, 'base64')])
})
