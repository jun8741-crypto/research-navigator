// 로컬 개발(`vercel dev`)에서 앱 키 게이트를 면제할지 판정한다.
// generate·scholar 두 진입점이 같은 규칙을 써야 하므로 한 곳에 둔다.
// (Vercel은 api/ 아래 `_` 접두 파일을 엔드포인트로 노출하지 않는다.)
//
// 환경을 추론하지 않는 이유 — 실측(2026-07-29):
//   `vercel dev`는 함수 런타임에 VERCEL_ENV·VERCEL·NODE_ENV·VERCEL_URL을 하나도
//   주입하지 않는다(전부 undefined). 문서상 development여야 하지만 실제로는 아니다.
// 요청 Host로 판단하지 않는 이유:
//   Host 헤더는 클라이언트가 위조할 수 있어 보안 게이트의 근거로 쓸 수 없다.
//
// 그래서 로컬에만 존재하는 변수 하나로 명시한다. Vercel 프로젝트 환경변수에는 넣지
// 않으므로 배포에서는 항상 꺼진다.
//
// ⚠️ 이 변수는 .env / .env.local 파일로는 전달되지 않는다(실측). `vercel dev`가
// 링크된 프로젝트의 환경변수를 끌어와 로컬 파일을 덮기 때문이다. 프로세스 환경변수로
// 줘야 함수 런타임까지 도달한다 → `npm run dev`(package.json)가 그 일을 한다.
export function localDevExempt() {
  return process.env.LOCAL_DEV === '1';
}
