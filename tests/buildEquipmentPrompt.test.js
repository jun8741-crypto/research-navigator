import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEquipmentPrompt } from '../src/ai/buildEquipmentPrompt.js';

const design = { researchType: 'experimental', method: { analysis: 'TEM 관찰' }, protocol: { steps: ['시료 준비'] } };
const profile = { summary: '유기 반도체 박막 연구자', expertise: ['PL 분광'] };

test('설계·프로필을 프롬프트에 포함', () => {
  const p = buildEquipmentPrompt(design, profile);
  assert.ok(p.includes('TEM 관찰'));
  assert.ok(p.includes('박막 연구자'));
});

test('핵심 원칙(영어 약어·연구유형 적응·JSON) 명시', () => {
  const p = buildEquipmentPrompt(design, profile);
  assert.ok(p.includes('약어'));
  assert.ok(p.includes('JSON'));
  assert.ok(p.includes('synthesis') && p.includes('analysis'));
});

test('alternative 모드는 target·기존 장비 반영', () => {
  const p = buildEquipmentPrompt(design, profile, { mode: 'alternative', target: 'TEM', existingEquipment: [{ name: 'TEM' }] });
  assert.ok(p.includes('TEM'));
  assert.ok(p.includes('대안'));
});

test('설계 없어도 문자열 반환', () => {
  assert.equal(typeof buildEquipmentPrompt(null, null), 'string');
});

test('buildEquipmentPrompt: 단계별 도출 강제와 신규 필드 스키마 포함', () => {
  const p = buildEquipmentPrompt({ protocol: { steps: ['합성', '분석'] } }, { summary: 'S' }, {});
  assert.ok(p.includes('requiredBy'));
  assert.ok(p.includes('priority'));
  assert.ok(p.includes('각 단계'));
});

test('buildEquipmentPrompt: zeusTypes를 주면 표준분류 목록과 지시가 들어간다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경', '원심분리기'] });
  assert.ok(p.includes('[ZEUS 표준분류]'));
  assert.ok(p.includes('투과전자현미경'));
  assert.ok(p.includes('원심분리기'));
  assert.ok(p.includes('zeusType'));
});

test('buildEquipmentPrompt: zeusTypes가 없으면 표준분류 블록을 넣지 않는다', () => {
  const p = buildEquipmentPrompt({}, {}, {});
  assert.ok(!p.includes('\n[ZEUS 표준분류] —'));
});

test('buildEquipmentPrompt: 출력 스키마에 zeusType 키가 있다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경'] });
  assert.ok(p.includes('"zeusType"'));
});

test('buildEquipmentPrompt: 목록을 먼저 훑으라고 지시하고 빈 문자열은 최후로 둔다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경'] });
  // "소프트웨어는 ZEUS에 없다"고 알려줬더니 AI가 찾아보지도 않고 13개를 비웠다(실측).
  // 실제로는 계측/분석소프트웨어(211대)·인공지능/연산서버(26대)가 카탈로그에 있다.
  // 그래서 미리 단정하지 말고 목록을 끝까지 확인하라는 지시가 먼저 와야 한다.
  assert.ok(/목록을 끝까지 훑어/.test(p));
  assert.ok(/단정하지 말고/.test(p));
  assert.ok(/정말 없을 때만/.test(p));
  assert.ok(p.includes('빈 문자열'));
});

test('buildEquipmentPrompt: 표준분류 목록을 줄당 하나로 나열한다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경', '원심분리기', '광학현미경'] });
  // ' · '로 이어붙이면 항목 경계가 흐릿해 모델이 목록 밖 이름을 지어낸다(실측).
  assert.ok(p.includes('- 투과전자현미경\n'));
  assert.ok(p.includes('- 원심분리기\n'));
  assert.ok(!p.includes('투과전자현미경 · 원심분리기'));
});

test('buildEquipmentPrompt: zeusType에 괄호 병기를 금지한다고 명시한다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경'] });
  // 원칙 2의 괄호 병기는 name 전용인데 AI가 zeusType에도 적용해 매칭이 깨졌다(실측).
  assert.ok(p.includes('글자 그대로'));
  assert.ok(/괄호[^\n]*name/.test(p) || /name[^\n]*괄호/.test(p));
});

test('buildEquipmentPrompt: 못 찾으면 빈 문자열이 정답임을 강조한다', () => {
  const p = buildEquipmentPrompt({}, {}, { zeusTypes: ['투과전자현미경'] });
  assert.ok(p.includes('지어내'));
  assert.ok(p.includes('빈 문자열'));
});
