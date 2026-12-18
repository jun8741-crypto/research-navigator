import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDetectDomainPrompt, parseDomainResponse, emptyDomain } from '../src/domain/detectDomain.js';

test('buildDetectDomainPrompt: 프로필 핵심 필드와 스키마·영어 키워드 지시 포함', () => {
  const p = buildDetectDomainPrompt({ summary: 'PL 분광 연구자', expertise: ['박막 소재'], skills: ['XRD'] });
  assert.ok(p.includes('PL 분광 연구자'));
  assert.ok(p.includes('keywords_en'));
  assert.ok(p.includes('JSON'));
});

test('parseDomainResponse: 정상 JSON → 정규화된 도메인 + ok', () => {
  const text = JSON.stringify({
    field: '재료과학', subfields: ['박막 소재'], methods: ['XRD', 'spin coating'],
    keywords_en: ['thin film defect analysis', 'nanomaterials'], personaHint: '분광 기반 박막 소재'
  });
  const { domain, ok } = parseDomainResponse(text);
  assert.equal(ok, true);
  assert.equal(domain.field, '재료과학');
  assert.deepEqual(domain.keywords_en, ['thin film defect analysis', 'nanomaterials']);
});

test('parseDomainResponse: 코드펜스 감싼 JSON도 파싱', () => {
  const { ok } = parseDomainResponse('```json\n{"field":"의학"}\n```');
  assert.equal(ok, true);
});

test('parseDomainResponse: 깨진 응답 → emptyDomain + ok=false (graceful)', () => {
  const { domain, ok } = parseDomainResponse('죄송합니다');
  assert.equal(ok, false);
  assert.deepEqual(domain, emptyDomain());
});

test('parseDomainResponse: 비배열 keywords_en은 빈 배열로 보정', () => {
  const { domain } = parseDomainResponse('{"field":"물리","keywords_en":"oops"}');
  assert.deepEqual(domain.keywords_en, []);
});
