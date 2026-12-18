// 패널 2인(NRF 형식 + 도메인 내용) 심사 병합 — 순수 함수 (스펙 §7.2).
// 점수 축은 NRF 단독 유지(이중 점수 병합은 YAGNI). 도메인은 sectionFlags OR + blocking + 약점만 더한다.
import { criteriaKeysForSection } from './rubric.js';

export function mergeReviews(nrfReview, domainResult) {
  const merged = structuredClone(nrfReview);
  merged.blocking = Boolean(domainResult?.blocking);
  merged.domainWeaknesses = Array.isArray(domainResult?.weaknesses) ? [...domainResult.weaknesses] : [];
  merged.domainComment = String(domainResult?.comment ?? '');
  // 출처는 각 심사 파서가 확정했으므로 병합에서는 순서와 라벨을 그대로 보존한다.
  merged.evidenceGaps = [
    ...(Array.isArray(nrfReview?.evidenceGaps) ? nrfReview.evidenceGaps : []),
    ...(Array.isArray(domainResult?.evidenceGaps) ? domainResult.evidenceGaps : []),
  ];
  // 병합 플래그만 남기면 나중에 NRF 지적을 도메인 지적으로 오인해 약점 출처가 섞인다.
  merged.domainSectionFlags = domainResult?.sectionFlags
    && typeof domainResult.sectionFlags === 'object'
    && !Array.isArray(domainResult.sectionFlags)
    ? structuredClone(domainResult.sectionFlags)
    : {};
  // 도메인 심사 수행 여부 플래그 — 심사가 실행됐는지 판정 (comment 유무와 무관하게 수행되면 true)
  merged.domainReviewed = Boolean(domainResult);
  if (domainResult?.sectionFlags) {
    for (const [k, f] of Object.entries(domainResult.sectionFlags)) {
      if (!f?.needsRevision) continue;
      const cur = merged.sectionFlags[k] ?? { needsRevision: false, reason: '' };
      merged.sectionFlags[k] = {
        needsRevision: true,
        reason: [cur.reason, f.reason].filter(Boolean).join(' / '),
      };
    }
  }
  return merged;
}

// 모든 약점을 넘기면 각 섹션이 계획서 전체를 고치려 들어 분량이 부풀고 서로 어긋난다.
export function labeledWeaknesses(nrfReview, domainResult, sectionKey) {
  const out = [];
  const owned = new Set(criteriaKeysForSection(sectionKey));
  for (const c of nrfReview?.criteria ?? []) {
    if (!owned.has(c?.key)) continue;
    for (const w of c.weaknesses ?? []) out.push(`[형식 심사] ${w}`);
  }
  // 평평한 도메인 약점은 심사관이 해당 섹션을 지적했을 때만 더해 중복과 임의 라우팅을 막는다.
  if (domainResult?.sectionFlags?.[sectionKey]?.needsRevision) {
    for (const w of domainResult?.weaknesses ?? []) out.push(`[도메인 심사] ${w}`);
  }
  return out;
}

// 근거 공백만 남은 섹션을 다시 쓰면 채울 수 없는 내용을 지어내거나 멀쩡한 본문을 훼손할 수 있다.
export function sectionHasFixableWeakness(mergedReview, sectionKey) {
  const domainLike = {
    weaknesses: mergedReview?.domainWeaknesses ?? [],
    sectionFlags: mergedReview?.domainSectionFlags ?? {},
  };
  return labeledWeaknesses(mergedReview, domainLike, sectionKey).length > 0;
}
