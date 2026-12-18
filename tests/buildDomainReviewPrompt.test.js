import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDomainReviewPrompt } from '../src/ai/buildDomainReviewPrompt.js';

test('design 모드: 설계 JSON과 verdict 스키마 포함', () => {
  const p = buildDomainReviewPrompt('design', { design: { method: { design: 'RCT' } } });
  assert.ok(p.includes('RCT'));
  assert.ok(p.includes('verdict'));
});

test('equipment 모드: 장비 목록·ZEUS 대조 노트·fit 스키마 포함', () => {
  const p = buildDomainReviewPrompt('equipment', {
    equipment: [{ name: 'TEM', requiredBy: '3단계' }], design: {}, zeusNotes: 'TEM: 전국 187대',
  });
  assert.ok(p.includes('TEM'));
  assert.ok(p.includes('187대'));
  assert.ok(p.includes('부적합'));
  assert.ok(p.includes('missing'));
});

test('plan 모드: 6섹션과 blocking 스키마 포함', () => {
  const p = buildDomainReviewPrompt('plan', { plan: { sections: { necessity: { heading: '필요성', body: '본문' } } } });
  assert.ok(p.includes('본문'));
  assert.ok(p.includes('blocking'));
});

test('알 수 없는 모드는 예외', () => {
  assert.throws(() => buildDomainReviewPrompt('nope', {}));
});
