import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlanPromptParts } from '../src/ai/buildPlanPrompt.js';

const input = {
  profile: { summary: '유기 반도체 박막 연구자', expertise: ['PL 분광'], achievements: { papers: ['유기 반도체 박막 결함 제어 (42)'] }, history: { career: ['한빛소재연구소 박사후'] } },
  idea: { title: '유기 반도체 박막 결함 분석', researchQuestion: '박막 결함 밀도 저감', significance: '정량분석 향상' },
  design: { researchType: 'computational', method: { analysis: 'CNN 결함 분류' } },
  equipment: { equipment: [{ name: 'TEM' }, { name: 'GPU' }] },
};

test('6문항 프롬프트 배열', () => {
  const parts = buildPlanPromptParts(input);
  assert.equal(parts.length, 6);
  parts.forEach((p) => assert.equal(typeof p, 'string'));
});

test('수행역량 문항(04)에 프로필 업적 주입', () => {
  const cap = buildPlanPromptParts(input)[3];
  assert.ok(cap.includes('유기 반도체 박막 결함 제어'));
  assert.ok(cap.includes('수행역량'));
});

test('NRF 취지·문어체·날조금지·한국어 명시', () => {
  const p0 = buildPlanPromptParts(input)[0];
  assert.ok(p0.includes('문어체'));
  assert.ok(p0.includes('경어체') && p0.includes('금지'));
  assert.ok(p0.includes('한국어'));
  assert.ok(p0.includes('가설'));
});

test('기대효과 문항(05)에 3측면 명시', () => {
  const imp = buildPlanPromptParts(input)[4];
  assert.ok(imp.includes('과학기술') && imp.includes('사회'));
});

test('null 입력도 6개 문자열', () => {
  const parts = buildPlanPromptParts(null);
  assert.equal(parts.length, 6);
  parts.forEach((p) => assert.equal(typeof p, 'string'));
});

test('buildPlanPromptParts: 각 문항에 문체 예시·자기검증 체크리스트 포함', () => {
  const parts = buildPlanPromptParts({ profile: { summary: 'S' } });
  for (const p of parts) {
    assert.ok(p.includes('[문체 예시]'));
    assert.ok(p.includes('[출력 전 자기검증]'));
  }
});

test('buildPlanPromptParts: literatureBlock은 필요성(0번) 문항에만 주입', () => {
  const parts = buildPlanPromptParts({ profile: { summary: 'S' } }, { literatureBlock: '[관련 최신 문헌]\n1. X (2024)' });
  assert.ok(parts[0].includes('[관련 최신 문헌]'));
  for (let i = 1; i < parts.length; i++) {
    assert.ok(!parts[i].includes('[관련 최신 문헌]'), `${i}번 문항에는 미주입`);
  }
});

test('buildPlanPromptParts: opts 없으면 기존과 동일(호환)', () => {
  const parts = buildPlanPromptParts({ profile: { summary: 'S' } });
  assert.equal(parts.length, 6);
  assert.ok(!parts[0].includes('[관련 최신 문헌]'));
});

test('buildPlanPrompt: 장비 블록은 03 추진전략 문항에만 주입된다', () => {
  const parts = buildPlanPromptParts({}, { equipmentBlock: '[국가연구시설장비(ZEUS) 보유 현황]\n1. 투과전자현미경 — 전국 341대' });
  assert.ok(parts[2].includes('전국 341대'));
  assert.ok(!parts[0].includes('전국 341대'));
  assert.ok(!parts[1].includes('전국 341대'));
  assert.ok(!parts[3].includes('전국 341대'));
  assert.ok(!parts[4].includes('전국 341대'));
  assert.ok(!parts[5].includes('전국 341대'));
});

test('buildPlanPrompt: 장비 블록이 없으면 03 문항이 변하지 않는다', () => {
  const withBlock = buildPlanPromptParts({}, { equipmentBlock: '' });
  const without = buildPlanPromptParts({});
  assert.equal(withBlock[2], without[2]);
});

test('buildPlanPrompt: 문헌 블록과 장비 블록이 서로 다른 문항에 들어간다', () => {
  const parts = buildPlanPromptParts({}, { literatureBlock: '[관련 최신 문헌]\nLIT_MARK', equipmentBlock: '[ZEUS]\nEQ_MARK' });
  assert.ok(parts[0].includes('LIT_MARK'));
  assert.ok(!parts[0].includes('EQ_MARK'));
  assert.ok(parts[2].includes('EQ_MARK'));
  assert.ok(!parts[2].includes('LIT_MARK'));
});
