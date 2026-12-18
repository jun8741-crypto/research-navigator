const KEY = 'paper_db';

export function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { papers: {} };
  } catch {
    return { papers: {} };
  }
}

function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 프로필별 논문 초안 저장
export function savePaper(profileId, paper, now) {
  const db = loadDB();
  db.papers[profileId] = { profileId, paper, updatedAt: now };
  persist(db);
}

export function getPaper(profileId) {
  return loadDB().papers[profileId] || null;
}
