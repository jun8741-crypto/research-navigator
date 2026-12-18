import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile } from '../src/profile/normalize.js';

test('누락 필드를 빈 스키마 기본값으로 채운다', () => {
  const p = normalizeProfile({ summary: '연구자' });
  assert.equal(p.summary, '연구자');
  assert.deepEqual(p.expertise, []);
  assert.deepEqual(p.history, { education: [], career: [] });
  assert.ok(p._meta);
});

test('잘못된 위계 등급은 개념학습으로 보정하고 uncertain에 기록', () => {
  const p = normalizeProfile({ expertise_tier: [{ skill: 'TEM', level: '갓', evidence: '' }] });
  assert.equal(p.expertise_tier[0].level, '개념학습');
  assert.ok(p._meta.uncertain.some(u => u.includes('TEM')));
});

test('정상 위계 등급은 보존', () => {
  const p = normalizeProfile({ expertise_tier: [{ skill: 'HR-TEM', level: '주력', evidence: '3년' }] });
  assert.equal(p.expertise_tier[0].level, '주력');
});

test('객체가 아니면 빈 프로필 반환', () => {
  assert.deepEqual(normalizeProfile(null).expertise, []);
});

test('normalizeProfile: 확장 필드를 그대로 실어 나른다', () => {
  const out = normalizeProfile({
    summary: 's',
    equipment_experience: ['HR-TEM 운영 3년'],
    certifications: ['한자 1급'],
    service: ['학회 운영위원'],
    _extra: ['기타 사실'],
  });
  assert.deepEqual(out.equipment_experience, ['HR-TEM 운영 3년']);
  assert.deepEqual(out.certifications, ['한자 1급']);
  assert.deepEqual(out.service, ['학회 운영위원']);
  assert.deepEqual(out._extra, ['기타 사실']);
});

test('normalizeProfile: 확장 필드가 없으면 빈 배열로 채운다', () => {
  const out = normalizeProfile({ summary: 's' });
  assert.deepEqual(out.equipment_experience, []);
  assert.deepEqual(out._extra, []);
});
