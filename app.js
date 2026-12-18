// UI 와이어링 — 사이드바·단계전환·오케스트레이터 구동·파일토글.
// 순수로직(에이전트·오케스트레이터)은 src/에 분리, 이 파일은 UI 전용.
import { detectFileType } from './src/parse/detect.js';
import { extractText } from './src/parse/extractText.js';
import { registry, byId } from './src/agents/registry.js';
import { policyFor } from './src/ai/modelPolicy.js';
import { nextAgentId, gateBlocks, buildInput } from './src/orchestrator.js';
import { reviewAgent } from './src/agents/reviewAgent.js';
import { reviseAgent } from './src/agents/reviseAgent.js';
import { decideRevision, scoreTrend } from './src/m7/reviewLoop.js';
import { mergeReviews, labeledWeaknesses } from './src/m7/mergeReviews.js';
import { LOOP_CONFIG, RUBRIC } from './src/m7/rubric.js';
import { acceptRevision, softLimit } from './src/m7/acceptRevision.js';
import { pickBestVersion } from './src/m7/pickBestVersion.js';
import { saveReviewHistory, getReviewHistory, reviewFromHistoryRecord } from './src/store/reviewStore.js';
import { getActive, saveProfile, loadDB } from './src/store/profileStore.js';
import { toLabel } from './src/profile/toLabel.js';
import { buildProfileInventory } from './src/profile/profileInventory.js';
import { getIdeaSet, saveIdeaSet, selectIdea } from './src/store/ideaStore.js';
import { getDesign, saveDesign } from './src/store/designStore.js';
import { getEquipmentSet, saveEquipmentSet } from './src/store/equipmentStore.js';
import { getPaper } from './src/store/paperStore.js';
import { getPlan, savePlan } from './src/store/planStore.js';
import { zeusSearchUrl } from './src/zeus/zeusSearchUrl.js';
import { classifyDocs } from './src/profileMap/classifyDocs.js';
import { extractNotes } from './src/profileMap/extractNotes.js';
import { importProfile } from './src/profile/importProfile.js';
import { buildDetectDomainPrompt, parseDomainResponse } from './src/domain/detectDomain.js';
import { buildDomainPersona } from './src/domain/buildDomainPersona.js';
import { buildLiteratureBlock } from './src/scholar/searchLiterature.js';
import { domainReviewAgent } from './src/agents/domainReviewAgent.js';
import { CATALOG } from './src/zeusCatalog/catalog.data.js';
import { lookupEquipment } from './src/zeusCatalog/lookupEquipment.js';
import { buildEquipmentBlock } from './src/zeusCatalog/buildEquipmentBlock.js';
import { coordsOf } from './src/zeus/sidoCoords.js';
import { buildEquipmentPrompt } from './src/ai/buildEquipmentPrompt.js';
import { FINISH_MARK, splitFinishNotice, isTruncated } from './src/ai/streamProtocol.js';
import { createUsageStore, formatUsageSummary } from './src/ai/usageStore.js';
import { parseEquipmentResponse } from './src/equipment/parseEquipmentResponse.js';
import { createAppKeyFetch } from './src/net/appKeyFetch.js';
import { summarizeFailures } from './src/profileMap/summarizeFailures.js';
import { detectRunArtifact } from './src/adapters/detectRunArtifact.js';
import { fromRunIdea } from './src/adapters/fromRunIdea.js';
import { fromRunDesign } from './src/adapters/fromRunDesign.js';
import { fromRunPlan } from './src/adapters/fromRunPlan.js';
import { fromRunReview } from './src/adapters/fromRunReview.js';
import { fromRunEquipment } from './src/adapters/fromRunEquipment.js';

// ── 공통 유틸 ──────────────────────────────────────
// HTML 특수문자 이스케이프 (innerHTML에 외부 입력 삽입 시 XSS 방지)
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const $ = id => document.getElementById(id);

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ── 런타임 상태 ────────────────────────────────────
let files = [];                          // { file, type }
let filesOpen = true;                    // 파일 리스트 전체 토글 상태(접힘/펼침)
let lastExtractFailures = [];            // 직전 collectNotes에서 추출 실패한 파일 — 완료 메시지에 경고 표기
const parsedCache = new Map();           // 파일명 → 추출 텍스트(토글 lazy 파싱 캐시)
let statuses = {};                       // 에이전트별 상태
const STATUS_ICON = { pending: '⚪', running: '🟡', awaiting: '🔵', done: '✅', error: '🔴' };
const STATUS_EL = { profile: 'status', idea: 'ideaStatus', design: 'designStatus', equipment: 'equipStatus', paper: 'paperStatus', plan: 'planStatus' };
let activeStage = 'profile';

// store 스냅샷 — 오케스트레이터 입력 구성용(구조화 객체 전달)
function dbSnapshot() {
  const active = getActive();
  const pid = active?.id;
  const ideaSet = pid ? getIdeaSet(pid) : null;
  const selectedIdea = ideaSet && ideaSet.selectedIndex != null ? ideaSet.ideas[ideaSet.selectedIndex] : null;
  const designRec = pid ? getDesign(pid) : null;
  const equipRec = pid ? getEquipmentSet(pid) : null;
  return {
    profile: active?.confirmed ? active.profile : (active?.profile || null),
    idea: selectedIdea,
    design: designRec?.design || null,
    equipment: equipRec || null,
  };
}

// ── 사이드바 + 단계 전환 ───────────────────────────
function renderNav() {
  const nav = $('nav');
  nav.innerHTML = '';
  registry.filter(a => a.enabled).forEach((agent, idx) => {
    const st = statuses[agent.id] || 'pending';
    // 도달 가능: 이미 진행/완료된 단계, 다음 차례 단계, 또는 의존 단계가 모두 done인 단계
    // (zeus 정지 후 논문 초안·연구계획서를 각각 독립적으로 선택할 수 있게 — 둘은 같은 입력의 선택적 산출물)
    const depsReady = (agent.dependsOn || []).every(d => statuses[d] === 'done');
    const reachable = agent.enabled && (st !== 'pending' || nextAgentId(registry, statuses) === agent.id || depsReady);
    const div = document.createElement('div');
    div.className = `nav-item${activeStage === agent.id ? ' active' : ''}${reachable ? '' : ' disabled'}`;
    div.innerHTML = `<span class="step-num">${String(idx + 1).padStart(2, '0')}</span><span class="step-label">${esc(agent.label)}</span><span class="badge ${st}">${STATUS_ICON[st]}</span>`;
    if (reachable) div.onclick = () => showStage(agent.id);
    nav.appendChild(div);
  });
}

function showStage(id) {
  activeStage = id;
  for (const agent of registry) {
    const el = $(`stage-${agent.id}`);
    if (el) el.hidden = (agent.id !== id);
  }
  renderNav();
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); // 단계 전환 시 즉시 상단으로(html scroll-behavior:smooth 무시 — 아래에서 올라오는 애니메이션 방지)
  if (id === 'zeus') renderZeus(); // view 단계: 진입 시 렌더
  if (id === 'evaluation') renderEvaluation(); // view 단계: 저장된 심사 결과 렌더
}

function setStatus(id, st) { statuses[id] = st; renderNav(); }

// 새 프로필 생성을 시작할 때 이전 단계 결과를 화면에서 비운다.
// (이전 프로필 데이터는 createProfile이 새 id로 누적 저장하므로 localStorage에 보존됨)
function resetDownstream() {
  $('profileView').hidden = true; $('profileView').innerHTML = '';
  $('ideaList').innerHTML = ''; $('ideaActions').hidden = true;
  $('designView').innerHTML = ''; $('designActions').hidden = true; $('designNext').innerHTML = '';
  $('equipView').innerHTML = ''; $('equipActions').hidden = true; $('equipNext').innerHTML = '';
  $('paperView').innerHTML = '';
  $('planView').innerHTML = '';
  $('evaluationView').innerHTML = '';
  ['ideaStatus', 'designStatus', 'equipStatus', 'paperStatus', 'planStatus', 'evaluationStatus'].forEach(idd => { const e = $(idd); if (e) e.textContent = ''; });
  statuses = { profile: 'pending', idea: 'pending', design: 'pending', equipment: 'pending', zeus: 'pending', paper: 'pending', plan: 'pending', evaluation: 'pending' };
  renderNav();
}

// 특정 단계 이후의 하위 단계만 리셋(pending + 화면 비움). 단계를 다시 선택·생성하면 하위 단계가 자동 재생성된다.
const STAGE_ORDER = ['profile', 'idea', 'design', 'equipment', 'zeus', 'paper', 'plan', 'evaluation'];
function resetFrom(stageId) {
  const i = STAGE_ORDER.indexOf(stageId);
  if (i < 0) return;
  const clear = {
    idea: () => { $('ideaList').innerHTML = ''; $('ideaActions').hidden = true; },
    design: () => { $('designView').innerHTML = ''; $('designActions').hidden = true; $('designNext').innerHTML = ''; },
    equipment: () => { $('equipView').innerHTML = ''; $('equipActions').hidden = true; $('equipNext').innerHTML = ''; },
    paper: () => { $('paperView').innerHTML = ''; },
    plan: () => { $('planView').innerHTML = ''; },
    evaluation: () => { $('evaluationView').innerHTML = ''; const e = $('evaluationStatus'); if (e) e.textContent = ''; },
  };
  for (const id of STAGE_ORDER.slice(i + 1)) {
    statuses[id] = 'pending';
    clear[id]?.();
    const se = STATUS_EL[id] ? $(STATUS_EL[id]) : null;
    if (se) se.textContent = '';
  }
  renderNav();
}

