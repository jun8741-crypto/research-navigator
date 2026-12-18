import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDesignPrompt } from '../src/ai/buildDesignPrompt.js';

const idea = { title: '박막 결함 분석', researchQuestion: '결함 분류가 정량 정확도를 높이나?' };
const profile = { summary: '유기 반도체 박막 연구자', expertise: ['PL 분광'] };

test('아이디어·프로필을 프롬프트에 포함', () => {
  const p = buildDesignPrompt(idea, profile);
  assert.ok(p.includes('박막 결함 분석'));
  assert.ok(p.includes('박막 연구자'));
});

test('핵심 원칙(근거·RQ 정합·researchType·JSON) 명시', () => {
  const p = buildDesignPrompt(idea, profile);
  assert.ok(p.includes('researchType'));
  assert.ok(p.includes('JSON'));
  assert.ok(p.includes('근거'));
});

test('연구유형 적응 지시 포함', () => {
  const p = buildDesignPrompt(idea, profile);
  assert.ok(p.includes('experimental') && p.includes('computational'));
});

test('refine 모드는 section·directive·기존 설계를 반영', () => {
  const existing = { researchType: 'experimental', method: { analysis: '기존 분석' } };
  const p = buildDesignPrompt(idea, profile, { mode: 'refine', section: 'analysis', directive: '통계 검정 추가', existingDesign: existing });
  assert.ok(p.includes('analysis'));
  assert.ok(p.includes('통계 검정 추가'));
});

test('아이디어 없어도 문자열 반환', () => {
  assert.equal(typeof buildDesignPrompt(null, null), 'string');
});

test('buildDesignPrompt: few-shot 예시와 자기검증 체크리스트 포함', () => {
  const p = buildDesignPrompt({ title: 'T' }, { summary: 'S' }, {});
  assert.ok(p.includes('[좋은 예시]'));
  assert.ok(p.includes('[출력 전 자기검증]'));
});
