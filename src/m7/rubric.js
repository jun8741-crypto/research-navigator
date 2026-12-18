// NRF 개인기초연구 연구계획서 평가지표 — 단일 진실 공급원.
// criteria.key는 reviewSchema·심사 프롬프트가 공유한다. sections는 plan 섹션 키와 매핑.
// 대상 사업유형: 개인기초 창의연구형·우수신진연구(서면 선정평가).
// 배점 출처(2026-06-11 공개 공고 확인): 연구의 창의성(원천성)·도전성·융합성 = 100점 중 50점
//   (NRF 공식 확정 — webzine.nrf.re.kr/magazine/2411·2504). 나머지 50점의 세부 배점은
//   신청요강 별표가 이미지 PDF라 텍스트 확정 불가 → 20/15/10/5로 합리적 추정.
export const RUBRIC = {
  criteria: [
    { key: 'creativity', label: '연구의 창의성·도전성·융합성', maxScore: 50,
      sections: ['necessity', 'objectives'],
      description: '연구주제의 독창성(원천성)·도전성·융합성, 기존 연구와의 차별성과 새로운 문제의식·가설의 타당성. NRF 개인기초 선정평가 최대 비중(50%).' },
    { key: 'objectives', label: '연구목표·내용의 구체성·우수성', maxScore: 20,
      sections: ['objectives', 'necessity'],
      description: '연구목표의 명확성, 연구내용·범위의 구체성과 체계성.' },
    { key: 'method', label: '연구방법·추진전략의 적절성', maxScore: 15,
      sections: ['strategy'],
      description: '연구방법·추진전략·추진체계의 타당성과 목표 달성 가능성.' },
    { key: 'capability', label: '연구자의 연구 수행역량', maxScore: 10,
      sections: ['capability'],
      description: '선행연구·업적에 근거한 연구 수행 역량과 실현 가능성.' },
    { key: 'impact', label: '기대효과·활용방안', maxScore: 5,
      sections: ['impact', 'etc'],
      description: '연구성과의 학술적·사회경제적 파급효과와 활용 가능성.' },
  ],
};

// 루프 종료 기준: total/maxTotal >= targetRatio 또는 iteration >= maxIter.
export const LOOP_CONFIG = { targetRatio: 0.80, maxIter: 3 };

// 평가지표 만점(가중치 합).
export function maxTotal() {
  return RUBRIC.criteria.reduce((s, c) => s + c.maxScore, 0);
}

// 개선 지시를 섹션별로 나눌 때 역방향 매핑이 없으면 모든 섹션이 계획서 전체의 약점을 받는다.
export function criteriaKeysForSection(sectionKey) {
  const key = String(sectionKey ?? '');
  if (!key) return [];
  return RUBRIC.criteria
    .filter(c => Array.isArray(c.sections) && c.sections.includes(key))
    .map(c => c.key);
}

// 권고선과 거부선이 같으면 사소한 초과도 통째로 버려져 같은 약점과 폐기가 반복된다.
export const REVISION_LIMITS = { softRatio: 1.5, hardRatio: 2.0 };
