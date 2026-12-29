import { test, assert, mockEditorHost, afterEach } from 'orca/testing'
import { openSession } from '../src/sync.js'

let host
afterEach(() => host?.dispose())
const bytes = (...values) => Uint8Array.from(values).buffer

test('내보내기 중 저장해도 최신 바이너리를 반영한다', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  assert.deepEqual(new Uint8Array(doc.value), new Uint8Array([1]))
  const first = doc.change(async () => bytes(2))
  const second = doc.change(async () => bytes(0, 255, 5))
  await host.flush()
  assert.deepEqual([...host.bytes], [0, 255, 5])
  await Promise.all([first, second])
})

test('Read-only 문서는 변경할 수 없다', async () => {
  host = mockEditorHost({ bytes: bytes(1) }, { readOnly: true })
  const doc = await openSession()
  await assert.rejects(
    doc.change(async () => bytes(2)),
    /Read-only/
  )
  assert.deepEqual([...host.bytes], [1])
})

test('외부 교체 전에 시작한 내보내기가 새 문서를 덮지 않는다', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  const job = doc.change(async () => bytes(2))
  host.replace(bytes(3))
  await job
  await host.flush()
  assert.deepEqual([...host.bytes], [3])
})

test('동시 쓰기 충돌 시 외부 파일을 우선하고 이전 초안을 버린다', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  host.conflictNext(bytes(9))
  await assert.rejects(doc.change(async () => bytes(2)))
  assert.deepEqual([...new Uint8Array(doc.value)], [9])
})

test('직렬화 실패는 저장 거부로 이어지고 다음 수정으로 복구된다', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  await assert.rejects(
    doc.change(async () => {
      throw Error('encode')
    })
  )
  await assert.rejects(host.flush())
  await doc.change(async () => bytes(5))
  await host.flush()
  assert.deepEqual([...host.bytes], [5])
})

test('Orca 저장 직전에 입력 중인 필드가 확정되면 그 변경까지 기다린다', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession(() => doc.change(async () => bytes(7)))
  await host.flush()
  assert.deepEqual([...host.bytes], [7])
})

test('A locked .pen document rejects edits, saves and overwrites and keeps the original bytes', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  doc.lock(true)
  assert.equal(doc.readOnly, true)
  await assert.rejects(
    doc.change(async () => bytes(2)),
    /Read-only/
  )
  await host.flush()
  assert.deepEqual([...host.bytes], [1])
})

test('A save scheduled before locking never writes after the lock', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  const job = doc.change(async () => bytes(2))
  doc.lock(true)
  await job
  await host.flush()
  assert.deepEqual([...host.bytes], [1])
})

test('Unlocking restores FIG saves', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  doc.lock(true)
  doc.lock(false)
  await doc.change(async () => bytes(4))
  await host.flush()
  assert.deepEqual([...host.bytes], [4])
})

const gate = () => {
  let open
  const wait = new Promise((resolve) => (open = resolve))
  return { wait, open }
}

test('An export already running when the lock arrives is discarded and its flush rejects nothing', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  const hold = gate()
  let started
  const running = new Promise((resolve) => (started = resolve))
  const job = doc.change(async () => {
    started()
    await hold.wait
    return bytes(2)
  })
  await running
  doc.lock(true)
  hold.open()
  await job
  await host.flush()
  assert.deepEqual([...host.bytes], [1])
})

test('A queued export behind a running one never writes after the lock, and a later FIG save still works', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  const hold = gate()
  let started
  const running = new Promise((resolve) => (started = resolve))
  const first = doc.change(async () => {
    started()
    await hold.wait
    return bytes(2)
  })
  await running
  const second = doc.change(async () => bytes(3))
  doc.lock(true)
  hold.open()
  await Promise.allSettled([first, second])
  await host.flush()
  assert.deepEqual([...host.bytes], [1])
  doc.lock(false)
  await doc.change(async () => bytes(6))
  await host.flush()
  assert.deepEqual([...host.bytes], [6])
})

test('The editor.flush callback waits for nothing once locked and writes nothing', async () => {
  host = mockEditorHost({ bytes: bytes(1) })
  const doc = await openSession()
  doc.change(async () => bytes(2))
  doc.lock(true)
  await host.flush()
  assert.deepEqual([...host.bytes], [1])
})

test('Orca text content opens as PEN and stays locked even if the host allows writes', async () => {
  const source = '{"version":"2.26","children":[],"example":"한글"}'
  host = mockEditorHost({ text: source }, { fileType: 'pen' })
  const doc = await openSession()
  assert.equal(doc.isPen, true)
  assert.equal(new TextDecoder().decode(doc.value), source)
  doc.lock(false)
  assert.equal(doc.readOnly, true)
  await assert.rejects(doc.change(async () => bytes(7)), /Read-only/)
  await host.flush()
  assert.deepEqual(host.edits, [])
  assert.equal(host.text, source)
})
