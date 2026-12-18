// 프로필 → 연구 분야 감지 (스펙 §7.1). 프로필 확정 직후 1콜, profileStore에 캐시.
// keywords_en은 Semantic Scholar 검색용 한→영 브리지(별도 번역 콜 없이 여기서 해결).

export function emptyDomain() {
  return { field: '', subfields: [], methods: [], keywords_en: [], personaHint: '' };
}

export function buildDetectDomainPrompt(profile) {
  const p = profile || {};
  const profileText = JSON.stringify({
    summary: p.summary, expertise: p.expertise, skills: p.skills,
    interests: p.interests, achievements: p.achievements,
  });
  return `당신은 연구 분야 분류 전문가입니다. 아래 연구자 프로필에서 연구 분야를 감지하세요.

[지시]
1. field: 대분야 1개(한국어, 예: 재료과학·의생명공학·전산학).
2. subfields: 세부분야 1~3개(한국어).
3. methods: 핵심 방법론·기법 2~5개(통용 표기 그대로, 예: TEM, electrospinning).
4. keywords_en: 이 연구자의 관심사를 검색할 영어 학술 검색어 2~3개(구체적 조합, 예: "TEM image denoising").
5. personaHint: 이 분야 시니어 심사위원을 묘사하는 한 문장(한국어).
6. 프로필에 근거한 것만 쓴다(추측 금지). 아래 JSON으로만 출력한다(설명 문장 금지).

[스키마]
{"field":"","subfields":[],"methods":[],"keywords_en":[],"personaHint":""}

[프로필]
${profileText}`;
}

function extractJson(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:\w+)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b > a) s = s.slice(a, b + 1);
  return s;
}

function strArray(v) {
  return Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : [];
}

export function parseDomainResponse(text) {
  try {
    const raw = JSON.parse(extractJson(text));
    const domain = {
      field: String(raw.field ?? '').trim(),
      subfields: strArray(raw.subfields),
      methods: strArray(raw.methods),
      keywords_en: strArray(raw.keywords_en),
      personaHint: String(raw.personaHint ?? '').trim(),
    };
    return { domain, ok: domain.field.length > 0 };
  } catch {
    return { domain: emptyDomain(), ok: false };
  }
}
