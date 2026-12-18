import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPaperPromptParts } from '../src/ai/buildPaperPrompt.js';

const input = {
  profile: { summary: '유기 반도체 박막 연구자', expertise: ['PL 분광'] },
  idea: { title: '유기 반도체 박막 결함 분석', researchQuestion: '박막 결함 밀도를 줄일 수 있는가', significance: '정량 분석 향상' },
  design: { researchType: 'computational', method: { analysis: 'CNN 결함 분류' } },
  equipment: { equipment: [{ name: 'TEM' }, { name: 'GPU' }] },
};

test('9개 섹션 프롬프트 배열 반환', () => {
  const parts = buildPaperPromptParts(input);
  assert.equal(parts.length, 9);
  parts.forEach((p) => assert.equal(typeof p, 'string'));
});

test('상위 컨텍스트(아이디어 제목·장비명) 주입', () => {
  const parts = buildPaperPromptParts(input);
  const all = parts.join('\n');
  assert.ok(all.includes('유기 반도체 박막 결함 분석'));
  assert.ok(all.includes('TEM'));
});

test('학술 품질 원칙(문어체·경어체 금지·실재 인용·한국어) 명시', () => {
  const intro = buildPaperPromptParts(input)[0];
  assert.ok(intro.includes('문어체'));
  assert.ok(intro.includes('경어체') && intro.includes('금지'));
  assert.ok(intro.includes('한국어'));
});

test('제안서 프레이밍(예상/기대) 명시', () => {
  const expected = buildPaperPromptParts(input)[4]; // 기대 결과
  assert.ok(expected.includes('예상') || expected.includes('기대'));
});

test('참고문헌·초록 섹션은 JSON 스키마 지시', () => {
  const parts = buildPaperPromptParts(input);
  assert.ok(parts[7].includes('references') && parts[7].includes('JSON'));
  assert.ok(parts[8].includes('keywords') && parts[8].includes('JSON'));
});

test('null 입력도 9개 문자열 배열 반환(크래시 없음)', () => {
  const parts = buildPaperPromptParts(null);
  assert.equal(parts.length, 9);
  parts.forEach((p) => assert.equal(typeof p, 'string'));
});