// ── 파일 업로드 + 토글 ─────────────────────────────
function renderFiles() {
  const container = $('fileList');
  container.textContent = '';
  const supported = files.filter(f => f.type !== 'unsupported').length;
  const skipped = files.length - supported;
  if (!files.length) { $('genBtn').disabled = true; $('runAllBtn').disabled = true; return; }

  // 전체 리스트 토글 헤더 — 폴더 업로드 시 길어지는 목록을 한 번에 접는다
  const header = document.createElement('button');
  header.className = 'file-toggle';
  header.style.fontWeight = '600';
  const listWrap = document.createElement('div');
  listWrap.style.paddingLeft = '1.2rem';   // 토글 헤더 아래 파일 행 들여쓰기(시각적 구별)
  listWrap.style.borderLeft = '2px solid var(--line)';
  listWrap.style.marginLeft = '0.3rem';
  const renderHeader = () => {
    header.textContent = `${filesOpen ? '▼' : '▶'} 📎 업로드한 파일 ${files.length}개 ` +
      `(지원 ${supported}${skipped ? ` · 미처리 ${skipped}` : ''})`;
  };
  renderHeader();
  listWrap.hidden = !filesOpen;
  header.onclick = () => { filesOpen = !filesOpen; listWrap.hidden = !filesOpen; renderHeader(); };

  // 처리(지원) 파일을 먼저, 미처리 파일을 뒤로 (안정 정렬로 그룹 내 업로드 순서 유지)
  const sorted = [...files].sort((a, b) =>
    (a.type === 'unsupported' ? 1 : 0) - (b.type === 'unsupported' ? 1 : 0));
  sorted.forEach((f) => {
    const skip = f.type === 'unsupported';
    const row = document.createElement('div');
    row.className = `file${skip ? ' skip' : ''}`;
    if (skip) {
      row.textContent = `⚠️ 미처리 ${f.file.name} (${f.type})`;
    } else {
      const toggle = document.createElement('button');
      toggle.className = 'file-toggle';
      toggle.textContent = '▶';
      const label = document.createElement('span');
      label.textContent = `✅ ${f.file.name} (${f.type})`;
      const body = document.createElement('div');
      body.className = 'file-body';
      body.hidden = true;
      toggle.onclick = () => toggleFileBody(f.file, toggle, body);
      row.append(toggle, label, body);
    }
    listWrap.appendChild(row);
  });

  container.append(header, listWrap);
  $('genBtn').disabled = supported === 0;
  $('runAllBtn').disabled = supported === 0;
}

// 토글 클릭 시 lazy 파싱 → 추출 원문 전체 표시(스크롤 박스). 원문은 textContent로 삽입(XSS 방지).
async function toggleFileBody(file, toggle, body) {
  const open = body.hidden;
  body.hidden = !open;
  toggle.textContent = open ? '▼' : '▶';
  if (!open) return;
  if (!parsedCache.has(file.name)) {
    body.textContent = '파싱 중…';
    try {
      parsedCache.set(file.name, await extractText(file));
    } catch {
      body.textContent = '파싱 실패: 이 파일은 미리보기를 만들 수 없습니다.';
      return;
    }
  }
  const text = parsedCache.get(file.name);
  body.textContent = '';
  const meta = document.createElement('div');
  meta.className = 'file-meta';
  meta.textContent = `${text.length.toLocaleString()}자`;
  const pre = document.createElement('div');
  pre.textContent = text;
  body.append(meta, pre);
}

// 모든 입구를 한곳에서 분류해야 폴더 안 산출물이 자료 문서로 섞여 AI 비용과 정확도를 해치지 않는다.
async function addFiles(list) {
  const docs = [];
  const jsonFiles = [];
  for (const file of list) {
    if (/\.json$/i.test(file.name)) { jsonFiles.push(file); continue; }
    docs.push(file);
  }
  if (docs.length) {
    for (const file of docs) files.push({ file, type: detectFileType(file.name) });
    renderFiles();
  }
  if (!jsonFiles.length) return;

  const artifacts = [];
  for (const file of jsonFiles) {
    let text = '';
    let raw;
    try {
      text = await file.text();
      raw = JSON.parse(text);
    } catch {
      artifacts.push({ file, text, kind: null });
      continue;
    }
    artifacts.push({ file, text, raw, kind: detectRunArtifact(raw) });
  }

  const showImportError = message => {
    const errEl = $('importError');
    errEl.textContent = `⚠️ ${message}`;
    errEl.hidden = false;
    const details = document.querySelector('#stage-profile details');
    if (details) details.open = true;
  };

  // 저장소가 profileId를 키로 쓰므로 파일 배열 순서와 무관하게 프로필 후보를 먼저 모두 적용한다.
  for (const artifact of artifacts.filter(({ kind }) => kind === 'profile' || kind === null)) {
    try {
      applyProfileJson(artifact.text);
    } catch (error) {
      showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
    }
  }

  for (const artifact of artifacts.filter(({ kind }) => kind === 'plan')) {
    try {
      const active = getActive();
      if (!active) {
        showImportError(`${artifact.file.name}: 계획서를 적용하려면 프로필을 먼저 불러오세요.`);
        continue;
      }
      const plan = fromRunPlan(artifact.raw);
      savePlan(active.id, plan, Date.now());
      renderPlan(plan, {});
      setStatus('plan', 'done');
      const statusEl = $('planStatus');
      if (statusEl) statusEl.textContent = '✅ 런 연구계획서를 불러왔습니다.';
    } catch (error) {
      showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
    }
  }

  for (const artifact of artifacts.filter(({ kind }) => kind === 'review')) {
    try {
      const active = getActive();
      if (!active) {
        showImportError(`${artifact.file.name}: 심사 이력을 적용하려면 프로필을 먼저 불러오세요.`);
        continue;
      }
      const history = fromRunReview(artifact.raw);
      saveReviewHistory(active.id, history, Date.now());
      const review = history[history.length - 1] || null;
      renderEvaluation(review, history.map(item => item.total));
      setStatus('evaluation', 'done');
      const statusEl = $('evaluationStatus');
      if (statusEl) statusEl.textContent = '✅ 런 심사 이력을 불러왔습니다.';
    } catch (error) {
      showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
    }
  }

  const ideaArtifacts = artifacts.filter(({ kind }) => kind === 'idea');
  if (ideaArtifacts.length) {
    const active = getActive();
    if (!active) {
      for (const artifact of ideaArtifacts) {
        showImportError(`${artifact.file.name}: 아이디어를 적용하려면 프로필을 먼저 불러오세요.`);
      }
    } else {
      let ideas = [];
      let selectedId = '';
      let imported = false;
      for (const artifact of ideaArtifacts) {
        try {
          const converted = fromRunIdea(artifact.raw);
          // selected.json이 candidates.json을 덮으면 후보가 사라지므로 가장 긴 목록만 저장 대상으로 삼는다.
          if (converted.ideas.length > ideas.length) ideas = converted.ideas;
          if (converted.selectedId) selectedId = converted.selectedId;
          imported = true;
        } catch (error) {
          showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
        }
      }
      if (imported) {
        saveIdeaSet(active.id, ideas, Date.now());
        const selectedIndex = selectedId
          ? ideas.findIndex(idea => String(idea._meta?.id ?? '') === selectedId)
          : -1;
        if (selectedIndex >= 0) selectIdea(active.id, selectedIndex, Date.now());
        renderIdeas(active.id, ideas);
        setStatus('idea', 'done');
        const statusEl = $('ideaStatus');
        if (statusEl) statusEl.textContent = '✅ 런 아이디어를 불러왔습니다.';
      }
    }
  }

  for (const artifact of artifacts.filter(({ kind }) => kind === 'design')) {
    try {
      const active = getActive();
      if (!active) {
        showImportError(`${artifact.file.name}: 실험설계를 적용하려면 프로필을 먼저 불러오세요.`);
        continue;
      }
      const design = fromRunDesign(artifact.raw);
      const ideaSet = getIdeaSet(active.id);
      const selectedIdea = ideaSet?.selectedIndex != null
        ? ideaSet.ideas?.[ideaSet.selectedIndex]
        : null;
      saveDesign(active.id, selectedIdea?.title || '', design, Date.now());
      renderDesign(design);
      setStatus('design', 'done');
      const statusEl = $('designStatus');
      if (statusEl) statusEl.textContent = '✅ 런 실험설계를 불러왔습니다.';
    } catch (error) {
      showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
    }
  }

  for (const artifact of artifacts.filter(({ kind }) => kind === 'equipment')) {
    try {
      const active = getActive();
      if (!active) {
        showImportError(`${artifact.file.name}: 장비 목록을 적용하려면 프로필을 먼저 불러오세요.`);
        continue;
      }
      const equipmentSet = fromRunEquipment(artifact.raw);
      const ideaSet = getIdeaSet(active.id);
      const selectedIdea = ideaSet?.selectedIndex != null
        ? ideaSet.ideas?.[ideaSet.selectedIndex]
        : null;
      const designRecord = getDesign(active.id);
      const ideaTitle = selectedIdea?.title || designRecord?.ideaTitle || '';
      const researchType = designRecord?.design?.researchType || '';
      saveEquipmentSet(active.id, ideaTitle, researchType, equipmentSet.equipment, Date.now());
      renderEquipment(equipmentSet);
      setStatus('equipment', 'done');
      const statusEl = $('equipStatus');
      if (statusEl) statusEl.textContent = '✅ 런 장비 목록을 불러왔습니다.';
    } catch (error) {
      showImportError(`${artifact.file.name} 적용 실패: ${error.message}`);
    }
  }
}

$('drop').onclick = () => $('fileInput').click();
$('fileInput').onchange = e => addFiles(e.target.files);
$('pickFolder').onclick = () => $('dirInput').click();
$('dirInput').onchange = e => addFiles(e.target.files);
$('drop').ondragover = e => { e.preventDefault(); };
$('drop').ondrop = e => { e.preventDefault(); addFiles(e.dataTransfer.files); };

// 정책은 브라우저 없이 검증하고, DOM 글루에는 교체 가능한 브라우저 의존성만 남긴다.
const { apiFetch, isDeclined: appKeyDeclined } = createAppKeyFetch({
  fetchImpl: (url, init) => fetch(url, init),
  storage: localStorage,
  promptFn: (message) => window.prompt(message),
});

const usageStore = createUsageStore({
  storage: localStorage,
  today: () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  },
});
const usageSummaryEl = document.createElement('p');
usageSummaryEl.id = 'usageSummary';
usageSummaryEl.style.cssText = 'margin:.6rem 0 0;font-size:.72rem;color:#94a3b8;white-space:nowrap;';
$('runAllBtn').insertAdjacentElement('afterend', usageSummaryEl);

function renderUsageSummary() {
  const text = formatUsageSummary(usageStore.summary());
  usageSummaryEl.textContent = text;
  usageSummaryEl.hidden = !text;
}

renderUsageSummary();

