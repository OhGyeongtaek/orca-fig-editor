import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../worker/mac-link.js', import.meta.url), 'utf8')
function readPath(window, marker) {
  const api = { import() {}, bindFunction() {}, unwrap: x => x, deepUnwrap: x => x }
  const sandbox = { ObjC: api, window, marker }
  return runInNewContext(script + '\nget = (el, key) => el?.[key]; activePath(window, marker)', sandbox)
}

const node = (AXRole, ...children) => {
  const n = { AXRole, AXChildren: children }
  for (const child of children) child.AXParent = n
  return n
}
function tab(path, marker, active = true) {
  const button = Object.assign(node('AXButton'), {
    AXTitle: '/wrong/ path.fig', AXHelp: path, AXDOMClassList: ['editor-header-path']
  })
  const choice = Object.assign(node('AXRadioButton'), { AXDescription: 'FIG Editor for Orca', AXValue: Number(active) })
  const action = Object.assign(node('AXPopUpButton'), { AXDOMIdentifier: marker })
  const app = Object.assign(node('AXGroup', node('AXGroup', action)), { AXDOMIdentifier: 'app' })
  const frame = Object.assign(node('AXGroup', node('AXGroup', node('AXWebArea', app))), { AXDescription: 'FIG Editor for Orca' })
  return node('AXGroup', node('AXGroup', button), node('AXRadioGroup', choice), frame)
}

test('표식과 선택된 편집기가 같은 탭에 있을 때만 정확한 경로를 읽는다', () => {
  const a = '/designs/여행 버튼.fig'
  const b = '/designs/Travel Card.fig'
  const host = (...tabs) => node('AXWindow', node('AXWebArea', ...tabs))
  assert.equal(readPath(host(tab(a, 'one'), tab(b, 'two')), 'two'), b)
  assert.equal(readPath(host(tab(a, 'one'), tab(b, 'two')), 'one'), a)
  assert.equal(readPath(host(tab(a, 'one'), tab(b, 'one')), 'one'), null)
  assert.equal(readPath(host(tab(a, 'one', false), tab(b, 'two')), 'one'), null)
  assert.equal(readPath(host(tab(a, 'one')), 'expired'), null)
  const mismatch = tab(a, 'one')
  mismatch.AXChildren[1].AXChildren[0].AXDescription = 'Other editor'
  assert.equal(readPath(host(mismatch), 'one'), null)
  const unrelated = node('AXGroup')
  Object.defineProperty(unrelated, 'AXDescription', { get() { throw Error('unrelated content') } })
  assert.equal(readPath(host(unrelated, tab(a, 'one')), 'one'), a)
})

test('경로 변경, 클립보드 충돌, 저장본 불일치를 차단하고 쓰기 값이 다르면 성공을 알리지 않는다', () => {
  const file = '/designs/Travel Card.fig'
  function simulate({ pending = 0, next = file, conflict = false, reply = '1', receipt = true, write = true, changed = false, final = '1' } = {}) {
    let reads = 0
    let result = ''
    let restored = false
    let replies = [reply, final]
    const pb = {
      changeCount: 1,
      get clearContents() { return ++this.changeCount },
      setStringForType(s) { result = String(s); return write },
      stringForType() { if (changed) this.changeCount++; return receipt ? result : 'different' },
      writeObjects() { restored = true; return true }
    }
    const $ = Object.assign(s => ({ dataUsingEncoding: () => s, toString: () => s }), {
      NSThread: { sleepForTimeInterval() {} },
      AXIsProcessTrusted: () => true,
      NSRunningApplication: { runningApplicationWithProcessIdentifier: () => ({ bundleIdentifier: 'com.stablyai.orca' }) },
      AXUIElementCreateApplication: () => ({}),
      NSPasteboard: { generalPasteboard: pb },
      NSFileHandle: { fileHandleWithStandardOutput: { writeData() { if (conflict) pb.changeCount++ } }, fileHandleWithStandardInput: {} },
      NSString: { alloc: { initWithDataEncoding: () => replies.shift() } }
    })
    const ObjC = { import() {}, bindFunction() {}, unwrap: x => x }
    const status = runInNewContext(script + "\nget = () => ({}); activePath = read; snapshot = () => ({count:1}); run([1, 'nonce', '358:5'])",
      { $, ObjC, read: () => pending-- > 0 ? null : ++reads === 1 ? file : next })
    return { status, result, restored }
  }
  assert.deepEqual(simulate(), { status: 'copied', restored: false, result: file + '#node=358:5' })
  assert.deepEqual(simulate({ pending: 2 }), simulate())
  assert.deepEqual(simulate({ pending: 20 }), { status: undefined, restored: false, result: '' })
  for (const options of [{ pending: 1, conflict: true }, { next: '/designs/Twin Card.fig' }, { conflict: true }, { reply: '0' }]) {
    assert.deepEqual(simulate(options), { status: 'conflict', restored: false, result: '' })
  }
  for (const failure of [{ receipt: false }, { write: false }, { final: '0' }]) {
    const outcome = simulate(failure)
    assert.notEqual(outcome.status, 'copied')
    assert.ok(outcome.restored)
  }
  const external = simulate({ changed: true })
  assert.notEqual(external.status, 'copied')
  assert.equal(external.restored, false)
})

test('PNG는 이미지 데이터만 쓰고 일치 확인에 실패하면 소유 중인 클립보드만 복원한다', () => {
  function simulate({ ok = true, same = true, external = false, unreadable = false, approved = true, changed = false } = {}) {
    const writes = []
    let restored = false
    const png = { length: 20, isEqualToData(data) { return same && data === png } }
    const pb = {
      changeCount: 5,
      get clearContents() { return ++this.changeCount },
      setDataForType(data, type) { writes.push([data.length === png.length, type]); return ok },
      dataForType() { if (external) this.changeCount++; return png },
      writeObjects() { restored = true; return true }
    }
    const $ = {
      NSPasteboard: { generalPasteboard: pb }, NSPasteboardTypePNG: 'public.png',
      NSFileHandle: { fileHandleWithStandardInput: { readDataOfLength: () => png } },
      NSMutableData: { data: { length: 0, appendData(data) { this.length += data.length }, isEqualToData: png.isEqualToData } }
    }
    const ObjC = { import() {}, bindFunction() {}, unwrap: x => x }
    const status = runInNewContext(script + "\nsnapshot = () => prior; confirm = approve; run(['png', '20'])", {
      $, ObjC, prior: unreadable ? null : { count: 1 }, approve: () => { if (changed) pb.changeCount++; return approved }
    })
    return { status, restored, writes }
  }
  assert.deepEqual(simulate(), { status: 'copied', restored: false, writes: [[true, 'public.png']] })
  for (const options of [{ same: false }, { ok: false }]) {
    const result = simulate(options)
    assert.notEqual(result.status, 'copied')
    assert.ok(result.restored)
  }
  for (const options of [{ unreadable: true }, { approved: false }, { changed: true }]) {
    assert.deepEqual(simulate(options).writes, [])
  }
  const conflict = simulate({ external: true })
  assert.notEqual(conflict.status, 'copied')
  assert.equal(conflict.restored, false)
})
