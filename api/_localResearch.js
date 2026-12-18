import fs from 'node:fs/promises';
import path from 'node:path';

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

// 연구 산출물은 로컬 개발 환경에서만 열람한다. LOCAL_DEV 하나만으로는
// 기존 AI API의 개발 편의 설정과 혼동될 수 있으므로 별도 명시 플래그를 요구한다.
export function localResearchDashboardEnabled() {
  return process.env.LOCAL_DEV === '1'
    && process.env.LOCAL_RESEARCH_DASHBOARD === '1'
    && !process.env.VERCEL
    && !process.env.VERCEL_ENV;
}

export async function trustedRunsRoot() {
  const configured = process.env.RESEARCH_NAVIGATOR_RUNS_DIR
    || path.resolve(process.cwd(), '..', '.research-navigator', 'runs');
  return fs.realpath(configured);
}

export async function resolveRunDirectory(root, runId) {
  if (!RUN_ID.test(runId)) return null;
  try {
    const directory = await fs.realpath(path.join(root, runId));
    const stat = await fs.stat(directory);
    return stat.isDirectory() && directory.startsWith(`${root}${path.sep}`) ? directory : null;
  } catch { return null; }
}

export async function resolveArtifactPath(runDir, relativePath) {
  const candidate = path.resolve(runDir, relativePath);
  if (!candidate.startsWith(`${runDir}${path.sep}`)) return null;
  try {
    const resolved = await fs.realpath(candidate);
    const stat = await fs.stat(resolved);
    return stat.isFile() && resolved.startsWith(`${runDir}${path.sep}`) ? resolved : null;
  } catch { return null; }
}
