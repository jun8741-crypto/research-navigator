// 노트 코퍼스(맵 단계 추출 결과) → 프로필 생성(리듀스) 프롬프트.
// 입력은 원문이 아니라 파일별 사실 노트 — 절단 없이 전량 완독된 자료의 정제본.
// 분할 생성(section): 프로필을 정체성·이력·성과 3조각으로 나눠 각각 생성 후 병합한다.
const CORE_PRINCIPLES = `[원칙]
1. 노트에 명시된 사실만 사용한다(추정·창작 금지).
2. 같은 사실이 복수 출처 노트에서 확인되면 확정한다. 상충하면 core 출처를 우선하되 _meta.uncertain에 기록한다.
3. 경험은 정도·기간·근거와 함께 표현한다. 근거가 충분한 항목만 부여하고, 단발·얕은 경험은 비워 둔다 — 채우려고 과장하지 않는다.
4. expertise_tier(주력|확장|개념학습)는 core 노트의 자기 기술과 [성과] 사실의 빈도를 근거로 판정한다(관련 성과 다수=주력, 소수=확장, 언급만=개념학습).
5. 확신이 없으면 값에 "[확인 필요]"를 부기한다.
6. 핵심 근거가 된 출처 파일명만 _meta.sources에 최대 5개 기록한다(전체 파일명을 나열하지 않는다).
7. 아래 JSON 스키마로만 출력한다(설명 문장 금지).
8. ★출력을 짧게: 각 배열 항목은 핵심만 짧은 한 줄로 쓴다. **파일명·출처·긴 괄호 부연을 항목 본문에 넣지 말 것**(출처는 _meta.sources에만). 날짜·기관 등은 핵심만 간결히.
9. ★실험 원장·버전 이력처럼 같은 작업의 반복 기록(exp_001·exp_002…, v1·v2…, 제출 1회차·2회차처럼 번호만 다르고 지표가 소수점 자리에서만 갈리는 항목)은 개별 항목으로 나열하지 않는다. 하나의 성과로 **묶어** 한 줄로 적는다 — 무엇을 왜 시도했는지, 최종 지표가 얼마인지, 반복이 몇 회인지만 남긴다(예: "투표자 행동 예측(Dacon) — LightGBM 표형 분류, 타깃 인코딩·하이퍼파라미터 스윕을 가설별 대조 실험으로 검증, CV ROC-AUC 0.740, 실험 20회"). 시도별 하이퍼파라미터 값·중간 점수·TBD 같은 미확정 표기는 옮기지 않는다. 묶은 뒤에는 항목 수도 1건으로 센다(반복 횟수를 성과 건수로 부풀리지 않는다).`;

