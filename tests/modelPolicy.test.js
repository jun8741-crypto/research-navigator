import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, MODEL_POLICY, policyFor } from '../src/ai/modelPolicy.js';

test('modelPolicy: 티어는 mini/main/review/profile 4종', () => {
  assert.deepEqual(TIERS, ['mini', 'main', 'review', 'profile']);
});

test('modelPolicy: profile은 profile tier(리듀스 전용), 문제 단계는 main', () => {
  assert.equal(MODEL_POLICY.profile.tier, 'profile');
  for (const id of ['idea', 'design', 'equipment', 'plan', 'revise']) {
    assert.equal(MODEL_POLICY[id].tier, 'main', `${id}는 main`);
  }
});

test('modelPolicy: 심사 계열은 review 티어 + 낮은 온도(일관성)', () => {
  for (const id of ['review', 'domainReview']) {
    assert.equal(MODEL_POLICY[id].tier, 'review');
    assert.equal(MODEL_POLICY[id].temperature, 0.1);
  }
});

test('modelPolicy: plan·revise는 maxTokens 8000(작문 깊이)', () => {
  assert.equal(MODEL_POLICY.plan.maxTokens, 8000);
  assert.equal(MODEL_POLICY.revise.maxTokens, 8000);
});

test('modelPolicy: equipment는 긴 장비 목록을 위해 maxTokens 8000', () => {
  assert.equal(MODEL_POLICY.equipment.maxTokens, 8000);
});

test('policyFor: 미등록 단계는 main/0.4/4000 폴백', () => {
  assert.deepEqual(policyFor('unknown-stage'), { tier: 'main', temperature: 0.4, maxTokens: 4000 });
});

test('policyFor: 등록 단계는 정책 그대로', () => {
  assert.deepEqual(policyFor('review'), MODEL_POLICY.review);
});

test('profileExtract(맵)는 mini·저온도 — 받아쓰기 추출', () => {
  const p = policyFor('profileExtract');
  assert.equal(p.tier, 'mini');
  assert.equal(p.temperature, 0.1);
});

test('profile(리듀스)은 전용 profile tier — 다른 단계에 부작용 없는 모델 전환 스위치', () => {
  const p = policyFor('profile');
  assert.equal(p.tier, 'profile');
  assert.equal(p.temperature, 0.3);
  assert.equal(p.maxTokens, 4000);
});

test('TIERS에 profile 포함', () => {
  assert.ok(TIERS.includes('profile'));
});

// 심사 출력 스키마가 strengths·evidenceGaps(항목당 4필드)·criteria 6개(comment+weaknesses)·
// sectionFlags 6개로 커졌다. 예산이 스키마를 못 따라가면 응답이 length로 잘려 심사 자체가 실패한다.
test('modelPolicy: 심사 계열은 커진 출력 스키마를 담을 예산을 갖는다', () => {
  assert.ok(MODEL_POLICY.review.maxTokens >= 8000, '심사(NRF)는 8000 이상');
  assert.ok(MODEL_POLICY.domainReview.maxTokens >= 4000, '도메인 심사는 4000 이상');
});
