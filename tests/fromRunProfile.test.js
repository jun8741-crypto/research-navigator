import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunProfile, isRunProfile } from '../src/adapters/fromRunProfile.js';
import { validateProfile } from '../src/profile/schema.js';

function makeRunProfile() {
  return {
    summary: { text: '전자현미경 연구자', sources: ['summary.md', 'shared.md'] },
    aspiration: { text: '소재 분석 자동화', sources: ['aspiration.md'] },
    expertise: [{ name: 'PL 분광', description: '광학 특성 분석', sources: ['shared.md'] }],
    expertise_tier: [
      {
        tier: 'primary',
        areas: [
          { name: 'PL 분광', duration: '4년', scope: '분석', skill: '덮어쓰면 안 됨', level: '덮어쓰면 안 됨' },
          { name: 'FIB', duration: '5년' },
        ],
      },
      { tier: 'established', areas: [{ name: 'SEM', scope: '운영' }] },
      { tier: 'extension', areas: [{ name: 'XRD' }] },
      { tier: 'learning', areas: [{ name: '머신러닝' }] },
    ],
    skills: [{ name: 'Python', level: 'advanced', sources: ['skill.md'] }],
    interests: [{ name: '자동화', sources: ['interest.md'] }],
    education: [{ id: 'edu-1', title: '재료공학 박사', organization: '한국대학교', sources: ['education.md'] }],
    career: [{ title: '책임연구원', organization: '연구원', date: '2020-', sources: ['career.md'] }],
    papers: {
      journal_articles: [{ id: 'paper-1', title: '유기 반도체 박막 분석', sources: ['paper.md', 'shared.md'] }],
      journal_article_count: 16,
      academic_works_not_counted_as_journal_articles: [{ title: '학위논문' }],
      aggregate_claim_needs_confirmation: { question: '논문 수 확인 필요' },
    },
    patents: [{ id: 'patent-1', title: '분석 장치', sources: ['patent.md'] }],
    awards: [{ id: 'award-1', title: '우수논문상', sources: ['award.md'] }],
    projects: [{ id: 'project-1', title: '분석 플랫폼', sources: ['project.md'] }],
    equipment_experience: [{ name: 'PL 분광', role_scope: '직접 운영', sources: ['equipment.md'] }],
    needs_confirmation: [{ question: '경력 기간 확인 필요', sources: ['confirm.md', 'shared.md'] }],
  };
}

test('summary가 text 문자열을 가진 객체인 프로필만 CLI 형식으로 판별한다', () => {
  assert.equal(isRunProfile({ summary: { text: '연구자' } }), true);
  assert.equal(isRunProfile({ summary: '연구자' }), false);
  assert.equal(isRunProfile(null), false);
  assert.equal(isRunProfile([]), false);
  assert.equal(isRunProfile('프로필'), false);
});

test('summary와 aspiration의 text를 웹앱 문자열 필드로 옮긴다', () => {
  const result = fromRunProfile(makeRunProfile());

  assert.equal(result.summary, '전자현미경 연구자');
  assert.equal(result.aspiration, '소재 분석 자동화');
});

test('교육과 경력을 history 아래에 원본 객체 형태로 보존한다', () => {
  const raw = makeRunProfile();
  const result = fromRunProfile(raw);

  assert.deepEqual(result.history.education, raw.education);
  assert.deepEqual(result.history.career, raw.career);
});

test('논문과 특허·수상·프로젝트를 achievements 아래에 보존한다', () => {
  const raw = makeRunProfile();
  const result = fromRunProfile(raw);

  assert.deepEqual(result.achievements.papers, raw.papers.journal_articles);
  assert.deepEqual(result.achievements.patents, raw.patents);
  assert.deepEqual(result.achievements.awards, raw.awards);
  assert.deepEqual(result.achievements.projects, raw.projects);
});

test('CLI 위계 묶음을 area별 웹앱 위계 항목으로 평탄화한다', () => {
  const result = fromRunProfile(makeRunProfile());

  assert.deepEqual(result.expertise_tier, [
    { name: 'PL 분광', duration: '4년', scope: '분석', skill: 'PL 분광', level: '주력' },
    { name: 'FIB', duration: '5년', skill: 'FIB', level: '주력' },
    { name: 'SEM', scope: '운영', skill: 'SEM', level: '확장' },
    { name: 'XRD', skill: 'XRD', level: '확장' },
    { name: '머신러닝', skill: '머신러닝', level: '개념학습' },
  ]);
});

test('established를 과대표현하지 않고 확장으로 낮춰 기록한다', () => {
  const result = fromRunProfile(makeRunProfile());
  const established = result.expertise_tier.find(({ skill }) => skill === 'SEM');

  assert.equal(established.level, '확장');
  assert.ok(result._meta.uncertain.includes('전문성 위계 축약: SEM (원본 tier=established → 확장)'));
  assert.equal(result._meta.uncertain.some((message) => message.includes('원본 tier=primary')), false);
});

test('객체 프로토타입 이름을 포함한 그 밖의 tier는 개념학습으로 낮춘다', () => {
  const result = fromRunProfile({
    expertise_tier: [{ tier: 'toString', areas: [{ name: '경계 전문성' }] }],
  });

  assert.equal(result.expertise_tier[0].level, '개념학습');
});

test('확인이 필요한 질문을 uncertain에 함께 보존한다', () => {
  const result = fromRunProfile(makeRunProfile());

  assert.ok(result._meta.uncertain.includes('경력 기간 확인 필요'));
});

test('중첩된 sources의 문자열을 중복 없이 수집한다', () => {
  const result = fromRunProfile(makeRunProfile());

  assert.deepEqual(result._meta.sources, [
    'summary.md',
    'shared.md',
    'aspiration.md',
    'skill.md',
    'interest.md',
    'education.md',
    'career.md',
    'paper.md',
    'patent.md',
    'award.md',
    'project.md',
    'equipment.md',
    'confirm.md',
  ]);
});

test('웹앱에 전용 필드가 없는 논문 부가 정보를 _extra에 보존한다', () => {
  const raw = makeRunProfile();
  const result = fromRunProfile(raw);

  assert.deepEqual(result._extra, [{
    papers: {
      journal_article_count: raw.papers.journal_article_count,
      academic_works_not_counted_as_journal_articles: raw.papers.academic_works_not_counted_as_journal_articles,
      aggregate_claim_needs_confirmation: raw.papers.aggregate_claim_needs_confirmation,
    },
  }]);
});

test('변환 결과가 웹앱 프로필 스키마 검증을 통과한다', () => {
  const validation = validateProfile(fromRunProfile(makeRunProfile()));

  assert.deepEqual(validation, { valid: true, errors: [] });
});

test('변환 과정에서 CLI 입력 객체를 변경하지 않는다', () => {
  const raw = makeRunProfile();
  const before = JSON.stringify(raw);

  fromRunProfile(raw);

  assert.equal(JSON.stringify(raw), before);
});

test('불완전하거나 잘못된 입력에도 예외 없이 필수 키를 갖춘 결과를 만든다', () => {
  for (const raw of [null, undefined, {}, { summary: { text: '부분 프로필' } }]) {
    assert.doesNotThrow(() => fromRunProfile(raw));
    const result = fromRunProfile(raw);
    assert.deepEqual(validateProfile(result), { valid: true, errors: [] });
    for (const key of ['summary', 'expertise', 'history', 'skills', 'interests', 'aspiration', 'achievements', '_meta']) {
      assert.ok(key in result, `필수 키 누락: ${key}`);
    }
  }
});
