// 실험설계 + 프로필 + 모드 → 장비 추천 프롬프트
export function buildEquipmentPrompt(design, profile, opts = {}) {
  const { mode = 'full', target = '', existingEquipment = null, zeusTypes = [] } = opts;
  const designText = JSON.stringify(design || {});
  const profileText = JSON.stringify(profile ? {
    summary: profile.summary, expertise: profile.expertise, skills: profile.skills
  } : {});

  const altBlock = mode === 'alternative'
    ? `\n[대안 요청]\n"${target}" 장비의 대안·접근 용이한 장비를 제안한다.\n기존 장비 목록: ${JSON.stringify(existingEquipment || [])}\n`
    : '';

  // ZEUS 표준분류 목록(479유형). 줄당 하나로 나열한다 — ' · '로 이어붙였더니
  // 항목 경계가 흐릿해 모델이 목록 밖 이름을 지어냈다(2026-08-02 실측:
  // 4개 중 3개가 '마이크로밸런스'·'초음파세척기'처럼 카탈로그에 없는 값).
  const zeusBlock = zeusTypes.length
    ? `\n[ZEUS 표준분류] — 아래 목록의 문자열만 zeusType에 쓸 수 있다\n${zeusTypes.map((t) => `- ${t}`).join('\n')}\n`
    : '';

  return `당신은 연구 장비 추천 전문가입니다. 아래 실험설계와 프로필을 근거로 필요한 장비 목록을 추천하세요.

[원칙]
1. ★단계별 도출: 실험설계 protocol의 각 단계마다 "무엇을 만들고/측정하는가 → 어떤 기법·장비가 필요한가"를 먼저 판단하고, 그 매핑에서만 장비를 도출한다. 각 장비의 requiredBy에 요구하는 설계 단계를 명시한다 — requiredBy를 채울 수 없는 장비는 목록에 넣지 않는다.
2. name은 ZEUS(국가연구시설장비) 검색·국제 통용을 위해 영어 약어를 우선으로 쓴다(예: TEM, SEM, XRD, XPS). 한글 풀네임은 괄호 병기.
3. researchType에 맞게 category를 구성한다 — experimental: synthesis(합성)→analysis(분석), computational: software·compute, theoretical: 최소, review: other.
4. 실험형은 합성 장비 → 분석 장비 순으로 정리한다.
5. priority를 정직하게 나눈다 — essential(없으면 이 연구 수행 불가)과 supporting(교차검증·전처리·보조). essential 남발 금지.
6. 아래 JSON 스키마로만 출력한다(설명 문장 금지).
7. ★구체화: purpose(이 연구에서 무엇을 측정·분석하는지), spec(권장 사양·핵심 파라미터), alternative(접근이 어려울 때의 대안)를 모두 채운다.
8. ★출력 텍스트(purpose·step·spec·alternative·requiredBy)는 한국어로 쓴다. name만 영어 약어(TEM·XRD 등) 유지.
9. ★zeusType: 위 [ZEUS 표준분류] 목록에 있는 문자열 하나를 글자 그대로 복사한다. 괄호 병기·축약·번역·수정을 하지 않는다 — 원칙 2의 "한글 풀네임 괄호 병기"는 name에만 적용되며 zeusType에는 절대 적용하지 않는다(예: 목록에 "투과전자현미경"이 있으면 "투과전자현미경(TEM)"이 아니라 "투과전자현미경"이라고 쓴다).
10. ★먼저 목록을 끝까지 훑어 해당 유형을 찾는다. 목록에는 소프트웨어·연산서버·건조기·저울 같은 범용 항목도 들어 있으니 "이건 없을 것"이라고 미리 단정하지 말고 반드시 확인한다. 장비명이 달라도 같은 기능이면 그 유형을 쓴다(예: 마이크로밸런스→전자식저울, 초음파 균질기→균질기, 분석 스크립트→계측/분석소프트웨어). 목록을 다 보고도 정말 없을 때만 빈 문자열 ""을 쓴다 — 그때는 비슷한 이름을 지어내지 말고 반드시 빈 문자열이어야 한다.
${altBlock}
${zeusBlock}
[스키마]
{"researchType":"experimental|theoretical|computational|review","equipment":[{"name":"","category":"synthesis|analysis|software|compute|other","purpose":"","step":"","spec":"","alternative":"","requiredBy":"","priority":"essential|supporting","zeusType":""}]}

[실험설계]
${designText}

[프로필]
${profileText}`;
}
