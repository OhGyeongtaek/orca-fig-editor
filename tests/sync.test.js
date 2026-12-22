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