// ── AI 호출 (에이전트 systemPrompt 동반) ───────────
// 큰 자료는 OpenAI 응답이 길어져 함수 타임아웃(비-JSON 500)을 유발할 수 있다.
// 비-JSON 응답은 원문 일부를 노출해 "알 수 없는 오류" 대신 진짜 원인을 보여 준다.
// 단일 동기 호출: /api/generate(Vercel Function, maxDuration 90초)에 보내고 결과를 바로 받는다.
// netlify의 30초 제약이 없어 background·폴링·jobId 없이 입출력을 풍부하게 쓸 수 있다.
// (클라이언트는 paper 9콜·plan 6콜을 순차로 호출하며 콜 단위로 진행률을 렌더한다.)
async function callAI(prompt, system, onToken, opts = {}) {
  let res;
  try {
    res = await apiFetch('/api/generate', { prompt, system, ...opts });
  } catch {
    throw new Error('서버에 연결할 수 없습니다. (vercel dev 실행 여부 확인)');
  }

  const ctype = res.headers.get('Content-Type') || '';
  // 에러는 항상 JSON으로 내려온다(400 keep-warm·413·502 등)
  if (ctype.includes('application/json')) {
    let r;
    try { r = await res.json(); } catch { throw new Error('AI 응답을 해석할 수 없습니다. 잠시 후 다시 시도하세요.'); }
    if (r?.error === 'app key required') {
      // 여기까지 왔다면 apiFetch의 재시도까지 거절당했거나 사용자가 입력을 취소한 것이다.
      throw new Error(
        appKeyDeclined()
          ? '접근 패스코드가 필요합니다. 새로고침 후 다시 입력하세요.'
          : '패스코드가 올바르지 않습니다. 다시 시도하세요.',
      );
    }
    if (!res.ok || r?.error) throw new Error(r?.error || 'AI 작업 실패. 잠시 후 다시 시도하세요.');
    if (r.text && r.text.trim()) return r.text; // 이론상 도달 안 함(정상은 스트림)
    throw new Error('AI 응답이 비어 있습니다. 다시 시도하세요.');
  }

  // 정상 응답은 text/plain 스트림 — 청크 누적 + onToken(누적텍스트)
  if (!res.ok) throw new Error('AI 작업 실패. 잠시 후 다시 시도하세요.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let acc = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += decoder.decode(value, { stream: true });
    // 스트림 끝에 붙는 종료 통지는 본문이 아니므로 onToken에도 반환값에도 새면 안 된다.
    if (onToken) {
      const visible = acc.includes(FINISH_MARK) ? splitFinishNotice(acc).content : acc;
      try { onToken(visible); } catch { /* 렌더 오류는 생성 흐름을 막지 않음 */ }
    }
  }
  acc += decoder.decode(); // 스트림 종료 후 디코더 내부 버퍼 플러시(멀티바이트 경계 안전)
  const { content, finishReason, usage } = splitFinishNotice(acc);
  if (usage) {
    usageStore.record(usage, usage.model || '');
    renderUsageSummary();
  }
  if (!content.trim()) throw new Error('AI 응답이 비어 있습니다. 다시 시도하세요.');
  if (isTruncated(finishReason)) {
    throw new Error('AI 응답이 최대 길이에 도달해 중간에서 끊겼습니다. 다시 시도하거나 입력 자료를 줄여 주세요.');
  }
  return content;
}

// 산문 스트리밍: 완성 섹션 정식 렌더 아래의 placeholder(#<id>LiveBox)에만 현재 생성 중 섹션의 부분텍스트를 흘린다.
// 뷰 전체를 덮지 않으므로 이미 완성된 섹션은 그대로 유지된다. esc로 XSS 방어.
function liveUpdate(agentId, text) {
  const el = document.getElementById(`${agentId}LiveBox`);
  if (!el) return;
  el.innerHTML = text ? `<pre class="stream-live">${esc(text)}</pre>` : '';
}

// 프로필용 노트 수집(맵 단계): 파일 텍스트 추출(기존 캐시) → 휴리스틱 분류 → 파일별 사실 추출(mini, 병렬 5)
// 절단(truncateDocs) 없음 — 12만 자 초과 파일은 청크로 나눠 전부 읽는다. 개별 파일 실패는 경고로 격리.
async function collectNotes(statusEl) {
  const collected = [];
  for (const f of files) {
    if (f.type === 'unsupported') continue;
    const text = parsedCache.get(f.file.name) ?? await extractText(f.file);
    parsedCache.set(f.file.name, text);
    if (text.trim()) collected.push({ name: f.file.name, text });
  }
  const classified = classifyDocs(collected);
  const { notes, failures } = await extractNotes(classified, {
    callAI: (prompt, system) => callAI(prompt, system, null, policyFor('profileExtract')),
    concurrency: 5,
    onProgress: (done, total, name) => {
      if (statusEl) statusEl.textContent = `자료 추출 중… (${done}/${total}) ${name}`;
    },
  });
  lastExtractFailures = failures;
  // 맵 전체 실패는 생성 중단(스펙 §7) — 빈 코퍼스로 리듀스가 빈 프로필을 만드는 것을 막는다.
  if (!notes.length && collected.length) {
    throw new Error(summarizeFailures(failures));
  }
  return notes;
}

// ── 오케스트레이터 구동 ────────────────────────────
// 에이전트의 프롬프트를 실행해 parse된 output을 반환한다(상태·persist·gate 없음).
// buildPrompt가 배열이면 순차 호출(⚠️ 병렬 금지)하며 prose=타이핑/json=카운터로 스트리밍 렌더.
// runAgent와 runPlanDraft가 공유한다(DRY).
async function executeAgent(agent, input, statusEl) {
  const built = agent.buildPrompt(input);
  let aiResult;
  if (Array.isArray(built)) {
    aiResult = [];
    for (let i = 0; i < built.length; i++) {
      const kind = agent.partKinds?.[i] ?? 'json';
      if (kind === 'prose') {
        try {
          if (agent.id === 'paper') renderPaper(agent.parse(aiResult).paper, { preview: true, progress: `${i + 1}/${built.length}`, live: true });
          else if (agent.id === 'plan') renderPlan(agent.parse(aiResult).plan, { preview: true, progress: `${i + 1}/${built.length}`, live: true });
        } catch { /* 부분 파싱 실패 무시 */ }
      } else if (statusEl) {
        statusEl.textContent = `${agent.label} 생성 중… (${i + 1}/${built.length})`;
      }
      const onToken = (acc) => {
        if (kind === 'prose') liveUpdate(agent.id, acc);
        else if (statusEl) statusEl.textContent = `${agent.label} 생성 중… (${i + 1}/${built.length}) ${acc.length.toLocaleString()}자`;
      };
      aiResult.push(await callAI(built[i], agent.systemPrompt, onToken, policyFor(agent.id)));
      const nextKind = agent.partKinds?.[i + 1];
      if (i < built.length - 1 && (kind === 'json' || nextKind !== 'prose')) {
        try {
          if (agent.id === 'profile') renderProfile(agent.parse(aiResult), { preview: true, progress: `${i + 1}/${built.length}` });
          else if (agent.id === 'paper') renderPaper(agent.parse(aiResult).paper, { preview: true, progress: `${i + 1}/${built.length}` });
          else if (agent.id === 'plan') renderPlan(agent.parse(aiResult).plan, { preview: true, progress: `${i + 1}/${built.length}` });
        } catch { /* 부분 파싱 실패 무시 */ }
      }
    }
  } else {
    aiResult = await callAI(built, agent.systemPrompt, (acc) => {
      if (statusEl) statusEl.textContent = `${agent.label} 생성 중… ${acc.length.toLocaleString()}자`;
    }, policyFor(agent.id));
  }
  return agent.parse(aiResult);
}

// 도메인 감지(1콜) — 프로필 확정 직후 실행·프로필 레코드에 캐시(스펙 §7.1). 실패해도 파이프라인 무영향.
async function ensureDomain(profileId, profile) {
  try {
    const db = loadDB();
    const cached = db.profiles?.[profileId]?.domain;
    if (cached?.field) return cached;
    const text = await callAI(buildDetectDomainPrompt(profile),
      '당신은 연구 분야 분류 전문가입니다. 지시된 JSON 스키마로만 답합니다.', null, policyFor('detectDomain'));
    const { domain, ok } = parseDomainResponse(text);
    if (ok) saveProfile(profileId, { domain }, Date.now());
    return ok ? domain : null;
  } catch {
    return null; // graceful — 도메인 없으면 범용 페르소나 폴백
  }
}

// 문헌 검색(scholar) → 주입 블록. 실패·빈 결과는 '' (graceful, 스펙 §8).
async function fetchLiteratureBlock(domain) {
  try {
    const keywords = (domain?.keywords_en ?? []).slice(0, 2);
    if (!keywords.length) return '';
    const all = [];
    for (const q of keywords) {
      const res = await apiFetch('/api/scholar', { query: q, limit: 5 });
      if (!res.ok) continue;
      const data = await res.json();
      all.push(...(data.papers ?? []));
    }
    return buildLiteratureBlock(all);
  } catch {
    return '';
  }
}

