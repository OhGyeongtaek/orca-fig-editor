import { test, assert, mockHost, mountWorker } from 'orca/testing'
import * as main from '../worker/main.mjs'

const event = (prompt, inputKind = 'launch', agent = 'codex') => ({
  prompt, inputKind, agent, terminalId: 'demo'
})

async function fire(input, enabled) {
  const opts = enabled === undefined ? {} : {
    host: mockHost({ capabilities: ['settings:own'], settings: { figResultLinks: enabled } })
  }
  const worker = await mountWorker(main, opts)
  try {
    const result = await worker.hooks.fire('agent.prompt.before', input)
    assert.equal(result.kind, 'continue')
    return result.event
  } finally {
    await worker.deactivate()
  }
}

test('터미널 디자인 의뢰에 원문을 보존하고 실제 변경·저장 검증과 링크 조건만 추가한다', async () => {
  for (const request of [
    event('한글 로그인 화면 시안을 만들어줘.'),
    event('기존 멤버십 카드.fig 디자인을 수정해 주세요.', 'orchestration', 'claude'),
    event('Create a Figma mockup of a checkout screen.', 'driving', 'opencode'),
    event('초대장 시안을 만들어줘. 설정 파일을 수정하지 마세요.'),
    event('원본을 수정하지 말고 카드.fig 사본의 크기를 조정해줘.'),
    event('API 응답 화면 시안을 만들어줘.'),
    event('카드.fig 레이아웃 버그를 수정해줘.'),
    event('카드.fig에서 로고를 제거해줘.'),
    event('결제 시안의 간격을 조정해줘.'),
    event('Create a dashboard in FIG Editor for Orca.'),
    event('OpenPencil로 대시보드를 그려줘.', 'launch', null)
  ]) {
    const result = await fire(request)
    assert.ok(result.prompt.startsWith(request.prompt + '\n\n'), request.agent || 'unknown')
    assert.deepEqual({ ...result, prompt: request.prompt }, request)
    for (const word of ['.fig', '생성', '수정', '저장', '검증', '절대 경로', '별도 줄', '인코딩하지 않은', '%20', '실패', '출력']) {
      assert.ok(result.prompt.includes(word), word)
    }
    assert.deepEqual(await fire(result), result)
  }
})

test('요소 링크와 비디자인 요청 및 출력 형식 제약을 변경하지 않는다', async () => {
  const json = '{"document":{"name":"시안 만들어줘"},"page":{},"nodes":[]}'
  for (const prompt of [
    '로그인 화면의 submit 이벤트 버그를 수정해줘',
    '로그인 시안을 수정해줘. 답변을 한 줄로 써줘',
    '시안 만들어줘. 최종 응답은 저장 여부만 알려줘',
    'Update the Figma mockup. Respond in one sentence.',
    'API 서버의 설계를 개선하고 테스트를 추가해줘',
    '디자인 시스템 문서에서 오탈자를 수정해줘',
    'OpenPencil FIG 파일 파서 코드를 만들어줘',
    '이 화면 시안을 검토하고 개선점을 설명해줘',
    '로그인 시안을 만들지 말고 기존 자료를 비교해줘',
    '시안을 만들어줘. 링크는 넣지 마.',
    '시안을 만들어줘. JSON으로만 응답해.',
    '시안을 수정하지 말고 확인해줘.',
    '이 디자인을 수정하고 답변은 한 줄로 제한해줘.',
    'Create a UI mockup. Output only JSON.',
    'Modify a Figma design without links.',
    'Create a UI mockup. Do not include any path.',
    '시안을 수정해 줘 #openpencil-fig/v1/334:1/334:2/334:4/' + '0'.repeat(64),
    '이 버튼의 배경색을 #2563EB로 변경해줘\n/Design/여행 버튼.fig#node=12:34',
    json, '/compact'
  ]) assert.deepEqual(await fire(event(prompt)), event(prompt), prompt)
})

test('사용자가 설정을 끄면 원문을 유지하고 켜면 안내한다', async () => {
  const input = event('OpenPencil에서 앱 홈 시안을 만들어줘')
  assert.deepEqual(await fire(input, false), input)
  assert.notEqual((await fire(input, true)).prompt, input.prompt)
})
