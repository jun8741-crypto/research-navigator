export function buildZeusTypeList(catalog) {
  const byType = catalog && typeof catalog === 'object'
    && catalog.byType && typeof catalog.byType === 'object'
    ? catalog.byType
    : {};
  const types = Object.keys(byType).sort((a, b) => a.localeCompare(b, 'ko'));

  return [
    '# ZEUS 표준분류 유형 목록',
    '',
    `이 문서는 CLI가 장비별 ZEUS 표준분류를 선택할 때 사용하는 ${types.length}개 유형 목록입니다.`,
    '아래 규칙과 유형 목록을 장비 추천 CLI 프롬프트에 그대로 붙여 넣으세요.',
    '',
    '## 선택 규칙',
    '',
    '1. zeusType에는 아래 목록에 있는 문자열을 글자 그대로 복사한다. 괄호 병기·축약·번역·수정은 금지한다.',
    '2. 먼저 목록을 끝까지 훑는다. 소프트웨어·연산서버·건조기·저울 같은 범용 항목도 목록에 있으므로 “이건 없을 것”이라고 미리 단정하지 않는다.',
    '3. 장비명이 달라도 같은 기능이면 그 유형을 쓴다. 예: 마이크로밸런스 → 전자식저울, 초음파 균질기 → 균질기, 분석 스크립트 → 계측/분석소프트웨어.',
    '4. 목록을 다 보고도 정말 없을 때만 빈 문자열로 둔다. 그때 비슷한 이름을 지어내지 않는다.',
    '',
    `## 유형 목록 (${types.length}개)`,
    '',
    ...types.map(type => `- ${type}`),
    '',
  ].join('\n');
}
