// 로컬 전용: 개발자 PC의 profile.json을 화면에 불러오는 API다.
// 기본값은 꺼짐이다. LOCAL_DEV=1과 LOCAL_RESEARCH_DASHBOARD=1을 함께 주고 Vercel 밖에서 돌릴 때만 응답한다.
import fs from 'node:fs/promises';
import path from 'node:path';
import { localResearchDashboardEnabled } from './_localResearch.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!localResearchDashboardEnabled()) return res.status(404).json({ error:'not found' });
  if (req.method !== 'GET') return res.status(405).json({ error:'method not allowed' });

  const configuredPath = process.env.LOCAL_PROFILE_PATH || path.resolve(process.cwd(), '..', 'profile.json');
  let profilePath;
  let stat;
  try {
    profilePath = await fs.realpath(configuredPath);
    stat = await fs.stat(profilePath);
  } catch { return res.status(404).json({ error:'profile not found' }); }
  if (!stat.isFile()) return res.status(404).json({ error:'profile not found' });

  const updatedAt = stat.mtime.toISOString();
  if (req.query?.probe) return res.status(200).json({ available:true, path:profilePath, size:stat.size, updatedAt });

  let text;
  try { text = await fs.readFile(profilePath, 'utf8'); }
  catch { return res.status(404).json({ error:'profile not found' }); }
  try { return res.status(200).json({ path:profilePath, updatedAt, profile:JSON.parse(text) }); }
  catch { return res.status(422).json({ error:'profile.json을 JSON으로 읽을 수 없습니다' }); }
}
