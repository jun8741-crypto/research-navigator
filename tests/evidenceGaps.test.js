import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyReview, normalizeReview, normalizeEvidenceGaps } from '../src/m7/reviewSchema.js';

test('normalizeEvidenceGaps: 정상 항목을 형태대로 정규화한다', () => {
  const out = normalizeEvidenceGaps([
    { text: '선행연구 비교 없음', sectionKey: 'necessity', criterionKey: 'creativity', action: '문헌 검색 후 차별성 정리' },
  ], '형식 심사');
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], {
    text: '선행연구 비교 없음',
    sectionKey: 'necessity',
    criterionKey: 'creativity',
    action: '문헌 검색 후 차별성 정리',
    source: '형식 심사',
  });
});

test('normalizeEvidenceGaps: 목록 밖 키는 빈 문자열로 접는다', () => {
  const [gap] = normalizeEvidenceGaps([
    { text: '무언가', sectionKey: '없는섹션', criterionKey: '없는항목', action: '' },
  ], '도메인 심사');
  // 지어낸 키를 그대로 두면 화면이 엉뚱한 문항으로 안내한다. 모른다고 말하는 편이 낫다.
  assert.equal(gap.sectionKey, '');
  assert.equal(gap.criterionKey, '');
  assert.equal(gap.source, '도메인 심사');
});

test('normalizeEvidenceGaps: text가 없으면 버린다', () => {
  const out = normalizeEvidenceGaps([
    { text: '', sectionKey: 'necessity' },
    { text: '   ', sectionKey: 'necessity' },
    { sectionKey: 'necessity' },
    { text: '살아남음' },
  ], '형식 심사');
  assert.equal(out.length, 1);
  assert.equal(out[0].text, '살아남음');
});

test('normalizeEvidenceGaps: 잡값은 빈 배열', () => {
  for (const bad of [null, undefined, 'x', 42, {}, [null, 'x', 7]]) {
    const out = normalizeEvidenceGaps(bad, '형식 심사');
    assert.ok(Array.isArray(out), `입력=${JSON.stringify(bad)}`);
    assert.equal(out.length, 0, `입력=${JSON.stringify(bad)}`);
  }
});

test('emptyReview: evidenceGaps가 빈 배열로 초기화된다', () => {
  assert.deepEqual(emptyReview().evidenceGaps, []);
});

test('normalizeReview: 모델이 낸 evidenceGaps를 담고 출처를 형식 심사로 찍는다', () => {
  const r = normalizeReview({
    criteria: [],
    evidenceGaps: [{ text: '예비 결과 없음', sectionKey: 'capability', criterionKey: 'capability', action: '파일럿 수행' }],
  });
  assert.equal(r.evidenceGaps.length, 1);
  assert.equal(r.evidenceGaps[0].source, '형식 심사');
  assert.equal(r.evidenceGaps[0].sectionKey, 'capability');
});

test('normalizeReview: evidenceGaps가 없으면 빈 배열이고 기존 필드는 그대로다', () => {
  const r = normalizeReview({ criteria: [{ key: 'creativity', score: 30, comment: 'c', weaknesses: ['약점'] }] });
  assert.deepEqual(r.evidenceGaps, []);
  assert.equal(r.total, 30);
  assert.deepEqual(r.criteria[0].weaknesses, ['약점']);
});
