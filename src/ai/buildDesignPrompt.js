// 선택 아이디어 + 프로필 + 모드 → 연구설계 생성 프롬프트
export function buildDesignPrompt(idea, profile, opts = {}) {
  const { mode = 'full', section = '', directive = '', existingDesign = null } = opts;
  const ideaText = JSON.stringify(idea || {});
  const profileText = JSON.stringify(profile ? {
    summary: profile.summary, expertise: profile.expertise,
    skills: profile.skills, aspiration: profile.aspiration
  } : {});

  const refineBlock = mode === 'refine'
    ? `\n[보완 요청]\n기존 설계의 "${section}" 섹션을 다음 지시대로 개선한다: "${directive}"\n기존 설계: ${JSON.stringify(existingDesign || {})}\n`
    : '';

  return `당신은 연구방법론 설계 전문가입니다. 아래 선택된 연구 아이디어와 연구자 프로필을 근거로 연구설계를 생성하세요.

[원칙]
1. 아이디어(연구질문)와 프로필 역량에 근거한다(없는 자원·역량 가정 금지).
2. analysis·protocol이 연구질문(RQ)을 실제로 검증하는지 정합성을 지킨다.
3. 아이디어 성격으로 researchType을 판단한다: experimental / theoretical / computational / review.
4. researchType에 맞게 protocol을 구성한다 — 실험형은 steps·controls·metrics·validationAnchor 풍부, 비실험형은 해당 형태로(맞지 않는 필드는 비운다).
5. 과도한 표본·장비·기간을 가정하지 않는다(실현가능·정직).
6. 아래 JSON 스키마로만 출력한다(설명 문장 금지).
7. ★모든 출력 텍스트는 반드시 한국어로 쓴다(자료가 영어라도 한국어로 작성). 전문용어 약어는 병기 가능.

[좋은 예시]
{"researchType":"experimental","hypotheses":["첨가제를 넣은 저온 공정 박막은 무첨가 박막 대비 트랩 밀도가 유의하게 낮다"],"method":{"design":"첨가제 농도 4수준 × 어닐링 온도 3수준 요인 설계","sample":"유기 반도체 박막 시편 60매","dataCollection":"PL 스펙트럼·XRD 패턴 측정","analysis":"트랩 밀도·PL 수명 정량 비교(two-way ANOVA)","ethics":"해당 없음"},"protocol":{"steps":["시편 제작","열처리","분광 측정","정량 평가"],"controls":"무첨가 박막","metrics":"트랩 밀도, PL 수명","validationAnchor":"기존 고온 어닐링 공정 대비"}}

[출력 전 자기검증]
- protocol의 각 단계가 연구질문(RQ) 검증에 실제로 기여하는가?
- 프로필에 없는 자원·역량을 가정한 단계가 있는가?
- analysis가 metrics와 논리적으로 연결되는가?
${refineBlock}
[스키마]
{"researchType":"experimental|theoretical|computational|review","hypotheses":[],"method":{"design":"","sample":"","dataCollection":"","analysis":"","ethics":""},"protocol":{"steps":[],"controls":"","metrics":"","validationAnchor":""}}

[선택 아이디어]
${ideaText}

[프로필]
${profileText}`;
}
