import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRevisePrompt } from '../src/ai/buildRevisePrompt.js';

test('buildRevisePrompt: 원본 섹션·심사평·컨텍스트를 개선 지시에 주입', () => {
  const prompt = buildRevisePrompt({
    sectionKey: 'necessity',
    heading: '연구과제의 필요성',
    body: '본 연구는 박막 결함 분석을 다룬다.',
    flag: { needsRevision: true, reason: '연구가설의 도출근거가 약함' },
    weaknesses: ['선행연구 인용 부족'],
    ctx: { profile: '{}', idea: '{}', design: '{}', equipment: '[]' },
  });
  assert.ok(prompt.includes('박막 결함 분석'));      // 원본 본문
  assert.ok(prompt.includes('도출근거가 약함'));    // 심사평 반영
  assert.ok(prompt.includes('선행연구 인용 부족')); // 약점 반영
  assert.ok(prompt.includes('산문'));               // 산문 출력 지시
});

test('buildRevisePrompt: maxChars를 주면 글자수 상한을 지시한다', () => {
  const prompt = buildRevisePrompt({
    sectionKey: 'necessity', heading: '필요성', body: '본문',
    flag: { reason: '근거 부족' }, weaknesses: ['약점'], ctx: {}, maxChars: 1286,
  });
  assert.ok(prompt.includes('1286자'), '구체 글자수가 들어가야 한다');
  // 번호를 문자열로 고정하면 원칙이 하나 늘 때 의미 없이 깨지거나 조용히 통과한다.
  assert.match(prompt, /\d\.\s*분량은 1286자 이내/, '번호가 붙은 원칙 항목이어야 한다');
});

test('buildRevisePrompt: 근거 공백을 대괄호 빈칸으로 남기라고 지시하지 않는다', () => {
  const prompt = buildRevisePrompt({
    sectionKey: 'necessity', heading: '필요성', body: '본문',
    flag: { reason: '원천성 미입증' }, weaknesses: ['선행연구 비교 없음'], ctx: {},
  });
  // 빈칸 탈출구를 주면 모델이 핵심 가설까지 [증가/감소] 같은 서식으로 바꿔 놓고,
  // 심사관은 그 빈칸을 세어 "미정"으로 감점한다. 회차마다 빈칸이 늘어 점수가 내려간다.
  assert.ok(!prompt.includes('[출처 확인 필요]'), '대괄호 빈칸을 쓰라고 안내하면 안 된다');
});

test('buildRevisePrompt: 근거가 없을 때 무엇을 하라는지 지시한다', () => {
  const prompt = buildRevisePrompt({
    sectionKey: 'necessity', heading: '필요성', body: '본문',
    flag: { reason: '원천성 미입증' }, weaknesses: ['선행연구 비교 없음'], ctx: {},
  });
  assert.ok(prompt.includes('지어내지'), '발명 금지는 그대로 유지돼야 한다');
  assert.ok(prompt.includes('대괄호'), '빈칸으로 남기지 말라고 명시해야 한다');
  assert.ok(prompt.includes('결론 범위'), '결론 범위를 제한하라는 대안 행동이 있어야 한다');
});

test('buildRevisePrompt: maxChars가 없거나 유효하지 않으면 분량 지시를 넣지 않는다', () => {
  const base = {
    sectionKey: 'necessity', heading: '필요성', body: '본문',
    flag: { reason: '근거 부족' }, weaknesses: ['약점'], ctx: {},
  };
  const without = buildRevisePrompt(base);
  assert.ok(!without.includes('자 이내'));
  for (const bad of [0, -1, NaN, undefined, null, '길게']) {
    assert.equal(buildRevisePrompt({ ...base, maxChars: bad }), without, `입력=${String(bad)}`);
  }
});
