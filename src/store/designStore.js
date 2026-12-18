const KEY = 'design_db';

// localStorage 또는 메모리 저장소에서 DB 로드
export function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { designs: {} };
  } catch {
    return { designs: {} };
  }
}

// DB를 localStorage에 저장
function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 프로필별 연구설계 저장 (현재 선택 아이디어의 설계)
export function saveDesign(profileId, ideaTitle, design, now) {
  const db = loadDB();
  db.designs[profileId] = { profileId, ideaTitle, design, updatedAt: now };
  persist(db);
}

export function getDesign(profileId) {
  return loadDB().designs[profileId] || null;
}
