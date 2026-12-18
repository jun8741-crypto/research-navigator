import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProfilePrompt, buildProfilePromptParts, NOTES_BUDGET } from '../src/ai/buildPrompt.js';

// 맵 단계(profileMap) 산출물 노트 픽스처. 필요한 필드만 override로 덮어써 쓴다.
const note = (over = {}) => ({
  source: 'cv.pdf', priority: 'core', docType: 'cv',
  identity_facts: ['유기 반도체 박막 연구 7편'], history_facts: [], achievement_facts: [], _uncertain: [],
  ...over,
});

test('노트의 출처 파일명·사실을 프롬프트에 포함', () => {
  const prompt = buildProfilePrompt([note()]);
  assert.ok(prompt.includes('cv.pdf'));
  assert.ok(prompt.includes('유기 반도체 박막 연구 7편'));
});

test('핵심 원칙(과장 금지·확인 필요·JSON)을 명시', () => {
  const prompt = buildProfilePrompt([note({ source: 'a.txt', identity_facts: ['x'] })]);
  assert.ok(prompt.includes('과장'));
  assert.ok(prompt.includes('[확인 필요]'));
  assert.ok(prompt.includes('JSON'));
});

test('노트가 비어도 문자열을 반환', () => {
  assert.equal(typeof buildProfilePrompt([]), 'string');
});

test('출력 분량 상한을 명시(긴 출력→30초 타임아웃 방지)', () => {
  const prompt = buildProfilePrompt([note({ source: 'a.txt', identity_facts: ['x'] })]);
  // 출력을 짧게 유도하는 전용 지시("분량" + "이내")가 있어야 한다
  // (기존 'sources 최대 5개'와 구분되는, 출력 길이 자체에 대한 상한)
  assert.ok(prompt.includes('분량'), '출력 분량 제한 지시 포함');
  assert.ok(prompt.includes('이내'), '글자수/개수 상한 표현 포함');
});

test('section=achievements는 성과 스키마(papers)만, summary 스키마 제외', () => {
  const p = buildProfilePrompt([note({ source: 'a.txt', achievement_facts: ['자료텍스트'] })], 'achievements');
  assert.ok(p.includes('papers'), '논문 필드 포함');
  assert.ok(p.includes('achievements'), '성과 필드 포함');
  assert.ok(p.includes('자료텍스트'), '노트 사실 포함');
  assert.ok(!/"summary"/.test(p), 'summary 스키마는 제외(분할)');
});

test('section=identity는 summary·expertise 스키마, achievements 제외', () => {
  const p = buildProfilePrompt([note({ source: 'a.txt', identity_facts: ['x'] })], 'identity');
  assert.ok(p.includes('summary'), '요약 필드 포함');
  assert.ok(p.includes('expertise'), '전문성 필드 포함');
  assert.ok(!/"papers"/.test(p), 'papers 스키마는 제외(분할)');
});

test('achievements: 학위논문은 papers에서 제외, 논문 종류는 SCI로 제한하지 않음', () => {
  const p = buildProfilePrompt([note({ source: 'a.txt', achievement_facts: ['x'] })], 'achievements');
  assert.ok(p.includes('학위논문'), '학위논문 제외 지시 포함');
  assert.ok(p.includes('KCI') && p.includes('종류 무관'), '논문 종류 비제한(SCI·KCI 등) 지시 포함');
});

test('history: education에 학위논문 제목을 함께 표기하도록 지시', () => {
  const p = buildProfilePrompt([note({ source: 'a.txt', history_facts: ['x'] })], 'history');
  assert.ok(p.includes('학위논문'), 'education 학위논문 표기 지시 포함');
});

test('buildProfilePromptParts는 3개 섹션 프롬프트 배열(노트 포함)', () => {
  const parts = buildProfilePromptParts([note({ source: 'a.txt', identity_facts: ['핵심자료'] })]);
  assert.equal(parts.length, 3);
  parts.forEach((p) => assert.ok(p.includes('핵심자료'), '각 파트에 노트 포함'));
});

