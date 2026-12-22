import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textChanges, textInk } from '../src/text.js'

test('수정한 구간만 교체하고 양쪽 서식과 문단 정렬을 유지한다', () => {
  const node = {
    text: '봄날 내일',
    styleRuns: [
      { start: 0, length: 2, style: { fontWeight: 700 } },
      { start: 3, length: 2, style: { fontSize: 32 } }
    ],
    textParagraphs: []
  }
  const next = textChanges(node, '봄날의 내일')
  assert.equal(next.text, '봄날의 내일')
  assert.equal(next.styleRuns[0].style.fontWeight, 700)
  assert.equal(next.styleRuns.at(-1).start, 4)
  assert.equal(next.styleRuns.at(-1).style.fontSize, 32)
  assert.equal(node.styleRuns[1].start, 3)
  assert.deepEqual(next.textParagraphs, [])
  assert.deepEqual(Object.keys(next).sort(), ['styleRuns', 'text', 'textParagraphs'])
})

test('한 번의 편집에서 첫 문단과 끝 문단을 바꿔도 중간 목록과 서식이 남는다', () => {
  const middle = { listType: 'UNORDERED', indentation: 1 }
  const plain = { listType: 'NONE', indentation: 0 }
  const node = {
    text: 'A\nBold\nC',
    styleRuns: [{ start: 2, length: 4, style: { fontWeight: 700 } }],
    textParagraphs: [plain, middle, plain]
  }
  const first = textChanges(node, 'X\nBold\nC', 1)
  const last = textChanges(first, 'X\nBold\nY', 8)
  assert.deepEqual(last.styleRuns, node.styleRuns)
  assert.deepEqual(last.textParagraphs[1], middle)
})

test('같은 글자가 연속된 구간에서도 커서 기준으로 서식을 유지한다', () => {
  const node = { text: 'AAA', textParagraphs: [], styleRuns: [{ start: 2, length: 1, style: { fontSize: 30 } }] }
  const next = textChanges(node, 'AAAA', 1)
  assert.equal(next.styleRuns[0].start, 3)
})

test('같은 문자가 있는 전체 또는 부분 선택 교체는 선택 시작점의 서식을 사용한다', () => {
  const node = {
    text: 'AB', textParagraphs: [],
    styleRuns: [{ start: 0, length: 1, style: { fontWeight: 700 } },
      { start: 1, length: 1, style: { fontSize: 28 } }]
  }
  assert.equal(textChanges(node, 'B', 1, [0, 2]).styleRuns[0].style.fontWeight, 700)
  assert.equal(textChanges({ ...node, text: 'ABC' }, 'BC', 1, [0, 2]).styleRuns[0].style.fontWeight, 700)
})

test('반투명 프레임과 페이지를 합성해 더 대비가 큰 글자색을 선택한다', () => {
  const black = opacity => ({ fills: [{ type: 'SOLID', visible: true, opacity, color: { r: 0, g: 0, b: 0, a: 1 } }] })
  assert.equal(textInk(black(0.5)), 0)
  assert.equal(textInk(black(0)), 0)
  assert.equal(textInk(black(0), black(1)), 1)
  assert.equal(textInk(black(1)), 1)
})
