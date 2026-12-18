import { normalizePlan, PLAN_SECTION_KEYS } from '../m7/planSchema.js';

function convert(raw) {
  const source = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  const cliSections = Array.isArray(source.sections) ? source.sections : [];
  const sections = {};
  const claimStatus = {};

  for (let index = 0; index < Math.min(cliSections.length, PLAN_SECTION_KEYS.length); index++) {
    const section = cliSections[index];
    if (typeof section !== 'object' || section === null || Array.isArray(section)) continue;
    const key = PLAN_SECTION_KEYS[index];
    sections[key] = { body: typeof section.content === 'string' ? section.content : '' };
    claimStatus[key] = section.claim_status;
  }

  // normalizePlan이 소유한 고정 heading과 섹션 목록을 먼저 적용한 뒤 CLI 메타만 확장한다.
  const plan = normalizePlan({ sections });
  plan._meta.source = 'run';
  plan._meta.unresolvedClaims = Array.isArray(source.unresolved_claims) ? source.unresolved_claims : [];
  plan._meta.claimStatus = claimStatus;
  plan._meta.activeNoticeStatus = source.active_notice_status;
  if (cliSections.length !== PLAN_SECTION_KEYS.length) {
    plan._meta.sectionCountMismatch = cliSections.length;
  }
  return plan;
}

export function fromRunPlan(raw) {
  try {
    return convert(raw);
  } catch {
    // 외부 산출물의 비정상 getter나 변환 오류도 앱 전체 임포트를 중단시키지 않아야 한다.
    return convert({});
  }
}

