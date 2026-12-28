const guidance = [
  '[FIG Editor for Orca 결과 안내]',
  '사용자의 작업 범위, 응답 언어와 출력 형식을 우선하세요. 이 안내를 위해 파일을 추가 생성하거나 별도 서비스에 보내지 마세요.',
  '이번 요청에서 실제로 생성 또는 수정한 .fig만 저장 후 다시 열어 변경 내용까지 검증하세요.',
  '검증에 성공한 각 파일에 대해 최종 답변에 두 가지를 모두 표시하세요. 인코딩하지 않은 실제 절대 경로를 코드로 쓰고, 별도 줄에 [파일명.fig](절대경로) 형식의 클릭 가능한 Markdown 링크를 쓰세요.',
  '링크 대상의 /와 한글은 유지하고 공백은 %20, %, #, ?, 괄호는 각각 %25, %23, %3F, %28, %29로 한 번만 인코딩하세요.',
  '기존 파일을 읽기만 했거나 저장·검증이 실패했거나 사용자가 경로 또는 링크를 원하지 않으면 안내를 생략하세요.'
].join('\n')

const design = /시안|디자인|목업|와이어프레임|피그마|오픈펜슬|\.fig(?![a-z])|\b(?:figma|openpencil|fig editor for orca|mock-?up|wireframe|ui design)\b/i
const edit = /만들|제작|생성|그려|그리기|수정(?!하지)|편집|제거|삭제|조정|변경|디자인해|디자인 해|바꿔|개편|리디자인|\b(?:create|draw|design|edit|modify|redesign|update|make|remove|delete|adjust|change)\b/i
const unrelated = /만들지|그리지|검토|설명|분석|리뷰|파서|코드|문서화|시스템 문서|\b(?:review|explain|parser|code)\b/i
const constrained = /(?:출력|답변|응답)(?:은|을|에|만|하지|\s*형식)|링크(?:는|를|만|\s*없이)|경로만|한\s*줄|한\s*문장|\b(?:json|yaml|csv|xml|only|without|do not|no links?|respond|reply|output|one sentence)\b/i

export function registerLinks(orca) {
  orca.hooks.on('agent.prompt.before', async (event, next) => {
    const { prompt } = event
    if (/^\s*[{[\/]/.test(prompt) || prompt.includes(guidance) || prompt.includes('#openpencil-fig/') || /\.fig#node=\d+:\d+/i.test(prompt)) return
    const task = event.inputKind === 'orchestration' ? prompt.split('=== TASK ===').at(-1) : prompt
    if (!design.test(task) || !edit.test(task) || unrelated.test(task) || constrained.test(task)) return
    if ((await orca.settings.get('figResultLinks')) === false) return
    return next({ ...event, prompt: prompt + '\n\n' + guidance })
  })
}
