const KEY = 'idea_db';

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

// 프로필별 아이디어 세트 저장. 기존 selectedIndex는 보존.
export function saveIdeaSet(profileId, ideas, now) {
  const db = loadDB();
  const prev = db.sets[profileId];
  db.sets[profileId] = {
    profileId,
    ideas,
    selectedIndex: prev?.selectedIndex ?? null,
    updatedAt: now
  };
  persist(db);
}

export function getIdeaSet(profileId) {
  return loadDB().sets[profileId] || null;
}

// 선택한 후보 인덱스 저장
export function selectIdea(profileId, index, now) {
  const db = loadDB();
  if (!db.sets[profileId]) return false;
  db.sets[profileId].selectedIndex = index;
  db.sets[profileId].updatedAt = now;
  persist(db);
  return true;
}