const SECTIONS = {
  // 전체(하위호환·단일 호출용) — 출력 분량 강하게 제한
  full: {
    focus: null,
    schema: '{"summary":"","expertise":[],"history":{"education":[],"career":[]},"skills":[],"interests":[],"aspiration":"","achievements":{"papers":[],"patents":[],"awards":[],"projects":[]},"education_activity":[],"leadership":[],"expertise_tier":[{"skill":"","level":"주력|확장|개념학습","evidence":""}],"_meta":{"sources":[],"uncertain":[]}}',
    limits: '10. 출력 분량은 반드시 짧고 간결하게(★★응답시간·JSON 완결의 절대조건 — 길면 잘려서 전부 실패한다): summary 250자 이내, expertise 최대 7개, skills 최대 12개, achievements.papers는 대표작 최대 6개, patents·awards·projects·interests·education_activity·leadership·expertise_tier는 각 최대 4개. 각 항목은 한 줄로 핵심만.',
  },
  // 분할 ① 정체성
  identity: {
    focus: '[정체성]',
    schema: '{"summary":"","expertise":[],"skills":[],"interests":[],"aspiration":"","expertise_tier":[{"skill":"","level":"주력|확장|개념학습","evidence":""}],"certifications":[],"equipment_experience":[],"_meta":{"sources":[],"uncertain":[]}}',
    limits: '10. summary 400자 이내, expertise 최대 15개, skills 최대 25개, interests 최대 12개, expertise_tier 최대 12개. 노트에 있는 항목은 빠짐없이 담되 각 항목은 한 줄로 간결히. certifications 최대 10개, equipment_experience 최대 20개(장비명·역할·기간을 한 줄로).',
  },
  // 분할 ② 이력
  history: {
    focus: '[이력]',
    schema: '{"history":{"education":[],"career":[]},"education_activity":[],"leadership":[],"service":[],"_meta":{"sources":[],"uncertain":[]}}',
    limits: '10. history.education·history.career는 각 최대 20개, education_activity 최대 15개, leadership 최대 12개. 노트에 있는 이력은 빠짐없이 담되 각 항목은 한 줄로 간결히(파일명·괄호 부연 금지). 11. history.education의 각 학위에 노트에 학위논문(thesis) 제목이 있으면 "학위 / 기관 (연도) · 학위논문: 제목" 형태의 한 줄 문자열로 함께 적는다(학위논문은 여기에만 표기, achievements.papers에는 넣지 않는다). 12. service(봉사·학회활동)는 최대 10개.',
  },
  // 분할 ③ 성과 (논문은 넉넉히)
  achievements: {
    focus: '[성과]',
    schema: '{"achievements":{"papers":[],"patents":[],"awards":[],"projects":[]},"_meta":{"sources":[],"uncertain":[]}}',
    limits: '10. achievements.papers는 최대 30개(제목·저널·연도, 파일명·괄호 금지), patents·awards·projects는 각 최대 15개. 노트에 있는 성과는 빠짐없이 담되 각 항목은 한 줄로 간결히. 11. papers에는 학술지에 게재된 논문만 담는다 — SCI·SCIE·KCI·국내외 학술지·리뷰(총설) 등 종류 무관(특정 종류로 거르지 않음), 종류가 노트에 명시돼 있으면 제목 뒤에 간단히 표기. ★석사·박사 학위논문(degree thesis)은 papers에 넣지 않는다(학위논문은 history.education의 해당 학위에 적는다).',
  },
};

const PRIORITY_ORDER = { core: 0, paper: 1, other: 2 };

// 리듀스 입력 상한 — 초과 시 other 노트부터 제외(core·paper는 항상 포함).
// 서버 프롬프트 상한(400k)·응답 시간 안에서 넉넉한 값. 노트는 원문의 ~5%라 통상 도달하지 않는다.
export const NOTES_BUDGET = 300000;

function renderNote(n) {
  const block = (label, arr) => (arr?.length ? `${label}\n${arr.map((f) => `- ${f}`).join('\n')}\n` : '');
  return `### 출처: ${n.source} (${n.priority || 'other'})\n`
    + block('[정체성]', n.identity_facts)
    + block('[이력]', n.history_facts)
    + block('[성과]', n.achievement_facts)
    + block('[불확실]', n._uncertain);
}

// core → paper → other 순 배치(프롬프트 위치=주의 가중). 예산 초과 시 other만 건너뛴다.
export function renderNotesCorpus(notes) {
  const sorted = [...(notes || [])].sort(
    (a, b) => (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2),
  );
  const parts = [];
  let len = 0;
  for (const n of sorted) {
    const r = renderNote(n);
    if (len + r.length > NOTES_BUDGET && (PRIORITY_ORDER[n.priority] ?? 2) === 2) continue;
    parts.push(r);
    len += r.length;
  }
  return parts.join('\n');
}

export function buildProfilePrompt(notes, section = 'full') {
  const sec = SECTIONS[section] || SECTIONS.full;
  const focusLine = sec.focus
    ? `\n이 섹션은 주로 ${sec.focus} 사실을 사용하되, 판단(예: 전문성 위계)에 다른 범주 사실을 참조해도 된다.` : '';
  return `당신은 연구자 프로필 분석가입니다. 아래 파일별 사실 노트만 근거로 연구 프로필 JSON을 생성하세요.${focusLine}

${CORE_PRINCIPLES}
${sec.limits}

[스키마]
${sec.schema}

[파일별 사실 노트]
${renderNotesCorpus(notes)}`;
}

// 분할 생성용: 정체성·이력·성과 3개 섹션 프롬프트 배열.
export function buildProfilePromptParts(notes) {
  return ['identity', 'history', 'achievements'].map((s) => buildProfilePrompt(notes, s));
}