// 단일 에이전트 실행: running → AI → parse → persist → (gate면 awaiting, 아니면 done)
async function runAgent(agent, params, statusEl) {
  if (agent.id === 'profile') resetDownstream(); // 새 프로필 시작 → 이전 결과 화면 비우기
  else resetFrom(agent.id); // 이 단계를 다시 생성 → 하위 단계 무효화(재생성 대상으로)
  setStatus(agent.id, 'running');
  if (statusEl) statusEl.textContent = `${agent.label} 생성 중…`;
  // 생성(재생성 포함) 중에는 보조 버튼(재생성·보완·대안)·다음 버튼 숨김 — 완료 후 렌더 함수가 다시 표시
  const actId = { idea: 'ideaActions', design: 'designActions', equipment: 'equipActions' }[agent.id];
  if (actId && $(actId)) $(actId).hidden = true;
  const nextId = { design: 'designNext', equipment: 'equipNext' }[agent.id];
  if (nextId && $(nextId)) $(nextId).innerHTML = '';
  try {
    // 아이디어 실행 직전 문헌 주입(스펙 §8) — 도메인 감지→학술 검색 결과를 params에 얹는다.
    // 실패해도 기존 흐름 그대로(literatureBlock 없이 진행).
    if (agent.id === 'idea') {
      try {
        const activeProfile = getActive();
        if (activeProfile) {
          const domain = await ensureDomain(activeProfile.id, activeProfile.profile);
          params = { ...params, literatureBlock: await fetchLiteratureBlock(domain) };
        }
      } catch { /* 문헌 주입 실패는 아이디어 생성을 막지 않음 */ }
    }
    const input = buildInput(agent, dbSnapshot(), params);
    // build→callAI(스트리밍)→parse는 executeAgent로 위임(runPlanDraft와 공유).
    // ⚠️ 순차 호출(병렬 금지): 큰 입력×N 동시는 OpenAI prefill 경합으로 각 호출이 30초 초과(실측).
    const output = await executeAgent(agent, input, statusEl);
    if (output.ok === false) throw new Error(`${agent.label}를 생성하지 못했습니다.`);

    const active = getActive();
    const ideaTitle = dbSnapshot().idea?.title || '';

    // 설계 경량 심사(스펙 §7.2) — 생성·파싱 성공 후, confirm 게이트 전 1콜. revise 판정 시 refine 모드로 1회만 재생성.
    // 심사·재생성 실패는 원래 설계로 그대로 진행(설계 생성 자체를 막지 않음).
    if (agent.id === 'design') {
      try {
        const domain = await ensureDomain(active.id, input.profile);
        const persona = buildDomainPersona(domain, input.idea?.title ?? '');
        const rvText = await callAI(domainReviewAgent.buildPrompt('design', { design: output.design }),
          persona, null, policyFor('domainReview'));
        const { result, ok: reviewOk } = domainReviewAgent.parse('design', rvText);
        if (reviewOk && result.verdict === 'revise' && result.issues.length) {
          const directive = result.issues.concat(result.suggestions).join('; ');
          const retryText = await callAI(
            agent.buildPrompt({ idea: input.idea, profile: input.profile, params: { mode: 'refine', section: '전체', directive, existingDesign: output.design } }),
            agent.systemPrompt, null, policyFor('design'));
          const retry = agent.parse(retryText);
          if (retry.ok) output.design = retry.design;
        }
      } catch { /* 심사 실패는 설계 진행을 막지 않음 */ }
    }

    // 장비 ZEUS 실데이터 대조 + 도메인 적합성 심사(스펙 §6.2·§6.3) — 생성·파싱 성공 후, confirm 게이트 전 1콜.
    // ZEUS 대조는 카탈로그 로컬 조회(순수 함수·AI 호출 없음)라 참고자료로만 심사에 전달한다.
    // _zeus는 렌더 전용 필드다 — 여기서 output.set.equipment에 부착하면 persist가 그대로 저장해 스키마를 오염시키므로
    // (equipmentStore.saveEquipmentSet은 equipment 배열을 정규화 없이 그대로 저장) 부착하지 않는다.
    // renderEquipment가 렌더 시점에 lookupEquipment로 재계산한다.
    // 부적합·누락이 있으면 alternative 모드로 1회만 재생성(재시도 루프 없음). 심사·재생성 실패는 원래 장비 목록으로 그대로 진행.
    if (agent.id === 'equipment') {
      try {
        const zeusNotes = output.set.equipment
          .map(e => {
            const z = lookupEquipment(e.name, CATALOG);
            return `${e.name}: ${z.found ? `전국 ${z.count}대·기관 ${z.institutions}곳` : '실재 확인 불가'}`;
          })
          .join('\n');
        const domain = await ensureDomain(active.id, input.profile);
        const persona = buildDomainPersona(domain, ideaTitle);
        const rvText = await callAI(
          domainReviewAgent.buildPrompt('equipment', { equipment: output.set.equipment, design: input.design, zeusNotes }),
          persona, null, policyFor('domainReview'));
        const { result, ok: reviewOk } = domainReviewAgent.parse('equipment', rvText);
        const unfit = reviewOk ? result.items.filter(i => i.fit === '부적합') : [];
        if (reviewOk && (unfit.length || result.missing.length)) {
          const directive = [
            ...unfit.map(i => `"${i.name}" 부적합(${i.reason})${i.replacement ? ` → 대체: ${i.replacement}` : ''}`),
            ...result.missing.map(m => `누락: ${m.name}(${m.reason})`),
          ].join('; ');
          // 기존 alternative 모드 재사용 — 심사 지적을 directive로 주입해 1회 재생성
          const retryText = await callAI(
            // ⚠️ zeusTypes를 반드시 함께 넘긴다. 이 재생성 결과가 최초 생성을 덮어쓰므로,
            //    여기서 목록을 빠뜨리면 AI가 표준분류를 기억으로 지어내 매칭이 무너진다
            //    (실측: 최초 생성 479항목·매칭 정상 → 재생성 0항목·채운 값이 카탈로그와 불일치).
            buildEquipmentPrompt(input.design, input.profile, { mode: 'alternative', target: '심사 지적 반영', existingEquipment: output.set.equipment.map(e => e.name), zeusTypes: Object.keys(CATALOG.byType) })
              + `\n\n[도메인 심사 지적 — 반드시 반영]\n${directive}`,
            agent.systemPrompt, null, policyFor('equipment'));
          const retry = parseEquipmentResponse(retryText);
          if (retry.ok) output.set = retry.set; // 재생성 결과로 교체(1회만 — 이 if 블록 밖에서 재진입하지 않음)
        }
      } catch { /* 심사 실패는 장비 진행을 막지 않음 */ }
    }

    if (agent.id === 'profile') {
      agent.persist(null, output, files.map(f => ({ name: f.file.name, type: f.type, parsed: f.type !== 'unsupported' })));
    } else {
      agent.persist(active.id, output, null, { ideaTitle });
    }
    renderAgentResult(agent.id);
    const note = (agent.id === 'profile' && lastExtractFailures.length)
      ? ` (추출 실패 ${lastExtractFailures.length}개: ${lastExtractFailures.map((f) => f.name).join(', ')})` : '';
    if (agent.gate) { setStatus(agent.id, 'awaiting'); if (statusEl) statusEl.textContent = '확인을 기다립니다.' + note; return false; }
    setStatus(agent.id, 'done'); if (statusEl) statusEl.textContent = '완료' + note;
    return true;
  } catch (e) {
    setStatus(agent.id, 'error');
    if (statusEl) statusEl.textContent = `${agent.label} 실패: ${e.message}`;
    return false;
  }
}

// 오케스트레이터 루프: 다음 단계가 게이트로 막힐 때까지 자동 연쇄.
async function runOrchestrator() {
  let id = nextAgentId(registry, statuses);
  while (id) {
    const agent = byId[id];
    if (gateBlocks(agent, statuses)) { showStage(id); break; } // 게이트 대기 → 그 단계로 전환 후 정지
    if (agent.type === 'view') { // view 단계(ZEUS 지도 등): AI 호출 없이 렌더 후 done, 사용자가 보도록 여기서 정지
      // 이후 단계(논문 초안·연구계획서)는 자동 진행하지 않는다 — 지도 건너뛰기 방지 + 선택적 문서의 비싼 자동 생성 방지.
      showStage(id); setStatus(id, 'done'); break;
    }
    const statusEl = STATUS_EL[id] ? $(STATUS_EL[id]) : null;
    let params;
    if (id === 'profile') {
      // 맵 전체 실패(collectNotes throw)는 runAgent의 try/catch 밖이라 여기서 직접 잡는다 — 안 잡으면 unhandled rejection.
      try {
        params = { notes: await collectNotes(statusEl) };
      } catch (e) {
        setStatus('profile', 'error');
        if (statusEl) statusEl.textContent = '프로필 실패: ' + e.message;
        break; // 루프 정지 — runAgent의 기존 실패 경로와 같은 포맷
      }
    } else {
      params = { mode: 'initial' };
    }
    showStage(id);
    const advanced = await runAgent(agent, params, statusEl);
    if (!advanced) break; // 게이트 awaiting 또는 error → 정지
    id = nextAgentId(registry, statuses);
  }
}

$('runAllBtn').onclick = runOrchestrator;

// ── 단계별 결과 렌더 (활성 단계 기준) ──────────────
function renderAgentResult(id) {
  const active = getActive();
  if (id === 'profile' && active) renderProfile(active.profile);
  if (id === 'idea' && active) renderIdeas(active.id, getIdeaSet(active.id).ideas);
  if (id === 'design' && active) renderDesign(getDesign(active.id).design);
  if (id === 'equipment' && active) renderEquipment(getEquipmentSet(active.id));
  if (id === 'paper' && active) { const rec = getPaper(active.id); if (rec) renderPaper(rec.paper); }
  if (id === 'plan' && active) { const rec = getPlan(active.id); if (rec) renderPlan(rec.plan); }
}

// 프로필 미리보기 + 확정(게이트 confirm).
// opts.preview=true면 분할 생성 중 부분 미리보기(확정 버튼 없이 "생성 중 N/3" 표시).
// AI 항목이 문자열/객체 어느 쪽이든 안전하게 한 줄로 렌더.
function renderProfile(p, opts = {}) {
  const uncertain = new Set(p._meta?.uncertain || []);
  const item = (x) => esc(typeof x === 'string' ? x : (x?.title || x?.name || x?.degree || JSON.stringify(x)));
  const li = (arr) => (arr || []).map((x) => `<li>${item(x)}</li>`).join('');
  const ach = p.achievements || {};
  const chips = (arr) => (arr || []).map((x) => `<span class="tag soft">${esc(toLabel(x))}</span>`).join('');
  $('profileView').hidden = false;
  $('profileView').innerHTML = `
    ${opts.preview ? `<p class="prog">⏳ 프로필 생성 중… (${opts.progress})</p>` : ''}
    <div class="result-card">
      <div class="result-block">
        <span class="field-label">요약</span>
        ${opts.preview
          ? `<p>${esc(p.summary) || '<span class="muted">생성 중…</span>'}</p>`
          : `<textarea id="f_summary" placeholder="⚠️ AI가 요약을 생성하지 못했어요. ‘프로필 생성하기’로 재생성하거나 여기에 직접 입력하세요.">${esc(p.summary)}</textarea>`}
      </div>
      ${(p.expertise || []).length ? `<div class="result-block"><span class="field-label">전문분야</span><div class="chip-row">${chips(p.expertise)}</div></div>` : ''}
      ${(p.skills || []).length ? `<div class="result-block"><span class="field-label">스킬</span><div class="chip-row">${chips(p.skills)}</div></div>` : ''}
      ${p.aspiration ? `<div class="result-block"><span class="field-label">지향점</span><p>${esc(p.aspiration)}</p></div>` : ''}
      ${(p.expertise_tier || []).length ? `<div class="result-block"><span class="field-label">전문성 위계</span><dl class="def-list">${p.expertise_tier.map((t) => `<div><dt>${esc(t.skill)}</dt><dd><b>${esc(t.level)}</b> · ${esc(t.evidence)}</dd></div>`).join('')}</dl></div>` : ''}
      ${(p.history?.education?.length || p.history?.career?.length) ? `<div class="result-block"><span class="field-label">학력·경력</span><ul class="clean-list">${li(p.history.education)}${li(p.history.career)}</ul></div>` : ''}
      ${(p.equipment_experience || []).length ? `<div class="result-block"><span class="field-label">장비 운영·교육 이력</span><ul class="clean-list">${li(p.equipment_experience)}</ul></div>` : ''}
      ${(p.certifications?.length || p.service?.length) ? `<div class="result-block"><span class="field-label">자격증·활동</span><ul class="clean-list">${li(p.certifications)}${li(p.service)}</ul></div>` : ''}
      ${(ach.papers || []).length ? `<div class="result-block"><span class="field-label">논문 (${ach.papers.length}건)</span><ul class="clean-list">${li(ach.papers)}</ul></div>` : ''}
      ${(ach.patents?.length || ach.awards?.length || ach.projects?.length) ? `<div class="result-block"><span class="field-label">특허·수상·프로젝트</span><ul class="clean-list">${li(ach.patents)}${li(ach.awards)}${li(ach.projects)}</ul></div>` : ''}
      ${uncertain.size ? `<div class="result-block"><details class="uncertain-fold"><summary>⚠️ 확인 필요 ${uncertain.size}건</summary><p class="uncertain">${[...uncertain].map(esc).join('; ')}</p></details></div>` : ''}
    </div>
    ${opts.preview ? '' : '<button id="confirmBtn" class="confirm-next">✅ 확인하고 아이디어로 →</button><div class="stage-actions"><button id="exportBtn" class="ghost" type="button">📋 프로필 JSON 복사 (가져오기 형식)</button></div>'}`;
  if (!opts.preview) {
    $('confirmBtn').onclick = () => {
      const a = getActive();
      const confirmedProfile = { ...a.profile, summary: $('f_summary').value };
      saveProfile(a.id, { confirmed: true, profile: confirmedProfile }, Date.now());
      ensureDomain(a.id, confirmedProfile); // 도메인 감지 백그라운드 캐시(await 없음, UI 비차단 — 아이디어 단계 전 완료 목적)
      setStatus('profile', 'done');
      runOrchestrator(); // 확정 → 다음 에이전트 자동 재개
    };
    $('exportBtn').onclick = async () => {
      const a = getActive();
      await navigator.clipboard.writeText(JSON.stringify(a.profile, null, 2));
      $('exportBtn').textContent = '✅ 복사됨 — 이 JSON이 가져오기 계약(스키마 예시)';
    };
  }
}

