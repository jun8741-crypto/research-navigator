// 오케스트레이터 순수로직 — 실행 순서·게이트·입력 구성·상태 복원.
// 모든 함수는 데이터를 주입받아 결정만 한다(부수효과·localStorage 없음).

// 다음 실행할 에이전트 id. registry 순서대로, enabled이며 status가 'done'이 아닌 첫 단계.
// 모두 done이거나 enabled가 없으면 null.
export function nextAgentId(registry, statuses) {
  for (const agent of registry) {
    if (!agent.enabled) continue;
    if (statuses[agent.id] !== 'done') return agent.id;
  }
  return null;
}

// 게이트가 진행을 막는가: 게이트가 있고 현재 awaiting(사람 결정 대기)이면 true.
export function gateBlocks(agent, statuses) {
  return Boolean(agent.gate) && statuses[agent.id] === 'awaiting';
}

// 에이전트 입력 구성: dependsOn에 따라 dbSnapshot에서 앞 단계 구조화 출력을 읽어 input 구성.
// profile은 의존성이 없고 맵 단계 추출 노트(notes)를 params에서 받는다.
export function buildInput(agent, dbSnapshot, params = {}) {
  const input = { params };
  if (agent.id === 'profile') input.notes = params.notes || [];
  for (const dep of agent.dependsOn) input[dep] = dbSnapshot[dep];
  return input;
}

// store 스냅샷에서 단계별 상태(pending/awaiting/done)를 유도해 복원.
// snapshot 형태: { profile:{confirmed}|null, idea:{hasSet,selected}|null,
//                  design:{exists}|null, equipment:{exists}|null }
export function deriveStatuses(registry, snapshot) {
  const statuses = {};
  for (const agent of registry) statuses[agent.id] = 'pending';

  if (snapshot.profile) statuses.profile = snapshot.profile.confirmed ? 'done' : 'awaiting';

  if (statuses.profile === 'done' && snapshot.idea?.hasSet) {
    statuses.idea = snapshot.idea.selected ? 'done' : 'awaiting';
  }
  if (statuses.idea === 'done' && snapshot.design?.exists) statuses.design = 'done';
  if (statuses.design === 'done' && snapshot.equipment?.exists) statuses.equipment = 'done';

  return statuses;
}
