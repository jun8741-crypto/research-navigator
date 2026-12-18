// paper 에이전트: 프로필·아이디어·실험설계·장비 → 연구 제안서 초안(9섹션).
import { buildPaperPromptParts, PAPER_PART_KINDS } from '../ai/buildPaperPrompt.js';
import { parsePaperResponse } from '../m6/parsePaperResponse.js';
import { savePaper } from '../store/paperStore.js';

export const paperAgent = {
  id: 'paper', label: '논문 초안', icon: '📝',
  role: '프로필·아이디어·실험설계·장비 → 연구 제안서 초안(9섹션)',
  systemPrompt: '당신은 한국어 학술 문어체로 연구 제안서 초안을 작성하는 논문 코치입니다. 실재하는 문헌만 인용하고, 수치·출처를 지어내지 않습니다.',
  enabled: false, // M6 비활성화(2026-06-11 피벗) — 코드·테스트는 보존, 흐름·nav에서 제외
  dependsOn: ['profile', 'idea', 'design', 'equipment'], // zeus 제외(지도 view)
  buildPrompt: (input) => buildPaperPromptParts(input),   // 9섹션 프롬프트 배열
  parse: (aiTexts) => parsePaperResponse(aiTexts),        // { paper, ok }
  persist: (profileId, output) => savePaper(profileId, output.paper, Date.now()),
  partKinds: PAPER_PART_KINDS, // ['prose'×7, 'json'×2]
  gate: 'confirm',
};
