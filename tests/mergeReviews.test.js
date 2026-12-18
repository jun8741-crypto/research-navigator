import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeReviews, labeledWeaknesses, sectionHasFixableWeakness } from '../src/m7/mergeReviews.js';
import { emptyReview } from '../src/m7/reviewSchema.js';

function nrfWith(flags) {
  const r = emptyReview();
  for (const [k, v] of Object.entries(flags)) r.sectionFlags[k] = v;
  return r;
}

test('mergeReviews: sectionFlags는 OR — 도메인만 지적해도 수정 대상', () => {
  const nrf = nrfWith({ strategy: { needsRevision: false, reason: '' } });
  const domain = {
    sectionFlags: { strategy: { needsRevision: true, reason: '대조군 부재' } },
    weaknesses: ['통계 검정 미기술'], blocking: false, comment: '',
  };
  const m = mergeReviews(nrf, domain);
  assert.equal(m.sectionFlags.strategy.needsRevision, true);
  assert.ok(m.sectionFlags.strategy.reason.includes('대조군 부재'));
});

test('mergeReviews: 양쪽 지적 시 reason 결합', () => {
  const nrf = nrfWith({ necessity: { needsRevision: true, reason: '차별성 약함' } });
  const domain = {
    sectionFlags: { necessity: { needsRevision: true, reason: '선행연구 오독' } },
    weaknesses: [], blocking: false, comment: '',
  };
  const m = mergeReviews(nrf, domain);
  assert.ok(m.sectionFlags.necessity.reason.includes('차별성 약함'));
  assert.ok(m.sectionFlags.necessity.reason.includes('선행연구 오독'));
});

test('mergeReviews: blocking·domainWeaknesses 전달, 점수는 NRF 그대로', () => {
  const nrf = emptyReview();
  nrf.total = 88;
  const m = mergeReviews(nrf, { sectionFlags: {}, weaknesses: ['w1'], blocking: true, comment: 'c' });
  assert.equal(m.blocking, true);
  assert.deepEqual(m.domainWeaknesses, ['w1']);
  assert.equal(m.total, 88); // 점수 축은 NRF 단독(스펙 §7.2 — YAGNI)
});

test('mergeReviews: 도메인 결과 없으면 NRF 단독 + blocking=false (graceful)', () => {
  const m = mergeReviews(emptyReview(), null);
  assert.equal(m.blocking, false);
  assert.deepEqual(m.domainWeaknesses, []);
});

test('labeledWeaknesses: 출처 라벨로 병합', () => {
  const nrf = emptyReview();
  nrf.criteria[0].weaknesses = ['독창성 근거 부족'];
  const domain = {
    sectionFlags: { necessity: { needsRevision: true, reason: '' } },
    weaknesses: ['방법 비표준'],
    blocking: false,
    comment: '',
  };
  const out = labeledWeaknesses(nrf, domain, 'necessity');
  assert.ok(out.some(w => w === '[형식 심사] 독창성 근거 부족'));
  assert.ok(out.some(w => w === '[도메인 심사] 방법 비표준'));
});

test('mergeReviews: domainReviewed 플래그 — 도메인 결과 있으면 true, null이면 false', () => {
  const withDomain = mergeReviews(emptyReview(), { sectionFlags: {}, weaknesses: [], blocking: false, comment: '' });
  assert.equal(withDomain.domainReviewed, true);
  const without = mergeReviews(emptyReview(), null);
  assert.equal(without.domainReviewed, false);
});

test('mergeReviews: 도메인 섹션 플래그를 병합 플래그와 별도로 보존한다', () => {
  const nrf = nrfWith({ necessity: { needsRevision: true, reason: '형식 지적' } });
  const domain = {
    sectionFlags: { strategy: { needsRevision: true, reason: '도메인 지적' } },
    weaknesses: ['도메인 약점'], blocking: false, comment: '',
  };
  const merged = mergeReviews(nrf, domain);
  assert.equal(merged.sectionFlags.necessity.needsRevision, true);
  assert.equal(merged.domainSectionFlags.necessity, undefined);
  assert.equal(merged.domainSectionFlags.strategy.needsRevision, true);
});

test('labeledWeaknesses: NRF 단독 플래그는 저장된 도메인 약점을 활성화하지 않는다', () => {
  const nrf = nrfWith({ necessity: { needsRevision: true, reason: '형식 지적' } });
  nrf.criteria[0].weaknesses = ['형식 약점'];
  const merged = mergeReviews(nrf, {
    sectionFlags: { strategy: { needsRevision: true, reason: '도메인 지적' } },
    weaknesses: ['도메인 약점'], blocking: false, comment: '',
  });
  const out = labeledWeaknesses(merged, {
    weaknesses: merged.domainWeaknesses,
    sectionFlags: merged.domainSectionFlags,
  }, 'necessity');
  assert.deepEqual(out, ['[형식 심사] 형식 약점']);
});

