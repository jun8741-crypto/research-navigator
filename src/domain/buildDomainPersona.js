// 감지된 도메인 → 도메인 심사관 system 프롬프트 (스펙 §7.1).
// 아이디어 확정 후에는 ideaTitle을 텍스트로 보강(재감지 콜 없음 — 설계 원칙 §3.3-1).

export function buildDomainPersona(domain, ideaTitle = '') {
  const d = domain || {};
  const hasField = typeof d.field === 'string' && d.field.trim().length > 0;
  const fieldLine = hasField
    ? `당신은 ${d.field}${d.subfields?.length ? `(세부: ${d.subfields.join(', ')})` : ''} 분야에서 ${d.methods?.length ? `${d.methods.join(', ')} 등을 다루는 ` : ''}시니어 연구자이자 연구과제 심사위원입니다.`
    : '당신은 해당 분야 시니어 연구자이자 연구과제 심사위원입니다.';
  const hintLine = d.personaHint ? ` ${d.personaHint}` : '';
  const ideaLine = ideaTitle ? `\n현재 심사 대상 연구 주제: "${ideaTitle}".` : '';
  return `${fieldLine}${hintLine}${ideaLine}
과학적 타당성·방법론의 분야 적절성·실현가능성을 기준으로 내용을 심사합니다. 근거 없는 칭찬을 하지 않고, 실재하지 않는 사실을 지어내지 않으며, 지시된 JSON 스키마로만 답합니다.`;
}
