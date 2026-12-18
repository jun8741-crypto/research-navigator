import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile, validateProfile, TIER_LEVELS } from '../src/profile/schema.js';

test('emptyProfile: 스키마 필드를 모두 가진 빈 프로필', () => {
  const p = emptyProfile();
  assert.deepEqual(p.expertise, []);
  assert.deepEqual(p.history, { education: [], career: [] });
  assert.deepEqual(p.achievements, { papers: [], patents: [], awards: [], projects: [] });
  assert.deepEqual(p._meta, { sources: [], uncertain: [] });
  assert.equal(p.aspiration, '');
});

test('validateProfile: 정상 프로필은 valid', () => {
  assert.equal(validateProfile(emptyProfile()).valid, true);
});

test('validateProfile: 필수 필드 누락 감지', () => {
  const r = validateProfile({});
  assert.equal(r.valid, false);
  assert.ok(r.errors.length > 0);
});

test('validateProfile: 잘못된 전문성 위계 등급 감지', () => {
  const p = emptyProfile();
  p.expertise_tier = [{ skill: 'TEM', level: '마스터', evidence: '' }];
  const r = validateProfile(p);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(e => e.includes('tier')));
});

test('TIER_LEVELS: 주력/확장/개념학습', () => {
  assert.deepEqual(TIER_LEVELS, ['주력', '확장', '개념학습']);
});

test('emptyProfile: 확장 필드 4종이 빈 배열로 있다', () => {
  const p = emptyProfile();
  assert.deepEqual(p.equipment_experience, []);
  assert.deepEqual(p.certifications, []);
  assert.deepEqual(p.service, []);
  assert.deepEqual(p._extra, []);
});

test('validateProfile: 확장 필드는 필수가 아니다(기존 프로필 호환)', () => {
  const legacy = emptyProfile();
  delete legacy.equipment_experience;
  delete legacy.certifications;
  delete legacy.service;
  delete legacy._extra;
  assert.equal(validateProfile(legacy).valid, true);
});
