// 프로필 + 모드/지시 + (선택) 문헌 블록 → 도메인 특화 아이디어 생성 프롬프트
export function buildIdeaPrompt(profile, opts = {}) {
  const { mode = 'initial', directive = '', literatureBlock = '' } = opts;
  const p = profile || {};
  const profileText = JSON.stringify({
    summary: p.summary,
    expertise: p.expertise,
    skills: p.skills,
    interests: p.interests,
    aspiration: p.aspiration,
    achievements: p.achievements,
    expertise_tier: p.expertise_tier
  });

  const modeLine = {
    initial: '프로필 전반에서 폭넓게 후보를 제시한다.',
    narrow: `다음 방향으로 좁혀 재생성한다: "${directive}"`,
    angle: '기존과 다른 관점·분야 교차로 새 후보를 제시한다.'
  }[mode] || '프로필 전반에서 폭넓게 후보를 제시한다.';

  const litSection = literatureBlock ? `\n${literatureBlock}\n` : '';
  const noveltyRule = literatureBlock
    ? '8. novelty에는 위 [관련 최신 문헌]과의 차별점을 구체적으로 쓴다(문헌 번호 인용 가능). 문헌과 중복되는 아이디어는 제외한다.'
    : '8. novelty에는 기존 연구 대비 차별점을 구체적으로 쓴다.';

  return `당신은 연구 주제 발굴 전문가입니다. 아래 연구자 프로필을 근거로 도메인 특화 연구 아이디어 후보 3~5개를 생성하세요.

[원칙]
1. 프로필에 있는 전문분야·역량·지향·실적에 근거한다(없는 역량 가정 금지).
2. 일반론 금지 — 프로필의 전문×지향 교집합을 노리고, 그 이유를 profileFit에 명시한다.
3. feasibility(실행가능성)는 1~5 정수로 정직하게 매긴다(거대 주제 남발 금지).
4. 후보 3~5개는 서로 충분히 다른 방향이어야 한다.
5. ${modeLine}
6. 아래 JSON 스키마로만 출력한다(설명 문장 금지).
7. ★모든 출력 텍스트(title·researchQuestion·significance·profileFit·novelty)는 반드시 한국어로 쓴다(자료가 영어라도 한국어로 작성). 전문용어 약어는 병기 가능.
${noveltyRule}

[좋은 예시]
{"title":"저온 용액공정 유기 반도체 박막의 결함 밀도 저감 프로토콜","researchQuestion":"첨가제 농도와 어닐링 온도를 조절하면 저온 용액공정 유기 반도체 박막의 트랩 밀도를 어느 수준까지 낮출 수 있는가?","significance":"유연 기판에 쓸 수 있는 저온 공정에서 박막 품질 한계를 완화해 소자 적용 범위를 넓힌다","feasibility":4,"profileFit":"프로필의 박막 합성·분광 분석 경험과 머신러닝 학습 이력이 직접 결합되는 주제","novelty":"기존 문헌은 고온 어닐링 조건이 다수 — 본 후보는 저온 공정과 첨가제 조합에 특화"}

[출력 전 자기검증]
- 각 아이디어의 profileFit이 프로필의 실제 항목을 인용하는가?
- 일반론 문장("~은 중요하다" 류)이 남아 있지 않은가?
- feasibility가 프로필 역량 대비 정직한가?
${litSection}
[스키마]
{"ideas":[{"title":"","researchQuestion":"","significance":"","feasibility":3,"profileFit":"","novelty":""}]}

[프로필]
${profileText}`;
}
