import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIdeaPrompt } from '../src/ai/buildIdeaPrompt.js';

const profile = { summary: '유기 반도체 박막 연구자', expertise: ['유기 반도체', 'PL 분광'], aspiration: '소재 AI' };

test('프로필 내용을 프롬프트에 포함', () => {
  const p = buildIdeaPrompt(profile);
  assert.ok(p.includes('유기 반도체'));
  assert.ok(p.includes('소재 AI'));
});

test('핵심 원칙(프로필 근거·profileFit·feasibility·JSON) 명시', () => {
  const p = buildIdeaPrompt(profile);
  assert.ok(p.includes('profileFit'));
  assert.ok(p.includes('feasibility'));
  assert.ok(p.includes('JSON'));
  assert.ok(p.includes('근거'));
});

test('narrow 모드는 directive를 반영', () => {
  const p = buildIdeaPrompt(profile, { mode: 'narrow', directive: '결함 분석' });
  assert.ok(p.includes('결함 분석'));
});

test('angle 모드는 다른 관점 지시 포함', () => {
  const p = buildIdeaPrompt(profile, { mode: 'angle' });
  assert.ok(p.includes('다른 관점') || p.includes('교차'));
});

test('프로필이 없어도 문자열 반환', () => {
  assert.equal(typeof buildIdeaPrompt(null), 'string');
});

test('buildIdeaPrompt: literatureBlock 주입 시 문헌·novelty 지시 포함', () => {
  const p = buildIdeaPrompt({ summary: 'S' }, { literatureBlock: '[관련 최신 문헌]\n1. X (2024)' });
  assert.ok(p.includes('[관련 최신 문헌]'));
  assert.ok(p.includes('novelty'));
});

test('buildIdeaPrompt: literatureBlock 없으면 문헌 블록 미포함(기존 호환)', () => {
  const p = buildIdeaPrompt({ summary: 'S' }, {});
  assert.ok(!p.includes('[관련 최신 문헌]'));
});

test('buildIdeaPrompt: few-shot 예시와 자기검증 체크리스트 포함', () => {
  const p = buildIdeaPrompt({ summary: 'S' }, {});
  assert.ok(p.includes('[좋은 예시]'));
  assert.ok(p.includes('[출력 전 자기검증]'));
});
