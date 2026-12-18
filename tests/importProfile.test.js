import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importProfile } from '../src/profile/importProfile.js';

const VALID = JSON.stringify({
  summary: 'TEM 전문가',
  history: { education: ['박사'], career: ['한빛소재연구소'] },
  achievements: { papers: ['유기 반도체 2019'], patents: [], awards: [], projects: [] },
});

test('정상 JSON → ok + normalize 통과 프로필(누락 필드 채움)', () => {
  const r = importProfile(VALID);
  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, 'TEM 전문가');
  assert.ok(Array.isArray(r.profile.expertise), 'normalize가 누락 배열 채움');
  assert.ok(r.profile._meta, '_meta 보장');
});

test('비JSON 텍스트 → ok:false + "JSON 형식" 에러', () => {
  const r = importProfile('그냥 텍스트');
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('JSON'));
});

test('필수 키 누락 시 빠진 필드명을 전부 명시', () => {
  const r = importProfile('{"skills":[]}');
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('summary') && r.error.includes('history') && r.error.includes('achievements'));
});

test('배열·null·빈 문자열은 ok:false', () => {
  assert.equal(importProfile('[1,2]').ok, false);
  assert.equal(importProfile('null').ok, false);
  assert.equal(importProfile('').ok, false);
});

test('expertise_tier의 잘못된 level은 normalize 규칙으로 보정(개념학습)', () => {
  const withTier = JSON.stringify({ summary: 's', history: {}, achievements: {}, expertise_tier: [{ skill: 'TEM', level: '마스터' }] });
  const r = importProfile(withTier);
  assert.equal(r.ok, true);
  assert.equal(r.profile.expertise_tier[0].level, '개념학습');
});

test('history/achievements가 배열이면 ok:false (필드 레벨 배열 거부)', () => {
  const r = importProfile(JSON.stringify({ summary: 's', history: [1, 2], achievements: {} }));
  assert.equal(r.ok, false);
  assert.ok(r.error.includes('history'));
  const r2 = importProfile(JSON.stringify({ summary: 's', history: {}, achievements: ['x'] }));
  assert.equal(r2.ok, false);
  assert.ok(r2.error.includes('achievements'));
});

test('importProfile: 확장 필드를 포함한 JSON을 수용한다', () => {
  const r = importProfile(JSON.stringify({
    summary: '연구자', history: { education: [], career: [] },
    achievements: { papers: [], patents: [], awards: [], projects: [] },
    equipment_experience: ['HR-TEM 운영'],
  }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.profile.equipment_experience, ['HR-TEM 운영']);
});

test('CLI 형식 프로필을 웹앱 프로필로 변환해 불러온다', () => {
  const career = { title: '책임연구원', organization: '연구원' };
  const r = importProfile(JSON.stringify({
    summary: { text: 'CLI가 만든 연구자 프로필' },
    aspiration: { text: '연구 자동화' },
    career: [career],
    expertise_tier: [
      { tier: 'primary', areas: [{ name: 'TEM' }] },
      { tier: 'established', areas: [{ name: 'SEM' }] },
      { tier: 'unknown', areas: [{ name: '새 분석법' }] },
    ],
  }));

  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, 'CLI가 만든 연구자 프로필');
  assert.deepEqual(r.profile.history.career, [career]);
  assert.ok(r.profile.expertise_tier.every(({ level }) => ['주력', '확장', '개념학습'].includes(level)));
});

test('기존 웹앱 형식 프로필은 CLI 어댑터 없이 기존 계약대로 처리한다', () => {
  const webProfile = {
    summary: '기존 웹 프로필',
    history: { education: ['박사'], career: ['연구원'] },
    achievements: { papers: ['논문'], patents: [], awards: [], projects: [] },
    expertise_tier: [{ skill: 'TEM', level: '주력' }],
  };

  const r = importProfile(JSON.stringify(webProfile));

  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, webProfile.summary);
  assert.deepEqual(r.profile.history, webProfile.history);
  assert.deepEqual(r.profile.achievements, webProfile.achievements);
  assert.deepEqual(r.profile.expertise_tier, webProfile.expertise_tier);
});
