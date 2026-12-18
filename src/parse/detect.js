// 파일명 확장자로 형식을 판별한다 (대소문자 무시)
const EXT_MAP = { pdf: 'pdf', xlsx: 'xlsx', xls: 'xlsx', docx: 'docx', txt: 'txt', md: 'md' };

export function detectFileType(filename) {
  const parts = String(filename).split('.');
  if (parts.length < 2) return 'unsupported';
  const ext = parts.pop().toLowerCase();
  return EXT_MAP[ext] || 'unsupported';
}