// 아이디어 후보 + 선택(게이트 select)
function renderIdeas(profileId, ideas) {
  $('ideaList').innerHTML = ideas.map((it, i) => `
    <div class="idea-card">
      <h3>${esc(it.title)}</h3>
      <dl class="def-list">
        <div><dt>연구질문</dt><dd>${esc(it.researchQuestion)}</dd></div>
        <div><dt>의의</dt><dd>${esc(it.significance)}</dd></div>
        <div><dt>실행가능성</dt><dd class="stars">${'★'.repeat(it.feasibility)}${'☆'.repeat(5 - it.feasibility)}</dd></div>
        <div><dt>프로필 적합도</dt><dd>${esc(it.profileFit)}</dd></div>
      </dl>
      <button class="selectIdea confirm-next" data-i="${i}">✅ 이 주제로 진행 →</button>
    </div>`).join('');
  $('ideaActions').hidden = false;
  document.querySelectorAll('.selectIdea').forEach(btn => {
    btn.onclick = () => {
      selectIdea(profileId, Number(btn.dataset.i), Date.now());
      resetFrom('idea'); // 새 아이디어 선택 → 이전 설계·장비 무효화(자동 재생성)
      setStatus('idea', 'done');
      runOrchestrator(); // 선택 → 다음 에이전트 자동 재개
    };
  });
}

// 실험설계 렌더 (에디토리얼 양식: 필드 라벨·태그·정의리스트·스텝)
function renderDesign(d) {
  const list = arr => (arr || []).map(x => `<li>${esc(x)}</li>`).join('');
  // AI가 "1. " 번호를 붙여 와도 ol 번호와 겹치지 않게 앞 번호 제거
  const steps = arr => (arr || []).map(x => `<li>${esc(String(x).replace(/^\s*\d+[.)]\s*/, ''))}</li>`).join('');
  const m = d.method || {}, pr = d.protocol || {};
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  $('designView').innerHTML = `
    <div class="result-card">
      <div class="result-block">
        <span class="field-label">연구유형</span>
        <span class="tag">${esc(d.researchType)}</span>
      </div>
      <div class="result-block">
        <span class="field-label">가설</span>
        <ul class="clean-list">${list(d.hypotheses)}</ul>
      </div>
      <div class="result-block">
        <span class="field-label">방법론</span>
        <dl class="def-list">
          ${row('설계', m.design)}${row('표본', m.sample)}${row('자료수집', m.dataCollection)}${row('분석', m.analysis)}${row('윤리', m.ethics)}
        </dl>
      </div>
      <div class="result-block">
        <span class="field-label">프로토콜</span>
        ${(pr.steps || []).length ? `<ol class="step-list">${steps(pr.steps)}</ol>` : ''}
        <dl class="def-list">
          ${row('비교군', pr.controls)}${row('평가지표', pr.metrics)}${row('검증앵커', pr.validationAnchor)}
        </dl>
      </div>
    </div>`;
  $('designActions').hidden = false;
  // 다음 버튼은 보조 버튼(재생성·보완) 아래(맨 아래)에 배치
  $('designNext').innerHTML = '<button id="confirmDesignBtn" class="confirm-next">✅ 확인하고 장비추천으로 →</button>';
  $('confirmDesignBtn').onclick = () => {
    setStatus('design', 'done');
    runOrchestrator(); // 확인 → 다음 에이전트(장비추천) 자동 재개
  };
}

// 장비 목록 렌더 (카테고리별 그룹, 그룹 내 essential 우선 정렬 + ZEUS 실데이터 뱃지)
function renderEquipment(set) {
  const CAT_LABEL = { synthesis: '합성', analysis: '분석', software: '소프트웨어', compute: '컴퓨팅', other: '기타' };
  // essential 우선 정렬(스펙 §6.3) — 핵심 장비가 그룹 내 먼저 보이도록.
  const sorted = [...set.equipment].sort((a, b) => (a.priority === 'essential' ? 0 : 1) - (b.priority === 'essential' ? 0 : 1));
  const groups = {};
  for (const e of sorted) (groups[e.category] = groups[e.category] || []).push(e);
  const order = ['synthesis', 'analysis', 'software', 'compute', 'other'];
  let html = ''; // 연구유형 표시 제거 — 카테고리별 장비만 표시
  for (const cat of order) {
    if (!groups[cat]) continue;
    html += `<div class="equip-group"><span class="field-label">${CAT_LABEL[cat]}</span>` +
      groups[cat].map(e => {
        // ZEUS 실데이터 대조(스펙 §6.2) — 렌더 시점 재계산(카탈로그 로컬 조회, 저장 스키마 비오염).
        const zeus = lookupEquipment(e.name, CATALOG);
        const zeusBadge = zeus.found
          ? `<span class="meta-badge zeus">🏛️ 전국 ${zeus.count}대 · 기관 ${zeus.institutions}곳${zeus.topModels?.[0] ? ` · 대표 ${esc(zeus.topModels[0].manufacturer)} ${esc(zeus.topModels[0].model)}` : ''}</span>`
          : `<span class="meta-badge zeus zeus-miss">ZEUS 실재 확인 불가</span>`;
        return `
        <div class="equip-card">
          <div class="equip-name">${esc(e.name)}</div>
          ${e.purpose ? `<p class="equip-purpose">${esc(e.purpose)}</p>` : ''}
          <div class="equip-meta">
            ${e.priority === 'essential' ? '<span class="meta-badge essential">⭐ 핵심</span>' : ''}
            ${e.step ? `<span class="equip-step">${esc(e.step)}</span>` : ''}
            ${e.spec ? `<span class="meta-badge spec">📐 ${esc(e.spec)}</span>` : ''}
            ${e.alternative ? `<span class="meta-badge alt">🔄 ${esc(e.alternative)}</span>` : ''}
            ${zeusBadge}
          </div>
          ${e.requiredBy ? `<p class="equip-required">근거: ${esc(e.requiredBy)}</p>` : ''}
        </div>`;
      }).join('') + `</div>`;
  }
  $('equipView').innerHTML = html;
  $('equipActions').hidden = false;
  // 다음 버튼은 보조 버튼(재생성·대안) 아래(맨 아래)에 배치
  $('equipNext').innerHTML = '<button id="confirmEquipBtn" class="confirm-next">✅ 확인하고 ZEUS 지도로 →</button>';
  $('confirmEquipBtn').onclick = () => {
    setStatus('equipment', 'done');
    runOrchestrator(); // 확인 → 다음 단계(ZEUS 지도) 자동 재개
  };
}

// ── M5: ZEUS 지도 (view 단계 — AI/API 없음) ──────────
let zeusMap = null; // Leaflet 인스턴스 (1회 init)
let zeusMarkerLayer = null; // 선택된 장비의 시도 원 마커 (교체 시 통째로 비운다)

// 시도 분포를 원 마커로 그린다. 반지름은 대수의 제곱근에 비례한다 —
// 선형이면 341대와 3대가 100배 넘게 벌어져 작은 지역이 점으로 사라진다.
// 사람은 원의 면적으로 양을 읽으므로 제곱근이 지각과 맞는다.
// 개별 장비 위치는 찍지 않는다(ToS 제10조·좌표 부재). 시도 집계만 표시한다.
function renderZeusMarkers(entry) {
  if (!zeusMap || !window.L) return;
  if (zeusMarkerLayer) { zeusMap.removeLayer(zeusMarkerLayer); zeusMarkerLayer = null; }
  if (!entry) return;
  const regions = Object.entries(entry.byRegion || {});
  if (!regions.length) return;
  const maxCount = Math.max(...regions.map(([, v]) => v));
  const layer = window.L.layerGroup();
  for (const [sido, count] of regions) {
    const c = coordsOf(sido);
    if (!c) continue; // 좌표를 모르는 시도는 찍지 않는다
    const r = 8 + 22 * Math.sqrt(count / maxCount);
    window.L.circleMarker([c.lat, c.lng], {
      radius: r, color: '#7b2034', weight: 1, fillColor: '#7b2034', fillOpacity: 0.45,
    }).bindTooltip(`${c.short} ${count}대`).addTo(layer);
  }
  layer.addTo(zeusMap);
  zeusMarkerLayer = layer;
}

