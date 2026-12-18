import { detectFileType } from './detect.js';

// File 객체 → 추출 텍스트. 외부 파서는 index.html에서 CDN으로 전역 로드된 것을 사용한다.
export async function extractText(file) {
  const type = detectFileType(file.name);
  switch (type) {
    case 'txt':
    case 'md':   return await file.text();
    case 'pdf':  return await extractPdf(file);
    case 'xlsx': return await extractXlsx(file);
    case 'docx': return await extractDocx(file);
    default:     return ''; // unsupported → 빈 문자열 (호출부에서 '미처리' 표시)
  }
}

async function extractPdf(file) {
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    out += content.items.map(it => it.str).join(' ') + '\n';
  }
  return out;
}

async function extractXlsx(file) {
  const buf = await file.arrayBuffer();
  const wb = window.XLSX.read(buf, { type: 'array' });
  return wb.SheetNames
    .map(n => window.XLSX.utils.sheet_to_csv(wb.Sheets[n]))
    .join('\n');
}

async function extractDocx(file) {
  const buf = await file.arrayBuffer();
  const res = await window.mammoth.extractRawText({ arrayBuffer: buf });
  return res.value || '';
}
