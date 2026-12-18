import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunPlan } from '../src/adapters/fromRunPlan.js';
import { validatePlan } from '../src/m7/planSchema.js';

function makeRunPlan() {
  return {
    schema_version: '1.0',
    active_notice_status: '확인 필요',
    sections: [
      { title: '연구 필요성 및 도전성', content: '필요성', claim_status: 'verified' },
      { title: '연구목표 및 연구내용', content: '목표', claim_status: 'mixed' },
      { title: '연구추진전략·방법 및 연구체계', content: '전략', claim_status: 'verified' },
      { title: '연구자 역량과 수행 기반', content: '역량', claim_status: 'unverified' },
      { title: '활용방안 및 기대효과', content: '효과', claim_status: 'verified' },
      { title: '기타 요구사항·위험관리·확인 필요 사항', content: '기타', claim_status: 'mixed' },
    ],
    unresolved_claims: [{ claim: '예산', status: 'open', required_confirmation: '공고 확인' }],
  };
}

test('CLI 6개 섹션 본문을 NRF 고정 순서로 웹앱 계획서에 옮긴다', () => {
  const result = fromRunPlan(makeRunPlan());

  assert.deepEqual(Object.fromEntries(
    Object.entries(result.sections).map(([key, section]) => [key, section.body]),
  ), {
    necessity: '필요성',
    objectives: '목표',
    strategy: '전략',
    capability: '역량',
    impact: '효과',
    etc: '기타',
  });
  assert.equal(result.sections.necessity.heading, '연구과제의 필요성');
});

test('정규화 뒤 CLI 전용 계획서 메타데이터를 보존한다', () => {
  const raw = makeRunPlan();
  const result = fromRunPlan(raw);

  assert.deepEqual(result._meta.unresolvedClaims, raw.unresolved_claims);
  assert.deepEqual(result._meta.claimStatus, {
    necessity: 'verified',
    objectives: 'mixed',
    strategy: 'verified',
    capability: 'unverified',
    impact: 'verified',
    etc: 'mixed',
  });
  assert.equal(result._meta.activeNoticeStatus, '확인 필요');
  assert.equal(result._meta.source, 'run');
});

test('섹션 개수가 6개가 아니면 있는 본문을 채우고 실제 개수를 기록한다', () => {
  const result = fromRunPlan({
    sections: [{ title: '첫째', content: '첫 본문', claim_status: 'open' }],
  });

  assert.equal(result.sections.necessity.body, '첫 본문');
  assert.equal(result.sections.objectives.body, '');
  assert.equal(result._meta.sectionCountMismatch, 1);
  assert.deepEqual(result._meta.claimStatus, { necessity: 'open' });
});

test('어떤 일반 입력에도 예외 없이 유효한 웹앱 계획서를 반환한다', () => {
  for (const raw of [null, undefined, [], '계획서', {}, { sections: '잘못됨' }]) {
    assert.doesNotThrow(() => fromRunPlan(raw));
    assert.deepEqual(validatePlan(fromRunPlan(raw)), { valid: true, errors: [] });
  }
});

test('변환 과정에서 CLI 계획서 입력을 변경하지 않는다', () => {
  const raw = makeRunPlan();
  const before = JSON.stringify(raw);

  fromRunPlan(raw);

  assert.equal(JSON.stringify(raw), before);
});