// 추천 장비 목록 + ZEUS 검색 딥링크 + 시도별 보유 분포 지도
function renderZeus() {
  const active = getActive();
  const set = active ? getEquipmentSet(active.id) : null;
  const list = $('zeusEquipList');
  let pending = null; // 지도 init 이후 자동 선택할 첫 항목
  if (!set || !(set.equipment || []).length) {
    list.innerHTML = '<p>먼저 4단계 장비추천을 완료하세요.</p>';
  } else {
    // 화면과 계획서가 같은 계산을 쓰도록 블록 함수를 그대로 재사용한다.
    const { mapData } = buildEquipmentBlock(set, CATALOG);
    // ZEUS 등록 대상 장비(집계 있음)를 먼저, 그 아래에 전체 장비의 검색 링크를 둔다.
    const zeusItems = mapData.map((m, i) => `
      <div class="zeus-equip zeus-hit${i === 0 ? ' selected' : ''}" data-zeus-idx="${i}">
        <span><b>${esc(m.typeKo)}</b> <small>${esc(m.name)}</small></span>
        <span class="zeus-count">${m.count}대${m.approximate ? ' (유사 유형)' : ''}</span>
      </div>`).join('');
    // AI 출력(장비명)은 esc로 이스케이프, 링크 href는 zeusSearchUrl(인코딩)로 안전
    const items = set.equipment.map(e => `
      <div class="zeus-equip">
        <span><b>${esc(e.name)}</b></span>
        <a href="${esc(zeusSearchUrl(e.name))}" target="_blank" rel="noopener">🔍 ZEUS에서 찾기</a>
      </div>`).join('');
    const head = mapData.length
      ? `<p class="muted">장비를 선택하면 전국 보유 분포가 지도에 표시됩니다.</p>${zeusItems}<hr>`
      : `<p class="muted">추천 장비 중 ZEUS 등록 대상이 없습니다(소프트웨어·실험실 기본기구).</p>`;
    // 확인 버튼: 장비 확인 후 연구계획서 단계로 이동(자동 생성은 안 함 — 사용자가 생성 버튼 클릭).
    list.innerHTML = head + items + `<button id="confirmZeusBtn" class="confirm-next">✅ 확인하고 연구계획서 작성 →</button>`;
    // 장비 선택 → 지도 갱신
    list.querySelectorAll('[data-zeus-idx]').forEach((el) => {
      el.onclick = () => {
        list.querySelectorAll('.zeus-hit').forEach(x => x.classList.remove('selected'));
        el.classList.add('selected');
        renderZeusMarkers(mapData[Number(el.dataset.zeusIdx)]);
      };
    });
    pending = mapData[0] ?? null;
    // 확인 → 06으로 이동 + 연구계획서 초안 자동 생성 시작
    $('confirmZeusBtn').onclick = () => { setStatus('zeus', 'done'); showStage('plan'); runPlanDraft({ mode: 'initial' }); };
  }
  // Leaflet 지도 (한국 중심) — 1회만 init
  if (!zeusMap && window.L) {
    zeusMap = window.L.map('zeusMap', { attributionControl: true }).setView([35.7, 127.8], 7); // 남한 포커스 + 제주도 포함(높이 700px·z7·중심 남쪽)
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap', maxZoom: 18,
    }).addTo(zeusMap);
  }
  // 숨김 상태에서 표시될 때 지도 크기가 0이 되는 문제 보정 + 초기 선택 렌더
  if (zeusMap) setTimeout(() => { zeusMap.invalidateSize(); renderZeusMarkers(pending); }, 120);
}

// ── M6: 논문 초안 (제안서 9섹션 — 에디토리얼 양식 재사용) ──
// opts.preview=true면 분할 생성 중 부분 미리보기("생성 중 N/9", 확정 버튼 없음).
function renderPaper(paper, opts = {}) {
  const sections = paper.sections || {};
  const restKeys = ['intro', 'questions', 'literature', 'method', 'expectedResults', 'discussion', 'conclusion'];
  // href는 시스템이 만든 https 학술검색 URL만 허용(zeus 링크와 동일한 안전 원칙)
  const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://')) ? u : '';
  const block = (key) => {
    const s = sections[key];
    if (!s) return '';
    const body = s.body
      ? `<p>${esc(s.body)}</p>`
      : (opts.preview ? '<p class="muted">생성 중…</p>'
                      : '<p class="muted">⚠️ 이 섹션이 비어 있습니다. ‘논문 초안 생성’으로 재생성해 보세요.</p>');
    return `<div class="result-block paper-section"><span class="field-label">${esc(s.heading)}</span>${body}</div>`;
  };
  const keywords = (paper.keywords || []).length
    ? `<div class="result-block"><span class="field-label">키워드</span><div class="chip-row">${paper.keywords.map(k => `<span class="tag soft">${esc(k)}</span>`).join('')}</div></div>`
    : '';
  const refs = (paper.references || []).length
    ? `<div class="result-block"><span class="field-label">참고문헌</span><ul class="ref-list">${
        paper.references.map(r => `<li>${esc(r.citation)}${r.uncertain ? '<span class="ref-uncertain">출처 확인 필요</span>' : ''}` +
          `<a class="scholar-link" href="${esc(safeUrl(r.scholarUrl))}" target="_blank" rel="noopener">🔍 학술검색</a></li>`).join('')
      }</ul></div>`
    : '';
  $('paperView').innerHTML = `
    ${opts.preview ? `<p class="prog">⏳ 논문 초안 생성 중… (${opts.progress})</p>` : ''}
    <div class="result-card">
      ${block('abstract')}
      ${keywords}
      ${restKeys.map(block).join('')}
      ${refs}
    </div>
    ${opts.preview ? '' : '<button id="confirmPaperBtn" class="confirm-next">✅ 확인하고 완료</button>'}
    ${opts.live ? '<div id="paperLiveBox"></div>' : ''}`;
  if (!opts.preview) {
    // 논문 초안은 선택적 종착 문서 — 확인 시 완료 표시만(연구계획서를 자동 생성하지 않는다)
    $('confirmPaperBtn').onclick = () => { setStatus('paper', 'done'); const e = $('paperStatus'); if (e) e.textContent = '완료 — 좌측에서 다른 문서를 선택하거나 마칠 수 있습니다.'; };
  }
}

// ── 06단계: 연구계획서 작성 (NRF 개인기초 6문항) ──
// 인라인 타이핑: opts.live면 첫 빈 문항의 "생성 중…" 자리에 실시간 타이핑(#planLiveBox).
// opts.liveKey면 그 문항 자리에 타이핑(개선 단계 — 본문이 있어도 그 자리에서 다시 씀).
// 심사 결과(점수·약점·총점추이)는 이 단계가 아니라 07 AI 심사 평가 단계(renderEvaluation)에 렌더한다.
function renderPlan(plan, opts = {}) {
  const sections = plan.sections || {};
  const order = ['necessity', 'objectives', 'strategy', 'capability', 'impact', 'etc'];
  let livePlaced = false; // #planLiveBox는 화면에 하나만
  const block = (key, i) => {
    const s = sections[key];
    if (!s) return '';
    const num = String(i + 1).padStart(2, '0');
    let body;
    if (opts.liveKey === key) {            // 개선 중인 문항 → 그 자리에 타이핑
      body = '<div id="planLiveBox"></div>'; livePlaced = true;
    } else if (s.body) {
      body = `<p>${esc(s.body)}</p>`;
    } else if (opts.live && !livePlaced) { // 현재 생성 중인(첫 빈) 문항 → 그 자리에 타이핑
      body = '<div id="planLiveBox"></div>'; livePlaced = true;
    } else if (opts.preview) {
      body = '<p class="muted">생성 중…</p>';
    } else {
      body = '<p class="muted">⚠️ 이 문항이 비어 있습니다. ‘연구계획서 생성’으로 재생성해 보세요.</p>';
    }
    return `<div class="result-block paper-section"><span class="field-label">${num} · ${esc(s.heading)}</span>${body}</div>`;
  };
  // 비-미리보기 꼬리: 초안 직후=수정·보완 요청 + 심사 받기 버튼, 심사 완료 후=안내 문구
  let tail = '';
  if (!opts.preview) {
    tail = opts.confirmReview
      ? `<div class="plan-secondary">
          <button id="planReviseBtn" class="ghost">✍️ 수정·보완 요청</button>
        </div>
        <button id="planReviewBtn" class="confirm-next">✅ 확인하고 AI 심사 받기 →</button>`
      : '<p class="muted plan-done-note">✅ 작성·심사 완료 — 좌측 ‘07 AI 심사 평가’에서 결과를 확인하세요.</p>';
  }
  $('planView').innerHTML = `
    ${opts.preview ? `<p class="prog">⏳ 연구계획서 작성 중… (${opts.progress})</p>` : ''}
    <div class="result-card">
      ${order.map((k, i) => block(k, i)).join('')}
    </div>
    ${tail}`;
  if (opts.confirmReview) {
    $('planReviewBtn').onclick = () => runReviewLoop();   // 초안 확인 → AI 심사 시작
    $('planReviseBtn').onclick = () => requestPlanRevision(); // 특정 문항 수정·보완 요청
  }
}

// ── 07단계: AI 심사 평가 (심사표 + 총점 추이 — view 단계) ──
// 내부 키 대신 사람이 읽는 이름을 보여줘 사용자가 채워야 할 위치를 바로 찾게 한다.
// 번호는 사이드바 단계 번호와 혼동되므로 붙이지 않는다.
const SECTION_LABEL = {
  necessity: '필요성', objectives: '목표·내용', strategy: '추진전략',
  capability: '수행역량', impact: '기대효과', etc: '기타',
};
const CRITERION_LABEL = Object.fromEntries(RUBRIC.criteria.map(c => [c.key, c.label]));

