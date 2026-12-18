// 도메인 전문가 심사관 — registry 비포함(루프·단계 glue가 직접 호출, reviewAgent와 동일 철학).
// system 프롬프트는 호출부가 buildDomainPersona(domain, ideaTitle)로 주입한다(분야 동적).
import { buildDomainReviewPrompt } from '../ai/buildDomainReviewPrompt.js';
import { parseDomainReview } from '../domain/parseDomainReview.js';

export const domainReviewAgent = {
  id: 'domainReview',
  label: '도메인 심사',
  buildPrompt: (mode, payload) => buildDomainReviewPrompt(mode, payload),
  parse: (mode, aiText) => parseDomainReview(mode, aiText), // { result, ok }
  partKinds: ['json'],
};
