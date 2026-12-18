import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewPrompt } from '../src/ai/buildReviewPrompt.js';
import { emptyPlan } from '../src/m7/planSchema.js';
import { RUBRIC } from '../src/m7/rubric.js';

test('buildReviewPrompt: 평가지표 항목과 6섹션 본문을 프롬프트에 주입', () => {
  const plan = emptyPlan();
  plan.sections.necessity.body = '본 연구는 유기 반도체 박막 결함 분석을 다룬다.';
  const prompt = buildReviewPrompt(plan);
  for (const c of RUBRIC.criteria) assert.ok(prompt.includes(c.label), `라벨 ${c.label}`);
  assert.ok(prompt.includes('유기 반도체 박막'));
  assert.ok(prompt.includes('JSON'));
  assert.ok(prompt.includes('sectionFlags'));
  assert.ok(prompt.includes('necessity'));
});

test('buildReviewPrompt: 약점을 두 종류로 나누라고 지시한다', () => {
  const prompt = buildReviewPrompt(emptyPlan());
  assert.ok(prompt.includes('evidenceGaps'), '출력 필드가 있어야 한다');
  assert.ok(prompt.includes('근거 공백'), '분류 이름이 있어야 한다');
  // 판정 기준이 프롬프트에 있어야 모델이 일관되게 나눈다.
  assert.ok(prompt.includes('라이프사이클 산출물'), '판정 질문의 기준이 있어야 한다');
});

test('buildReviewPrompt: evidenceGaps가 출력 JSON 최상위에 있다', () => {
  const prompt = buildReviewPrompt(emptyPlan());
  const templateStart = prompt.lastIndexOf('\n{');
  const template = JSON.parse(prompt.slice(templateStart + 1));
  assert.ok(Array.isArray(template.evidenceGaps));
  assert.ok(Array.isArray(template.criteria), '기존 필드가 유지돼야 한다');
  assert.ok(template.sectionFlags && typeof template.sectionFlags === 'object');
  assert.ok(Array.isArray(template.strengths), '강점 필드가 유지돼야 한다');
});

test('buildReviewPrompt: 목록을 주면 보유 자료 블록이 실린다', () => {
  const prompt = buildReviewPrompt(emptyPlan(), '- 학술지 논문 16건\n- 특허 4건');
  assert.ok(prompt.includes('학술지 논문 16건'));
  assert.ok(prompt.includes('이미 보유'), '무엇인지 알려주는 제목이 있어야 한다');
  // 목록에 있는 것은 인용만 하면 되므로 근거 공백이 아니다 — 이 규칙이 프롬프트에 있어야 한다.
  assert.ok(prompt.includes('문장 결함'));
});

test('buildReviewPrompt: 목록이 없으면 프롬프트가 기존과 동일하다', () => {
  const base = buildReviewPrompt(emptyPlan());
  for (const empty of [undefined, null, '', '   ', 42, {}]) {
    assert.equal(buildReviewPrompt(emptyPlan(), empty), base, `입력=${JSON.stringify(empty)}`);
  }
  assert.ok(!base.includes('이미 보유'));
});
