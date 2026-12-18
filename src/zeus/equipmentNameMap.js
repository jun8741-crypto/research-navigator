// 영어 약어 → 한글 정식 장비명 매핑.
// ZEUS(zeus.go.kr, 국가연구시설장비)는 장비를 한글 정식명으로 등록하므로,
// AI가 출력하는 영어 약어(TEM·XRD 등)를 한글명으로 바꿔야 검색 정확도가 오른다.
// 키는 normalize()로 정규화(영숫자만·대문자)한 형태로 저장한다.
const MAP = {
  // 전자·주사 현미경
  TEM: '투과전자현미경',
  HRTEM: '고분해능 투과전자현미경',
  CRYOTEM: '극저온 투과전자현미경',
  STEM: '주사투과전자현미경',
  SEM: '주사전자현미경',
  FESEM: '전계방출 주사전자현미경',
  FIB: '집속이온빔',
  AFM: '원자간력현미경',
  CONFOCAL: '공초점 레이저주사현미경',
  // 회절·분광
  XRD: 'X선 회절분석기',
  XRF: 'X선 형광분석기',
  XPS: 'X선 광전자분광기',
  EDS: '에너지분산형 분광분석기',
  EDX: '에너지분산형 분광분석기',
  EELS: '전자에너지손실분광기',
  FTIR: '푸리에변환 적외선분광기',
  RAMAN: '라만분광기',
  UVVIS: '자외선가시선 분광광도계',
  NMR: '핵자기공명분광기',
  PL: '광발광분광기',
  EBSD: '후방산란전자회절',
  // 질량·크로마토그래피
  ICPMS: '유도결합플라즈마 질량분석기',
  ICPOES: '유도결합플라즈마 발광분광분석기',
  ICPAES: '유도결합플라즈마 발광분광분석기',
  HPLC: '고성능 액체크로마토그래피',
  GC: '가스크로마토그래피',
  GCMS: '가스크로마토그래피 질량분석기',
  LCMS: '액체크로마토그래피 질량분석기',
  // 열·표면·입도
  DSC: '시차주사열량계',
  TGA: '열중량분석기',
  DLS: '동적광산란기',
  BET: '비표면적측정기',
  SAXS: '소각 X선 산란장치',
  WAXS: '광각 X선 산란장치',
  // 자성
  SQUID: '초전도양자간섭소자 자력계',
  VSM: '진동시료형 자력계',
  // 박막·공정
  ELECTROSPINNING: '전기방사',
  CVD: '화학기상증착장치',
  PVD: '물리기상증착장치',
  ALD: '원자층증착장치',
};

// 영숫자만 남기고 대문자화(하이픈·공백·점·괄호 제거). 한글은 모두 제거되어 매핑 미스로 떨어진다.
export function normalizeEquipKey(token) {
  return String(token ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

// 토큰을 한글 정식 장비명으로 매핑. 매핑에 없거나 한글/빈 입력이면 null.
export function mapEquipNameToKorean(token) {
  const key = normalizeEquipKey(token);
  if (!key) return null;
  return MAP[key] ?? null;
}
