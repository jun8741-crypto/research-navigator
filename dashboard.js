const $ = (selector) => document.querySelector(selector);
const requestedRunId = new URLSearchParams(location.search).get('run') || 'latest';
let followingLatest = requestedRunId === 'latest';
const STAGES = ['ingestion', 'profile', 'idea', 'design', 'equipment', 'zeus', 'plan', 'review', 'audit'];
const LABELS = { ingestion:'자료', profile:'프로필', idea:'아이디어', design:'설계', equipment:'장비', zeus:'ZEUS', plan:'계획서', review:'심사', audit:'감사' };

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]); }
function badgeClass(value) { return String(value || '').toLowerCase(); }
function list(items, empty = '아직 생성되지 않았습니다.') { return items?.length ? `<ul class="clean-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : `<p class="muted">${escapeHtml(empty)}</p>`; }
function setBadge(element, value) { element.textContent = value || 'UNKNOWN'; element.className = `status-badge ${badgeClass(value)}`; }
function formatTime(value) { return value ? new Intl.DateTimeFormat('ko-KR', { dateStyle:'medium', timeStyle:'medium' }).format(new Date(value)) : '—'; }

function renderStageStrip(stages, activeStage) {
  $('#stageStrip').innerHTML = STAGES.map((id) => {
    const status = stages?.[id]?.status || 'pending';
    return `<div class="stage ${escapeHtml(status)}"><i class="dot"></i>${LABELS[id]}${id === activeStage ? ' · 현재' : ''}</div>`;
  }).join('');
}

function renderProfile(profile) {
  $('#profileSummary').textContent = profile?.summary || '프로필 산출물을 찾지 못했습니다.';
  $('#expertiseTier').innerHTML = (profile?.expertiseTier || []).map((tier) => `<div class="tier"><strong>${escapeHtml(tier.level || '확인 필요')}</strong><span>${escapeHtml(tier.area || '')}${tier.duration ? ` · ${escapeHtml(tier.duration)}` : ''}</span></div>`).join('') || '<p class="muted">전문성 위계가 없습니다.</p>';
}

function renderIdea(idea) {
  $('#ideaTitle').textContent = idea?.title || '선택된 연구 주제 없음';
  $('#ideaQuestion').textContent = idea?.researchQuestion || '—';
  $('#ideaMeta').innerHTML = idea ? `<dt>가설 방향</dt><dd>${escapeHtml(idea.hypothesisDirection || '—')}</dd><dt>실행가능성</dt><dd>${escapeHtml(idea.feasibility?.rationale || '—')}</dd>` : '';
}

function renderDesign(design) {
  $('#objectiveCount').textContent = design?.objectives?.length ?? '—';
  $('#riskCount').textContent = design?.riskCount ?? '—';
  $('#designContent').innerHTML = design ? `<p class="body-copy"><b>연구질문</b><br>${escapeHtml(design.researchQuestion)}</p><p class="body-copy"><b>가설</b><br>${escapeHtml(design.hypothesis)}</p><h3>목표</h3>${list(design.objectives)}` : '<p class="muted">설계 산출물이 없습니다.</p>';
}

function renderEquipment(equipment) {
  $('#equipmentCount').textContent = equipment ? `${equipment.required}/${equipment.total}` : '—';
  $('#equipmentContent').innerHTML = equipment ? `<p class="body-copy">필수 장비 ${equipment.required}개 / 전체 ${equipment.total}개. 실제 보유·예약·접근성은 확정되지 않았습니다.</p><h3>주요 공백</h3>${list(equipment.resourceGaps)}` : '<p class="muted">장비 계획이 없습니다.</p>';
}

function renderZeus(zeus) {
  setBadge($('#zeusBadge'), zeus?.status || 'UNKNOWN');
  $('#zeusNotice').textContent = zeus?.unresolvedQuestions?.join(' ') || 'ZEUS 근거가 없습니다.';
  $('#zeusLinks').innerHTML = (zeus?.entries || []).slice(0, 14).map((entry) => /^https:\/\//.test(entry.url || '') ? `<a href="${escapeHtml(entry.url)}" target="_blank" rel="noreferrer">${escapeHtml(entry.equipment)} · ${escapeHtml(entry.accessStatus)}</a>` : '').join('') || '<p class="muted">검색 링크가 없습니다.</p>';
}

function renderPlan(plan) {
  setBadge($('#noticeBadge'), plan?.activeNoticeStatus || 'UNKNOWN');
  $('#planSections').innerHTML = (plan?.sections || []).map((section, index) => `<details class="plan-section" ${index === 0 ? 'open' : ''}><summary>${escapeHtml(section.title)} <span class="claim">${escapeHtml(section.claimStatus)}</span></summary><p>${escapeHtml(section.content)}</p></details>`).join('') || '<p class="muted">계획서 초안이 없습니다.</p>';
}

function renderReview(review) {
  const iterations = review?.iterations || [];
  const latest = iterations.at(-1)?.total;
  $('#reviewScore').textContent = latest == null ? '—' : `${latest}/100`;
  $('#reviewContent').innerHTML = iterations.length ? `${iterations.map((item) => `<div class="review-row"><span>${escapeHtml(item.iteration)}차</span><div class="bar"><i style="width:${Math.min(100, Number(item.total) || 0)}%"></i></div><b>${escapeHtml(item.total)}/100</b></div>`).join('')}<p class="muted">${escapeHtml(iterations.at(-1)?.stopReason || review.disclaimer || '')}</p>` : '<p class="muted">심사 이력이 없습니다.</p>';
}

function renderAudit(audit) { setBadge($('#auditBadge'), audit?.status || 'UNKNOWN'); $('#auditContent').textContent = audit?.content || '감사 결과가 없습니다.'; }
function assuranceRow(status, title, detail = '') { return `<div class="assurance-row ${escapeHtml(badgeClass(status))}"><span class="status-badge ${escapeHtml(badgeClass(status))}">${escapeHtml(status || 'UNKNOWN')}</span><div><b>${escapeHtml(title)}</b>${detail ? `<small>${escapeHtml(detail)}</small>` : ''}</div></div>`; }
function renderAssurance(assurance, contractVersion) {
  setBadge($('#contractBadge'), contractVersion === 'legacy' ? 'LEGACY' : `CONTRACT ${contractVersion}`);
  const proofs = assurance?.proofs || [];
  $('#proofList').innerHTML = proofs.map((proof) => assuranceRow(proof.status, LABELS[proof.stage] || proof.stage, proof.status === 'stale' ? `변경됨: ${proof.changed.join(', ')}` : `${proof.artifactCount}개 산출물`)).join('') || '<p class="muted">Proof Artifact가 없습니다.</p>';
  const gates = assurance?.gates || [];
  $('#gateList').innerHTML = gates.map((gate) => assuranceRow(gate.status, gate.gate, gate.scoped ? `${gate.action || '범위 미상'} · ${gate.destination || '대상 미상'} · 입력 ${gate.inputCount}개` : 'legacy approval')).join('') || '<p class="muted">기록된 Human Gate가 없습니다.</p>';
  const findings = assurance?.findings?.items || [];
  $('#findingList').innerHTML = findings.map((finding) => assuranceRow(finding.severity, finding.id, `${finding.owner || 'owner 미상'} → ${finding.invalidateFrom || '재시작 지점 미상'}${finding.requiresHumanApproval ? ' · 사람 승인 필요' : ''}`)).join('') || '<p class="muted">구조화 finding이 없습니다.</p>';
  const snapshots = assurance?.snapshots || [];
  $('#snapshotList').innerHTML = snapshots.map((snapshot) => assuranceRow(snapshot.status, `${LABELS[snapshot.stage] || snapshot.stage} · ${snapshot.snapshotId}`, snapshot.status === 'changed' ? `변경: ${[...snapshot.changed, ...snapshot.missing].join(', ')}` : 'last-known-good 일치')).join('') || '<p class="muted">저장된 Snapshot이 없습니다.</p>';
}
function renderArtifacts(artifacts) { $('#artifactList').innerHTML = (artifacts || []).map((artifact) => `<div class="artifact ${artifact.available ? 'ok' : 'missing'}">${artifact.available ? '✓' : '—'} ${escapeHtml(artifact.path)}</div>`).join(''); }

function render(data) {
  const selectedValue = followingLatest ? 'latest' : data.run.id;
  const options = [{ id:'latest', label:'가장 최근 실행' }, ...(data.availableRuns || []).map((run) => ({ id:run.id, label:run.id }))];
  $('#runSelect').innerHTML = options.map((run) => `<option value="${escapeHtml(run.id)}" ${run.id === selectedValue ? 'selected' : ''}>${escapeHtml(run.label)}</option>`).join('');
  $('#runTitle').textContent = `실행 ${data.run.id}`;
  $('#runMeta').textContent = `현재 단계: ${data.run.activeStage || '완료'} · 마지막 상태 갱신: ${formatTime(data.run.updatedAt)}`;
  renderStageStrip(data.run.stages, data.run.activeStage);
  renderProfile(data.profile); renderIdea(data.idea); renderDesign(data.design); renderEquipment(data.equipment);
  renderZeus(data.zeus); renderPlan(data.plan); renderReview(data.review); renderAudit(data.audit); renderAssurance(data.assurance, data.run.artifactContractVersion); renderArtifacts(data.artifacts);
}

async function refresh() {
  const selectedRun = followingLatest ? 'latest' : $('#runSelect').value;
  $('#refreshStatus').textContent = '동기화 중…';
  try {
    const response = await fetch(`/api/research-run?runId=${encodeURIComponent(selectedRun)}`, { cache:'no-store' });
    if (!response.ok) throw new Error(response.status === 404 ? '로컬 실행 데이터를 찾을 수 없습니다.' : `불러오기 실패 (${response.status})`);
    render(await response.json());
    $('#refreshStatus').textContent = `자동 갱신: 8초 · 마지막 확인 ${new Date().toLocaleTimeString('ko-KR')}`;
  } catch (error) { $('#refreshStatus').textContent = error.message; }
}

$('#runSelect').innerHTML = '<option value="latest">가장 최근 실행</option>';
$('#runSelect').onchange = () => { followingLatest = $('#runSelect').value === 'latest'; refresh(); };
$('#refreshBtn').onclick = refresh;
refresh();
setInterval(refresh, 8000);