test('노트 코퍼스: 출처 파일명·priority·사실이 렌더된다', () => {
  const p = buildProfilePrompt([note()]);
  assert.ok(p.includes('출처: cv.pdf'));
  assert.ok(p.includes('(core)'));
  assert.ok(p.includes('유기 반도체 박막 연구 7편'));
});

test('core 노트가 other 노트보다 앞에 온다(프롬프트 위치=주의 가중)', () => {
  const p = buildProfilePrompt([
    note({ source: 'memo.txt', priority: 'other', identity_facts: ['OTHER_FACT'] }),
    note({ source: 'cv.pdf', priority: 'core', identity_facts: ['CORE_FACT'] }),
  ]);
  assert.ok(p.indexOf('CORE_FACT') < p.indexOf('OTHER_FACT'));
});

test('예산 초과 시 other 노트만 제외, core는 항상 포함', () => {
  const huge = 'x'.repeat(NOTES_BUDGET);
  const p = buildProfilePrompt([
    note({ source: 'big-other.txt', priority: 'other', identity_facts: [huge] }),
    note({ source: 'cv.pdf', priority: 'core', identity_facts: ['CORE_FACT'] }),
  ]);
  assert.ok(p.includes('CORE_FACT'), 'core 포함');
  assert.ok(!p.includes('big-other.txt'), '예산 초과 other 제외');
});

test('교차검증·core 우선·expertise_tier 근거 판정 원칙 명시', () => {
  const p = buildProfilePrompt([note()]);
  assert.ok(p.includes('복수 출처'));
  assert.ok(p.includes('core 출처를 우선'));
  assert.ok(p.includes('빈도'));
});

test('섹션별 주 사용 사실 범주 지시(identity→[정체성])', () => {
  assert.ok(buildProfilePrompt([note()], 'identity').includes('[정체성]'));
  assert.ok(buildProfilePrompt([note()], 'history').includes('[이력]'));
  assert.ok(buildProfilePrompt([note()], 'achievements').includes('[성과]'));
});

test('buildProfilePrompt(identity): 확장 필드 스키마가 들어간다', () => {
  const p = buildProfilePrompt([], 'identity');
  assert.ok(p.includes('certifications'), '자격증 필드 지시 누락');
  assert.ok(p.includes('equipment_experience'), '장비이력 필드 지시 누락');
});

test('buildProfilePrompt(history): service 필드 스키마가 들어간다', () => {
  assert.ok(buildProfilePrompt([], 'history').includes('service'));
});

// 실험 원장(experiment ledger — 같은 작업의 반복 시도를 번호로 기록한 표)이 자료에 섞이면
// 리듀스가 exp_001…exp_020을 개별 성과로 옮겨 적어, 프로필이 부풀고 하위 단계 프롬프트를 잠식했다.
// 압축은 리듀스의 판단 영역이므로 원칙에 명시한다(맵은 받아쓰기 그대로 유지).
test('반복 실험 로그·버전 이력은 대표 성과 한 줄로 묶도록 지시', () => {
  for (const section of ['full', 'identity', 'history', 'achievements']) {
    const p = buildProfilePrompt([note({ achievement_facts: ['exp_002 CV ROC-AUC 0.73977'] })], section);
    assert.ok(p.includes('실험 원장'), `${section}: 실험 원장 압축 규칙 포함`);
    assert.ok(p.includes('묶어'), `${section}: 한 줄로 묶으라는 지시 포함`);
  }
});

test('원칙과 섹션 상한의 항목 번호가 겹치지 않는다', () => {
  const p = buildProfilePrompt([note()], 'achievements');
  const numbers = [...p.matchAll(/(?:^|\n|\s)(\d{1,2})\. /g)].map((m) => Number(m[1]));
  assert.equal(new Set(numbers).size, numbers.length, `중복 번호: ${numbers.join(',')}`);
});
