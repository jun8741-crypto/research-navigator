import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDomainPersona } from '../src/domain/buildDomainPersona.js';
import { emptyDomain } from '../src/domain/detectDomain.js';

test('buildDomainPersona: 분야·방법론이 페르소나에 반영', () => {
  const s = buildDomainPersona({ field: '재료과학', subfields: ['나노소재'], methods: ['TEM'], keywords_en: [], personaHint: '' });
  assert.ok(s.includes('재료과학'));
  assert.ok(s.includes('나노소재'));
  assert.ok(s.includes('TEM'));
});

test('buildDomainPersona: 빈 도메인 → 범용 폴백(graceful)', () => {
  const s = buildDomainPersona(emptyDomain());
  assert.ok(s.includes('해당 분야'));
});

test('buildDomainPersona: 아이디어 제목 보강(재콜 없는 컨텍스트 추가)', () => {
  const s = buildDomainPersona({ field: '의생명공학', subfields: [], methods: [], keywords_en: [], personaHint: '' }, '임플란트 표면 개질');
  assert.ok(s.includes('임플란트 표면 개질'));
});

test('buildDomainPersona: null 입력도 범용 폴백', () => {
  assert.ok(buildDomainPersona(null).includes('해당 분야'));
});
