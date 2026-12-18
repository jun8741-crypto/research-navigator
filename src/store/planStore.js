const KEY = 'plan_db';

export function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { plans: {} };
  } catch {
    return { plans: {} };
  }
}

function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 프로필별 연구계획서 저장
export function savePlan(profileId, plan, now) {
  const db = loadDB();
  db.plans[profileId] = { profileId, plan, updatedAt: now };
  persist(db);
}

export function getPlan(profileId) {
  return loadDB().plans[profileId] || null;
}