// 인자 없이 호출되면 reviewStore의 최신 이력에서 로드(단계 재진입 시).
function renderEvaluation(review, trend) {
  if (!review) {
    const active = getActive();
    const rec = active ? getReviewHistory(active.id) : null;
    const hist = rec?.history || [];
    review = reviewFromHistoryRecord(rec);
    trend = hist.map(r => r.total);
  }
  if (!review || !Array.isArray(review.criteria)) {
    $('evaluationView').innerHTML = '<p class="muted">아직 심사 결과가 없습니다. 6단계에서 연구계획서를 생성하면 자동으로 심사합니다.</p>';
    return;
  }
  const rows = review.criteria.map(c => {
    const pct = c.maxScore ? Math.round((c.score / c.maxScore) * 100) : 0;
    const weak = (c.weaknesses || []).map(w => `<li>${esc(w)}</li>`).join('');
    return `<div class="review-row">
      <span class="field-label">${esc(c.label)} ${c.score}/${c.maxScore}</span>
      <div class="score-bar"><div class="score-fill" style="width:${pct}%"></div></div>
      ${esc(c.comment || '')}
      ${weak ? `<ul class="clean-list">${weak}</ul>` : ''}
    </div>`;
  }).join('');
  const trendBar = (Array.isArray(trend) && trend.length >= 2)
    ? (() => {
        const max = review.maxTotal || Math.max(...trend, 1);
        const bars = trend.map((v, i) => {
          const h = Math.round((v / max) * 60) + 4;
          return `<div class="trend-col"><div class="trend-bar" style="height:${h}px"></div><span>${i + 1}회 ${v}</span></div>`;
        }).join('');
        return `<div class="result-card trend-card"><span class="field-label">총점 추이 (개선 반복)</span><div class="trend-row">${bars}</div></div>`;
      })()
    : '';
  const pass = review.maxTotal > 0 && review.total / review.maxTotal >= 0.8;
  // 도메인 심사(패널 2인 중 내용 심사) — 뱃지는 수행 여부(domainReviewed)에 게이트, 코멘트 카드는 comment 유무에 게이트 (graceful).
  const domainBadge = review.domainReviewed
    ? (review.blocking
        ? '<span class="meta-badge alt">⚠️ 도메인 중대 결함 — 보완 중</span>'
        : '<span class="meta-badge zeus">✅ 도메인 심사 통과</span>')
    : '';
  const domainCard = review.domainComment
    ? `<div class="result-card domain-review-card"><span class="field-label">[도메인 심사]</span> ${esc(review.domainComment)}</div>`
    : '';
  // 문안 개선으로 채울 수 없는 항목과 다음 행동을 점수 바로 아래에서 함께 안내한다.
  const gaps = Array.isArray(review.evidenceGaps) ? review.evidenceGaps : [];
  const gapCard = gaps.length
    ? `<div class="result-card gap-card">
        <span class="field-label">직접 채워야 할 것 (${gaps.length}건) — AI가 문장으로 해결할 수 없는 항목입니다</span>
        <ul class="clean-list">${gaps.map(g => {
          const where = [SECTION_LABEL[g.sectionKey], CRITERION_LABEL[g.criterionKey]].filter(Boolean).join(' · ');
          return `<li>${esc(g.text)}${where ? ` <span class="muted">(${esc(where)})</span>` : ''}${g.action ? `<br><span class="muted">→ ${esc(g.action)}</span>` : ''}</li>`;
        }).join('')}</ul>
      </div>`
    : '';
  $('evaluationView').innerHTML = `
    ${trendBar}
    <div class="result-card review-card">
      <span class="field-label">심사 결과 — 총점 ${review.total}/${review.maxTotal}${pass ? ' ✅ 목표 달성' : ''} ${domainBadge}</span>
      ${rows}
    </div>
    ${gapCard}
    ${domainCard}`;
}

// ── 06단계: 연구계획서 초안 생성 ──────────────────────
// 초안만 작성하고 "확인하고 AI 심사 받기" 버튼을 노출한다(확인 시 runReviewLoop 시작).
async function runPlanDraft(params) {
  resetFrom('plan');
  setStatus('plan', 'running');
  const statusEl = $('planStatus');
  try {
    const active = getActive();
    // 연구계획서 실행 직전 문헌 주입 — 아이디어 경로와 동일 패턴. 실패해도 기존 흐름 그대로.
    try {
      if (active) {
        const domain = await ensureDomain(active.id, active.profile);
        params = { ...params, literatureBlock: await fetchLiteratureBlock(domain) };
      }
    } catch { /* 문헌 주입 실패는 연구계획서 생성을 막지 않음 */ }
    // 장비 확보 근거 주입 — 문헌과 같은 패턴. 매칭 0건이면 buildEquipmentBlock이 빈
    // 문자열을 내고 buildPlanPromptParts가 주입을 건너뛴다(빈 블록을 넣지 않는다).
    try {
      if (active) {
        const eqSet = getEquipmentSet(active.id);
        if (eqSet) params = { ...params, equipmentBlock: buildEquipmentBlock(eqSet, CATALOG).text };
      }
    } catch { /* 장비 블록 실패는 연구계획서 생성을 막지 않음 */ }
    const input = buildInput(byId.plan, dbSnapshot(), params);
    const draft = await executeAgent(byId.plan, input, statusEl); // 인라인 타이핑(opts.live)
    if (draft.ok === false) throw new Error('연구계획서를 생성하지 못했습니다.');
    savePlan(active.id, draft.plan, Date.now());
    renderPlan(draft.plan, { confirmReview: true }); // 06: 초안 + 심사 받기 버튼
    setStatus('plan', 'awaiting');
    if (statusEl) statusEl.textContent = '초안 작성 완료 — 확인하면 AI 심사가 시작됩니다.';
  } catch (e) {
    setStatus('plan', 'error');
    if (statusEl) statusEl.textContent = `연구계획서 실패: ${e.message}`;
  }
}

// ── 07단계: AI 심사 시뮬레이션 루프 ────────────────────
// 확인 즉시 07로 이동해 심사 과정을 보여준다: 채점(07 심사표)→약점 개선(06 인라인)→재심사 반복.
async function runReviewLoop() {
  const active = getActive();
  const rec = active ? getPlan(active.id) : null;
  if (!rec) return;
  let plan = rec.plan;
  showStage('evaluation'); // 확인하면 바로 07로 이동 — 심사가 써지는 과정을 여기서 본다
  setStatus('plan', 'running');
  setStatus('evaluation', 'running');
  const evalStatus = $('evaluationStatus');
  if (evalStatus) evalStatus.textContent = '심사 준비 중…';
  $('evaluationView').innerHTML = '<p class="muted">AI 심사위원이 연구계획서를 채점하고 약점을 개선합니다…</p>';
  try {
    // 패널 2인 심사용 도메인 페르소나 — 루프 시작 전 1회만 확보(반복마다 재감지하지 않음).
    const domain = await ensureDomain(active.id, active.profile);
    const persona = buildDomainPersona(domain, dbSnapshot().idea?.title ?? '');
    const ctx = planContext(buildInput(byId.plan, dbSnapshot(), { mode: 'initial' }));
    const history = [];
    const inventory = buildProfileInventory(active?.profile);
    // 진입 시점 기준으로 고정해야 회차마다 허용 배수가 복리로 늘어나지 않는다.
    const baselineLengths = {};
    for (const [key, section] of Object.entries(plan.sections || {})) {
      baselineLengths[key] = typeof section?.body === 'string' ? section.body.length : 0;
    }
    const versions = []; // 종료 시 점수와 일치하는 최고 판본을 되돌리기 위한 스냅샷이다.
    for (let iter = 1; iter <= LOOP_CONFIG.maxIter; iter++) {
      // 심사 → 결과는 07 심사표에 누적 렌더(작성되는 출력)
      if (evalStatus) evalStatus.textContent = `심사 중… (${iter}회차)`;
      // 패널 2인 병렬(스펙 §7.2): NRF 형식 심사 + 도메인 내용 심사. 도메인 실패 시 NRF 단독으로 진행(graceful).
      const [reviewText, domainSettled] = await Promise.all([
        callAI(reviewAgent.buildPrompt(plan, inventory), reviewAgent.systemPrompt, (acc) => {
          if (evalStatus) evalStatus.textContent = `심사 중… (${iter}회차) ${acc.length.toLocaleString()}자`;
        }, policyFor('review')),
        callAI(domainReviewAgent.buildPrompt('plan', { plan }), persona, null, policyFor('domainReview'))
          .then(t => domainReviewAgent.parse('plan', t))
          .catch(() => ({ result: null, ok: false })),
      ]);
      const nrfParsed = reviewAgent.parse(reviewText); // { review, ok }
      if (!nrfParsed.ok) break; // 심사 파싱 실패 → 현재 plan 보존하고 종료
      const domainResult = domainSettled.ok ? domainSettled.result : null; // 도메인 심사 실패/미통과 시 null(graceful)
      const review = mergeReviews(nrfParsed.review, domainResult); // 병합본 — 이후 판정·저장·렌더 전부 이걸 사용
      review._meta = { iteration: iter, reviewedAt: Date.now() };
      history.push(review);
      saveReviewHistory(active.id, history, Date.now());
      // 지금의 계획이 방금 심사받은 판본이므로 개선 전에 저장해야 점수와 문서가 일치한다.
      versions.push({ total: review.total, plan: structuredClone(plan), reviewIndex: history.length - 1 });
      renderEvaluation(review, scoreTrend(history));

      const decision = decideRevision(review, iter);
      if (decision.done) break;

      // 약점 섹션 개선(순차 — 06 planView에 인라인 타이핑, 07엔 진행 표시)
      for (const key of decision.sectionsToRevise) {
        const heading = plan.sections[key]?.heading || key;
        if (evalStatus) evalStatus.textContent = `${iter}회차 약점 개선 중… (${heading})`;
        renderPlan(plan, { preview: true, progress: `${iter}회차 개선`, liveKey: key });
        const revised = await callAI(
          reviseAgent.buildPrompt({
            sectionKey: key, heading, body: plan.sections[key]?.body || '',
            flag: review.sectionFlags[key], weaknesses: labeledWeaknesses(nrfParsed.review, domainResult, key),
            ctx, maxChars: softLimit(baselineLengths[key]),
          }),
          reviseAgent.systemPrompt,
          (acc) => liveUpdate('plan', acc),
          policyFor('revise'),
        );
        const verdict = acceptRevision({
          baselineLength: baselineLengths[key],
          currentBody: plan.sections[key]?.body || '',
          revisedBody: revised,
        });
        plan.sections[key].body = verdict.body;
        savePlan(active.id, plan, Date.now());
        renderPlan(plan, { preview: true, progress: `${iter}회차 개선` });
      }
    }

    // 종료 — 06 작성 완료 + 07 최종 심사 결과
    // 개선이 점수를 올리지 못했다면 최고점 판본으로 되돌려 더 나쁜 결과물이 남지 않게 한다.
    const best = pickBestVersion(versions);
    if (best) {
      plan = best.plan;
      savePlan(active.id, plan, Date.now());
      saveReviewHistory(active.id, history, Date.now(), { reviewIndex: best.reviewIndex, total: best.total });
    }
    renderPlan(plan, {});
    // 화면의 심사 점수는 지금 표시하는 판본과 같은 회차여야 한다.
    const shownReview = best ? history[best.reviewIndex] : (history[history.length - 1] || null);
    renderEvaluation(shownReview, scoreTrend(history));
    setStatus('plan', 'done');
    setStatus('evaluation', 'done');
    if (evalStatus) evalStatus.textContent = '✅ 심사 완료';
  } catch (e) {
    setStatus('evaluation', 'error');
    if (evalStatus) evalStatus.textContent = `심사 실패: ${e.message}`;
  }
}

