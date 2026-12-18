import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDomainReview } from '../src/domain/parseDomainReview.js';
import { buildDomainReviewPrompt } from '../src/ai/buildDomainReviewPrompt.js';
import { emptyPlan } from '../src/m7/planSchema.js';

test('design: verdict 정규화(허용 밖 → revise 안전측)', () => {
  const { result, ok } = parseDomainReview('design', '{"verdict":"pass","issues":[],"suggestions":["s"]}');
  assert.equal(ok, true);
  assert.equal(result.verdict, 'pass');
  const bad = parseDomainReview('design', '{"verdict":"excellent"}');
  assert.equal(bad.result.verdict, 'revise');
});

test('equipment: items fit 보정·missing 배열 보장', () => {
  const { result } = parseDomainReview('equipment',
    '{"items":[{"name":"TEM","fit":"적합","reason":"","replacement":""},{"name":"X","fit":"몰라","reason":"","replacement":""}],"missing":[{"name":"ultramicrotome","reason":"전처리 필수"}]}');
  assert.equal(result.items[0].fit, '적합');
  assert.equal(result.items[1].fit, '보류'); // 허용 밖 → 보류
  assert.equal(result.missing[0].name, 'ultramicrotome');
});

test('plan: sectionFlags·blocking·weaknesses 정규화', () => {
  const { result, ok } = parseDomainReview('plan',
    '{"sectionFlags":{"strategy":{"needsRevision":true,"reason":"대조군 부재"}},"weaknesses":["통계 검정 미기술"],"blocking":true,"comment":"c"}');
  assert.equal(ok, true);
  assert.equal(result.sectionFlags.strategy.needsRevision, true);
  assert.equal(result.blocking, true);
  assert.deepEqual(result.weaknesses, ['통계 검정 미기술']);
});

test('깨진 응답 → ok=false + 안전 기본값(graceful)', () => {
  const d = parseDomainReview('design', '죄송');
  assert.equal(d.ok, false);
  assert.equal(d.result.verdict, 'pass'); // 심사 실패 시 파이프라인 미차단(스펙 §8)
  const p = parseDomainReview('plan', '죄송');
  assert.equal(p.result.blocking, false);
});

test('parseDomainReview(plan): evidenceGaps를 정규화하고 출처를 도메인 심사로 찍는다', () => {
  const text = JSON.stringify({
    sectionFlags: {}, weaknesses: ['방법 서술이 모호하다'], blocking: false, comment: '',
    evidenceGaps: [{ text: '장비 접근이 확인되지 않음', sectionKey: 'capability', criterionKey: 'capability', action: '기관 장비 예약 확인' }],
  });
  const { result, ok } = parseDomainReview('plan', text);
  assert.equal(ok, true);
  assert.equal(result.evidenceGaps.length, 1);
  assert.equal(result.evidenceGaps[0].source, '도메인 심사');
  assert.deepEqual(result.weaknesses, ['방법 서술이 모호하다'], '기존 필드가 유지돼야 한다');
});

test('parseDomainReview(plan): evidenceGaps가 없거나 잡값이면 빈 배열', () => {
  const none = parseDomainReview('plan', JSON.stringify({ sectionFlags: {}, weaknesses: [], blocking: false, comment: '' }));
  assert.deepEqual(none.result.evidenceGaps, []);
  const junk = parseDomainReview('plan', JSON.stringify({ evidenceGaps: 'x' }));
  assert.deepEqual(junk.result.evidenceGaps, []);
});

test('parseDomainReview(plan): 파싱 실패 시에도 evidenceGaps가 배열이다', () => {
  const { result, ok } = parseDomainReview('plan', '깨진 응답');
  assert.equal(ok, false);
  assert.deepEqual(result.evidenceGaps, []);
});

test('buildDomainReviewPrompt(plan): 분류를 지시하고 출력 필드를 요구한다', () => {
  const prompt = buildDomainReviewPrompt('plan', { plan: emptyPlan() });
  assert.ok(prompt.includes('evidenceGaps'));
  assert.ok(prompt.includes('근거 공백'));
});
