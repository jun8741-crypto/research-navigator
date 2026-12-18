const KEY = 'equipment_db';

// localStorage 또는 메모리 저장소에서 DB 로드
export function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { sets: {} };
  } catch {
    return { sets: {} };
  }
}

// DB를 localStorage에 저장
function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 프로필별 장비 세트 저장
export function saveEquipmentSet(profileId, ideaTitle, researchType, equipment, now) {
  const db = loadDB();
  db.sets[profileId] = { profileId, ideaTitle, researchType, equipment, updatedAt: now };
  persist(db);
}

export function getEquipmentSet(profileId) {
  return loadDB().sets[profileId] || null;
}