// ── 06: 특정 문항 수정·보완 요청(사용자 지시) → 그 문항만 재작성 ──
async function requestPlanRevision() {
  const active = getActive();
  const rec = active ? getPlan(active.id) : null;
  if (!rec) return;
  const keys = ['necessity', 'objectives', 'strategy', 'capability', 'impact', 'etc'];
  const sel = window.prompt('보완할 문항 번호 (1~6):\n1 필요성 · 2 목표·내용 · 3 추진전략 · 4 수행역량 · 5 기대효과 · 6 기타');
  const idx = parseInt(sel, 10) - 1;
  if (!(idx >= 0 && idx < keys.length)) return;
  const key = keys[idx];
  const directive = window.prompt('어떻게 보완할까요? (예: 선행연구를 더 구체적으로, 분량을 늘려, 가설을 명확히)');
  if (!directive || !directive.trim()) return;
  const plan = rec.plan;
  const heading = plan.sections[key]?.heading || key;
  const statusEl = $('planStatus');
  if (statusEl) statusEl.textContent = `${heading} 보완 중…`;
  try {
    const ctx = planContext(buildInput(byId.plan, dbSnapshot(), { mode: 'initial' }));
    // 직전 심사 이력(패널 병합본)에서 약점을 참고 — 이력이 없으면 사용자 지시만으로 진행(기존 동작 유지, graceful).
    const histRec = getReviewHistory(active.id);
    const adoptedReview = reviewFromHistoryRecord(histRec);
    const weaknesses = adoptedReview
      ? labeledWeaknesses(adoptedReview, {
          weaknesses: adoptedReview.domainWeaknesses || [],
          sectionFlags: adoptedReview.domainSectionFlags || {},
        }, key)
      : [];
    renderPlan(plan, { preview: true, progress: '보완', liveKey: key }); // 해당 문항 자리에 타이핑
    const revised = await callAI(
      reviseAgent.buildPrompt({
        sectionKey: key, heading, body: plan.sections[key]?.body || '',
        flag: { reason: `사용자 보완 요청: ${directive.trim()}` }, weaknesses, ctx,
      }),
      reviseAgent.systemPrompt,
      (acc) => liveUpdate('plan', acc),
      policyFor('revise'),
    );
    plan.sections[key].body = revised.trim();
    savePlan(active.id, plan, Date.now());
    renderPlan(plan, { confirmReview: true }); // 보완 후에도 재보완·심사 받기 가능
    if (statusEl) statusEl.textContent = '보완 완료 — 더 고치거나 확인하면 AI 심사가 시작됩니다.';
  } catch (e) {
    if (statusEl) statusEl.textContent = `보완 실패: ${e.message}`;
  }
}

// 개선 프롬프트용 컨텍스트 직렬화(buildPlanPromptParts와 동일 규칙).
function planContext(input) {
  const p = input.profile;
  return {
    profile: JSON.stringify(p ? { summary: p.summary, expertise: p.expertise, achievements: p.achievements, history: p.history } : {}),
    idea: JSON.stringify(input.idea ? { title: input.idea.title, researchQuestion: input.idea.researchQuestion, significance: input.idea.significance } : {}),
    design: JSON.stringify(input.design || {}),
    equipment: JSON.stringify((input.equipment?.equipment || []).map(e => e.name)),
  };
}

// ── 단계별 수동 버튼(개별 실행/재생성/보완/대안) ───
// 단독 프로필 생성 (notes 비동기 수집 후 실행)
$('genBtn').onclick = async () => {
  const statusEl = $('status');
  // 맵 전체 실패(collectNotes throw)는 runAgent의 try/catch 밖이라 여기서 직접 잡는다 — 안 잡으면 unhandled rejection.
  let params;
  try {
    params = { notes: await collectNotes(statusEl) };
  } catch (e) {
    setStatus('profile', 'error');
    if (statusEl) statusEl.textContent = '프로필 실패: ' + e.message;
    return;
  }
  await runAgent(byId.profile, params, statusEl);
};

// 프로필 JSON 가져오기 — AI 콜 0회. persist→렌더→awaiting은 runAgent의 profile gate 경로와 동일하게 밟는다.
// 입구가 셋(드롭존·가져오기 파일칸·붙여넣기)이라 본체를 함수로 두고 셋이 같은 길을 밟게 한다.
function applyProfileJson(text) {
  const r = importProfile((text || '').trim());
  const errEl = $('importError');
  if (!r.ok) {
    errEl.textContent = `⚠️ ${r.error}`;
    errEl.hidden = false;
    // 드롭존으로 들어온 경우 이 영역이 접혀 있어 에러가 안 보인다 → 펼쳐서 보여 준다.
    const d = document.querySelector('#stage-profile details');
    if (d) d.open = true;
    return;
  }
  errEl.hidden = true;
  byId.profile.persist(null, r.profile, []); // 새 프로필 생성·저장 (업로드 파일 메타 없음)
  resetDownstream(); // 새 프로필 임포트 → 이전 하위 단계 결과 초기화(runAgent의 profile 경로와 동일)
  renderAgentResult('profile');
  setStatus('profile', 'awaiting'); // confirm 게이트 대기 — 사용자가 확인 후 다음 단계
  showStage('profile');
}

// 파일 하나를 읽어 프로필로 적용한다. addFiles가 .json을 걸러 여기로 보낸다.
async function importProfileFile(file) {
  let text = '';
  try { text = await file.text(); }
  catch { applyProfileJson(''); return; } // 빈 텍스트 → importProfile이 사유를 채워 준다
  applyProfileJson(text);
}

// 파일을 고르는 순간 바로 불러온다(버튼을 한 번 더 누르지 않는다).
$('importFile').onchange = e => {
  const f = e.target.files?.[0];
  if (f) importProfileFile(f);
};

// 붙여넣기 경로는 버튼이 필요하다(언제 다 붙여넣었는지 알 수 없다).
$('importBtn').onclick = async () => {
  let text = ($('importText').value || '').trim();
  const f = $('importFile').files?.[0];
  if (!text && f) text = await f.text();
  applyProfileJson(text);
};

const loadLocalBtn = $('loadLocalBtn');
fetch('/api/local-profile?probe=1', { cache:'no-store' })
  .then(response => response.ok ? response.json() : null)
  .then(probe => {
    if (!probe?.available) return;
    loadLocalBtn.hidden = false;
    loadLocalBtn.title = probe.path;
  })
  .catch(() => {});

loadLocalBtn.onclick = async () => {
  const errEl = $('importError');
  loadLocalBtn.disabled = true;
  try {
    const response = await fetch('/api/local-profile', { cache:'no-store' });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || '로컬 profile.json을 불러오지 못했습니다');
    applyProfileJson(JSON.stringify(json.profile));
  } catch (error) {
    errEl.textContent = `⚠️ ${error.message}`;
    errEl.hidden = false;
  } finally { loadLocalBtn.disabled = false; }
};

$('genIdeasBtn').onclick = () => runAgent(byId.idea, { mode: 'initial', directive: $('ideaDirection').value.trim() }, $('ideaStatus'));
$('regenBtn').onclick = () => runAgent(byId.idea, { mode: 'initial', directive: $('ideaDirection').value.trim() }, $('ideaStatus'));
$('angleBtn').onclick = () => runAgent(byId.idea, { mode: 'angle', directive: '' }, $('ideaStatus'));
$('narrowBtn').onclick = () => {
  const d = window.prompt('어떤 방향으로 좁힐까요?');
  if (d && d.trim()) runAgent(byId.idea, { mode: 'narrow', directive: d.trim() }, $('ideaStatus'));
};

$('genDesignBtn').onclick = () => runAgent(byId.design, { mode: 'full' }, $('designStatus'));
$('regenDesignBtn').onclick = () => runAgent(byId.design, { mode: 'full' }, $('designStatus'));
$('refineDesignBtn').onclick = () => {
  const section = window.prompt('보완할 섹션 (design/sample/dataCollection/analysis/ethics/protocol):');
  if (!section) return;
  const directive = window.prompt('어떻게 보완할까요?');
  if (!directive || !directive.trim()) return;
  const existing = getDesign(getActive()?.id)?.design || null;
  runAgent(byId.design, { mode: 'refine', section: section.trim(), directive: directive.trim(), existingDesign: existing }, $('designStatus'));
};

$('genEquipBtn').onclick = () => runAgent(byId.equipment, { mode: 'full' }, $('equipStatus'));
$('regenEquipBtn').onclick = () => runAgent(byId.equipment, { mode: 'full' }, $('equipStatus'));
$('altEquipBtn').onclick = () => {
  const target = window.prompt('대안을 찾을 장비명:');
  if (!target || !target.trim()) return;
  const existing = getEquipmentSet(getActive()?.id)?.equipment || null;
  runAgent(byId.equipment, { mode: 'alternative', target: target.trim(), existingEquipment: existing }, $('equipStatus'));
};

$('genPaperBtn').onclick = () => {
  const active = getActive();
  if (!active || !getEquipmentSet(active.id)) { $('paperStatus').textContent = '먼저 4단계 장비추천까지 완료하세요.'; return; }
  runAgent(byId.paper, { mode: 'initial' }, $('paperStatus'));
};

$('genPlanBtn').onclick = () => {
  const active = getActive();
  if (!active || !getEquipmentSet(active.id)) { $('planStatus').textContent = '먼저 4단계 장비추천까지 완료하세요.'; return; }
  runPlanDraft({ mode: 'initial' }); // 초안 생성 → 확인 버튼 → runReviewLoop
};

// ── 초기화 ─────────────────────────────────────────
// 새로고침 시 항상 공백으로 시작한다. 이전 프로필은 localStorage에 보존되지만 복원하지 않는다.
statuses = { profile: 'pending', idea: 'pending', design: 'pending', equipment: 'pending', zeus: 'pending', paper: 'pending', plan: 'pending' };
renderNav();
showStage('profile');

// 함수 콜드스타트를 주기적으로 깨워 첫 응답 체감 지연을 줄인다.
// (타임아웃 방어 목적은 Vercel 300초 한도로 사라졌고, 선택적이다 — 빈 요청은 비용 0이라 유지.)
// 빈 요청 → /api/generate가 OpenAI 호출 전 400 반환(함수만 깨우고 비용 0).
function keepWarm() {
  fetch('/api/generate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  }).catch(() => {});
}
keepWarm();                            // 로드 즉시 1회
setInterval(keepWarm, 4 * 60 * 1000);  // 이후 4분마다(콜드스타트 체감 완화) — 파일 고르는 동안에도 웜 유지
