import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeProfileParts } from '../src/profile/mergeProfileParts.js';

test('부분 프로필 3개(정체성·이력·성과)를 완전 프로필로 병합', () => {
  const merged = mergeProfileParts([
    { summary: '요약', expertise: ['A'], skills: ['s'], interests: ['i'], aspiration: '포부',
      expertise_tier: [{ skill: 'TEM', level: '주력', evidence: 'e' }], _meta: { sources: ['cv'], uncertain: [] } },
    { history: { education: ['edu'], career: ['car'] }, education_activity: ['act'], leadership: ['lead'],
      _meta: { sources: ['career.txt'], uncertain: ['불확실1'] } },
    { achievements: { papers: ['p1', 'p2'], patents: [], awards: ['aw'], projects: [] },
      _meta: { sources: [], uncertain: ['불확실2'] } },
  ]);
  // 각 섹션 필드가 제자리에
  assert.equal(merged.summary, '요약');
  assert.deepEqual(merged.expertise, ['A']);
  assert.equal(merged.aspiration, '포부');
  assert.deepEqual(merged.history.education, ['edu']);
  assert.deepEqual(merged.history.career, ['car']);
  assert.deepEqual(merged.achievements.papers, ['p1', 'p2']);
  assert.deepEqual(merged.achievements.awards, ['aw']);
  // _meta는 합집합으로 병합
  assert.ok(merged._meta.sources.includes('cv') && merged._meta.sources.includes('career.txt'));
  assert.ok(merged._meta.uncertain.includes('불확실1') && merged._meta.uncertain.includes('불확실2'));
});

test('일부 파트가 비어도(누락 필드) 빈 구조로 안전 병합', () => {
  const merged = mergeProfileParts([
    { summary: '요약만' },
    null,
    { achievements: { papers: ['p'] } },
  ]);
  assert.equal(merged.summary, '요약만');
  assert.deepEqual(merged.achievements.papers, ['p']);
  // 누락된 history는 빈 구조
  assert.deepEqual(merged.history, { education: [], career: [] });
  assert.ok(Array.isArray(merged.expertise));
});

test('_meta.sources 중복은 제거', () => {
  const merged = mergeProfileParts([
    { _meta: { sources: ['cv'], uncertain: [] } },
    { _meta: { sources: ['cv', 'x'], uncertain: [] } },
    {},
  ]);
  assert.deepEqual(merged._meta.sources.sort(), ['cv', 'x']);
});