test('labeledWeaknesses: 담당 평가항목의 약점만 그 섹션에 간다', () => {
  const nrf = emptyReview();
  // 실제 평가항목 순서를 사용해 라우팅과 스키마의 결합도 함께 검증한다.
  nrf.criteria[0].weaknesses = ['창의성 약점'];
  nrf.criteria[2].weaknesses = ['방법 약점'];
  const strategy = labeledWeaknesses(nrf, null, 'strategy');
  assert.deepEqual(strategy, ['[형식 심사] 방법 약점']);
  const necessity = labeledWeaknesses(nrf, null, 'necessity');
  assert.deepEqual(necessity, ['[형식 심사] 창의성 약점']);
});

test('labeledWeaknesses: 도메인이 지적하지 않은 섹션에는 도메인 약점이 가지 않는다', () => {
  const nrf = emptyReview();
  nrf.criteria[2].weaknesses = ['방법 약점'];
  const domain = {
    sectionFlags: { necessity: { needsRevision: true, reason: '' } },
    weaknesses: ['도메인 약점'],
    blocking: false,
    comment: '',
  };
  const out = labeledWeaknesses(nrf, domain, 'strategy');
  assert.ok(out.every(w => !w.startsWith('[도메인 심사]')));
  assert.ok(out.includes('[형식 심사] 방법 약점'));
});

test('labeledWeaknesses: 라우팅 결과가 비어도 예외 없이 빈 배열', () => {
  const nrf = emptyReview();
  assert.deepEqual(labeledWeaknesses(nrf, null, 'strategy'), []);
  assert.deepEqual(labeledWeaknesses(null, null, 'strategy'), []);
  assert.deepEqual(labeledWeaknesses(nrf, null, '없는섹션'), []);
});

test('mergeReviews: 두 심사관의 근거 공백을 합치고 출처를 보존한다', () => {
  const nrf = emptyReview();
  nrf.evidenceGaps = [{ text: '문헌 비교 없음', sectionKey: 'necessity', criterionKey: 'creativity', action: '검색', source: '형식 심사' }];
  const domain = {
    sectionFlags: {}, weaknesses: [], blocking: false, comment: '',
    evidenceGaps: [{ text: '장비 접근 미확인', sectionKey: 'capability', criterionKey: 'capability', action: '예약', source: '도메인 심사' }],
  };
  const merged = mergeReviews(nrf, domain);
  assert.equal(merged.evidenceGaps.length, 2);
  assert.deepEqual(merged.evidenceGaps.map(g => g.source), ['형식 심사', '도메인 심사']);
});

test('mergeReviews: 도메인 결과가 없어도 NRF 공백은 남는다', () => {
  const nrf = emptyReview();
  nrf.evidenceGaps = [{ text: '문헌 비교 없음', sectionKey: '', criterionKey: '', action: '', source: '형식 심사' }];
  assert.equal(mergeReviews(nrf, null).evidenceGaps.length, 1);
});

test('sectionHasFixableWeakness: 문장 결함이 라우팅되면 true', () => {
  const nrf = emptyReview();
  nrf.criteria[2].weaknesses = ['방법 서술이 모호하다']; // method → strategy
  const merged = mergeReviews(nrf, null);
  assert.equal(sectionHasFixableWeakness(merged, 'strategy'), true);
  assert.equal(sectionHasFixableWeakness(merged, 'necessity'), false);
});

test('sectionHasFixableWeakness: 근거 공백만 있는 섹션은 false', () => {
  const nrf = emptyReview();
  nrf.evidenceGaps = [{ text: '예비 결과 없음', sectionKey: 'capability', criterionKey: 'capability', action: '', source: '형식 심사' }];
  const merged = mergeReviews(nrf, null);
  // 고칠 문장이 없는데 개선을 돌리면 멀쩡한 본문만 건드린다.
  assert.equal(sectionHasFixableWeakness(merged, 'capability'), false);
});

test('sectionHasFixableWeakness: 도메인이 지적한 섹션의 도메인 약점도 센다', () => {
  const nrf = emptyReview();
  const domain = {
    sectionFlags: { strategy: { needsRevision: true, reason: '' } },
    weaknesses: ['표준 관행과 다르다'], blocking: false, comment: '', evidenceGaps: [],
  };
  const merged = mergeReviews(nrf, domain);
  assert.equal(sectionHasFixableWeakness(merged, 'strategy'), true);
  assert.equal(sectionHasFixableWeakness(merged, 'necessity'), false);
});
