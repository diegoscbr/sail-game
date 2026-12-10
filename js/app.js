import { LAWS, tackOf, relation, isLeewardOf, inZone, score } from './laws.js';
import { SCENARIOS } from './scenarios.js';
import { loadSprites } from './sprites.js';
import { fitView, draw } from './render.js';
import { emptyStore, addToStore, loadStore, saveRecord, latestJudgment } from './store.js';

const ACTIONS = ['—', 'hold course', 'luff / head up', 'hard luff', 'pin', 'bear away', 'slow (ease)', 'slow hard (close the gap behind)',
  'accelerate', 'sail to help teammate', 'tack', 'gybe', 'round the mark', 'sail past the mark', 'take a penalty', 'other (see notes)'];
const BISECT_STEPS = 5;
const PICK_RADIUS = 0.7; // L
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lawText = (id) => LAWS.find((l) => l.id === id)?.text ?? id;

let store = emptyStore();
let ui = { idx: 0, boats: [], selected: null, order: [], thr: null };
let opts = { zone: true, laylines: true, abeam: false, speed: true, labels: true };
let sprites = null;
let view = null;
const cv = $('cv');

const scenarios = () => [...SCENARIOS, ...store.customScenarios.map((c) => ({ ...c, id: c.scenarioId }))];
const current = () => scenarios()[ui.idx];
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
// Server first, then memory: a failed save never shows as saved.
async function addRecord(rec) {
  const saved = await saveRecord({ id: newId(), at: new Date().toISOString(), ...rec });
  store = addToStore(store, saved);
  updateProgress();
  return saved;
}

// ---------- threshold sweeps ----------
function applyThreshold(s, value) {
  const t = s.threshold;
  const moved = new Set([t.boat, ...(t.moveAlso ?? [])]);
  return s.boats.map((b) => {
    if (!moved.has(b.id)) return { ...b };
    if (t.field === 'pos') return { ...b, x: b.x + t.axis[0] * value, y: b.y + t.axis[1] * value };
    if (t.field === 'hdg') return { ...b, hdg: b.hdg + value };
    return b.id === t.boat ? { ...b, spd: value } : { ...b };
  });
}

function answerThreshold(thr, t, yes) {
  const steps = [...thr.steps, { value: +thr.value.toFixed(3), answer: yes }];
  if (thr.phase === 'min') return { ...thr, steps, phase: 'max', value: t.max };
  if (thr.phase === 'max') {
    if (yes === steps[0].answer) return { ...thr, steps, phase: 'done', flip: null };
    return { ...thr, steps, phase: 'bisect', lo: t.min, hi: t.max, loAns: steps[0].answer, value: (t.min + t.max) / 2 };
  }
  const [lo, hi] = yes === thr.loAns ? [thr.value, thr.hi] : [thr.lo, thr.value];
  if (steps.length - 2 >= BISECT_STEPS) return { ...thr, steps, lo, hi, phase: 'done', flip: { between: [+lo.toFixed(3), +hi.toFixed(3)] } };
  return { ...thr, steps, lo, hi, value: (lo + hi) / 2 };
}

// ---------- scenario lifecycle ----------
function loadScenario(i) {
  const n = scenarios().length;
  const idx = ((i % n) + n) % n;
  const s = scenarios()[idx];
  const thr = s.threshold ? { phase: 'min', value: s.threshold.min, steps: [] } : null;
  ui = { idx, boats: thr ? applyThreshold(s, thr.value) : s.boats.map((b) => ({ ...b })), selected: null, order: [], thr };
  $('pick').value = String(idx);
  resize();
  renderPanel();
}

function fitBoats() {
  const s = current();
  if (!s.threshold) return ui.boats;
  return [...applyThreshold(s, s.threshold.min), ...applyThreshold(s, s.threshold.max)];
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(cv.clientWidth * dpr);
  cv.height = Math.round(cv.clientHeight * dpr);
  view = fitView(cv, fitBoats());
  redraw();
}

function redraw() {
  if (!sprites || !view) return;
  draw(cv, view, sprites, ui.boats, opts, ui.selected);
}

function setBoats(boats) {
  ui = { ...ui, boats };
  redraw();
  $('laws').innerHTML = lawsHtml();
}

// ---------- panel ----------
function lawsHtml() {
  const mark = { x: 0, y: 0 };
  const perBoat = ui.boats.map((b) => {
    const t = tackOf(b.hdg);
    const z = inZone(b, mark);
    return lawRow('R-tack', `<span class="${b.id[0]}">${b.id}</span> ${t} · ${Math.round(((b.hdg % 360) + 360) % 360)}°`, `${b.id} ${t}`)
      + lawRow('R-zone', `<span class="${b.id[0]}">${b.id}</span> ${z ? 'IN the zone' : 'outside the zone'}`, `${b.id} ${z ? 'in' : 'out of'} zone`);
  }).join('');
  const pairs = ui.boats.flatMap((a, i) => ui.boats.slice(i + 1).map((b) => [a, b]))
    .filter(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) < 4);
  const pairRows = pairs.map(([a, b]) => {
    const r = relation(a, b);
    const tag = (x) => `<span class="${x.id[0]}">${x.id}</span>`;
    if (r === 'not-applicable') return lawRow('R-overlap', `${tag(a)}–${tag(b)} opposite tacks (overlap n/a)`, `${a.id}/${b.id} n/a`);
    if (r === 'a-clear-ahead') return lawRow('R-overlap', `${tag(a)} clear ahead of ${tag(b)}`, `${a.id} clear ahead of ${b.id}`);
    if (r === 'b-clear-ahead') return lawRow('R-overlap', `${tag(b)} clear ahead of ${tag(a)}`, `${b.id} clear ahead of ${a.id}`);
    const lee = isLeewardOf(b, a) ? b : a;
    return lawRow('R-leeward', `${tag(a)}–${tag(b)} overlapped, ${tag(lee)} to leeward`, `${a.id}/${b.id} overlapped, ${lee.id} leeward`);
  }).join('');
  return `<h3>What the laws compute <span class="muted">(click ✗ when wrong)</span></h3>${perBoat}${pairRows || '<div class="muted">No boats within 4 L of each other.</div>'}`;
}

function lawRow(lawId, html, plain) {
  return `<div class="law" title="${esc(lawId)}: ${esc(lawText(lawId))}"><span>${html}</span>
    <button data-disagree="${esc(lawId)}" data-computed="${esc(plain)}" aria-label="Disagree: ${esc(plain)}">✗</button></div>`;
}

function judgeHtml(s) {
  const ids = ui.boats.map((b) => b.id);
  const radios = [...ids, 'nobody', 'contested'].map((id) =>
    `<label class="pill"><input type="radio" name="control" value="${id}"> ${id}</label>`).join('');
  const actions = ids.map((id) => `<div class="row"><span class="${id[0]}" style="width:28px">${id}</span>
    <select data-action="${id}">${ACTIONS.map((a) => `<option>${a}</option>`).join('')}</select></div>`).join('');
  const orderBtns = ids.map((id) => `<button data-order="${id}" class="${id[0]}">${id}</button>`).join('');
  return `
    <h3>Who is in control?</h3><div class="row">${radios}</div>
    <h3>What should each boat do now?</h3>${actions}
    <h3>Predicted order out of this play</h3>
    <div class="row">${orderBtns}<button data-order="clear">clear</button></div>
    <div id="orderOut" class="muted">Click boats in the order you expect them to leave the mark.</div>`;
}

function thresholdHtml(s) {
  const t = s.threshold;
  const thr = ui.thr;
  if (thr.phase === 'done') {
    const res = thr.flip
      ? `Your answer flips between <b>${thr.flip.between[0]}</b> and <b>${thr.flip.between[1]}</b> ${esc(t.unit)}.`
      : `No flip between ${t.min} and ${t.max} ${esc(t.unit)} (same answer at both ends).`;
    return `<h3>Sweep</h3><p><b>${esc(t.question)}</b></p><div class="flash">${res}</div>
      <div class="row"><button data-thr="restart">Run again</button></div>`;
  }
  const stepNo = thr.steps.length + 1;
  const total = thr.phase === 'min' || thr.phase === 'max' ? `${stepNo} (end points first)` : `${stepNo} of ${BISECT_STEPS + 2}`;
  return `<h3>Sweep · step ${total}</h3>
    <p><b>${esc(t.question)}</b></p>
    <p class="muted">${esc(t.boat)} is now at <b>${thr.value.toFixed(2)}</b> ${esc(t.unit)}.</p>
    <div class="row"><button class="primary" data-thr="yes">Yes</button><button class="primary" data-thr="no">No</button></div>`;
}

function renderPanel() {
  const s = current();
  const mine = store.judgments.filter((j) => j.scenarioId === s.id).length;
  const openLog = store.disagreements.filter((d) => d.scenarioId === s.id);
  $('panel').innerHTML = `
    <div class="muted">${esc(s.id)} · wind from the top · windward mark, left to port · ${mine ? `judged · ${mine} revision(s)` : 'not judged yet'}</div>
    <h2>${esc(s.title)}</h2>
    <div class="muted">${s.threshold ? 'Answer yes/no; the tool narrows in on where your answer flips.' : 'Drag a boat to move it, scroll over it to turn it (Shift = 1°), − / = to change its speed.'}</div>
    <div id="laws">${lawsHtml()}</div>
    <div id="disagreeBox"></div>
    <div id="judge">${s.threshold ? thresholdHtml(s) : judgeHtml(s)}</div>
    <h3>Confidence & notes</h3>
    <div class="row">${[1, 2, 3, 4, 5].map((n) => `<label class="pill"><input type="radio" name="conf" value="${n}"> ${n}</label>`).join('')}
      <label><input type="checkbox" id="unreal"> unrealistic setup</label></div>
    <textarea id="notes" placeholder="Think aloud: what you see, what you would do, what decides it."></textarea>
    <div class="row"><button class="primary" id="save">Save judgment</button>
      ${s.threshold ? '' : '<button id="reset">Reset positions</button>'}</div>
    ${s.threshold ? '' : `<h3>Save this position as a new scenario</h3>
      <div class="row"><input type="text" id="newTitle" placeholder="Title (what the position is)" style="flex:1"><button id="saveNew">Save</button></div>`}
    <div id="flash"></div>
    <h3>Disagreement log for this scenario (${openLog.length})</h3>
    ${openLog.map((d) => `<div class="muted">• <b>${esc(d.lawId)}</b> computed “${esc(d.computed)}” — ${esc(d.note || '(no note)')}</div>`).join('') || '<div class="muted">Empty.</div>'}`;
  if (!s.threshold) prefill(latestJudgment(store, s.id));
}

function flash(msg, isError = false) {
  const el = $('flash');
  if (el) el.innerHTML = `<div class="flash ${isError ? 'error' : ''}">${esc(msg)}</div>`;
}

function updateProgress() {
  const judged = new Set(store.judgments.map((j) => j.scenarioId));
  const n = scenarios().length;
  $('progress').textContent = `${scenarios().filter((s) => judged.has(s.id)).length}/${n} judged · ${store.disagreements.length} disagreements`;
  const opts$ = scenarios().map((s, i) => `<option value="${i}">${judged.has(s.id) ? '✓' : '·'} ${esc(s.id)} ${esc(s.title.slice(0, 60))}</option>`);
  $('pick').innerHTML = opts$.join('');
  $('pick').value = String(ui.idx);
}

// ---------- actions ----------
const saving = (promise, okMsg) => promise.then(() => flash(okMsg)).catch((err) => flash(`Not saved: ${err.message}`, true));

function saveJudgment() {
  const s = current();
  const base = {
    kind: 'judgment', scenarioId: s.id, boats: ui.boats,
    confidence: Number(document.querySelector('input[name=conf]:checked')?.value) || null,
    unrealistic: $('unreal').checked, notes: $('notes').value.trim(),
  };
  if (s.threshold) {
    if (ui.thr.phase !== 'done') return flash('Finish the sweep first (answer until it says where your answer flips).', true);
    return saving(addRecord({ ...base, type: 'sweep', question: s.threshold.question, unit: s.threshold.unit, steps: ui.thr.steps, flip: ui.thr.flip }), 'Saved.');
  }
  const control = document.querySelector('input[name=control]:checked')?.value ?? null;
  const actions = Object.fromEntries([...document.querySelectorAll('[data-action]')].map((el) => [el.dataset.action, el.value]));
  if (!control && !base.notes) return flash('Pick who is in control, or write a note, before saving.', true);
  const predicted = ui.order.length === ui.boats.length ? { order: ui.order, ...score(ui.order) } : null;
  const n = store.judgments.filter((j) => j.scenarioId === s.id).length + 1;
  return saving(addRecord({ ...base, type: 'position', control, actions, predicted }), `Saved revision ${n}. The latest revision is the one that counts.`);
}

// Revisiting a judged scenario shows your latest answer, so saving again revises it.
function prefill(j) {
  if (!j) return;
  const check = (sel) => { const el = document.querySelector(sel); if (el) el.checked = true; };
  if (j.control) check(`input[name=control][value="${CSS.escape(j.control)}"]`);
  if (j.confidence) check(`input[name=conf][value="${j.confidence}"]`);
  Object.entries(j.actions ?? {}).forEach(([id, a]) => {
    const el = document.querySelector(`[data-action="${CSS.escape(id)}"]`);
    if (el && ACTIONS.includes(a)) el.value = a;
  });
  $('unreal').checked = Boolean(j.unrealistic);
  $('notes').value = j.notes ?? '';
  if (j.predicted?.order) j.predicted.order.forEach(orderClick);
}

function orderClick(id) {
  ui = { ...ui, order: id === 'clear' ? [] : ui.order.includes(id) ? ui.order : [...ui.order, id] };
  const out = $('orderOut');
  if (!ui.order.length) { out.textContent = 'Click boats in the order you expect them to leave the mark.'; return; }
  if (ui.order.length < ui.boats.length) { out.textContent = ui.order.join(' → '); return; }
  const r = score(ui.order);
  out.innerHTML = `${ui.order.join(' → ')}<br>Totals: A ${r.totals.A} · B ${r.totals.B} → <b class="${r.winner}">Team ${r.winner} wins</b> <span title="${esc(lawText('S-score'))}">(law S-score)</span>`;
}

function showDisagree(lawId, computed) {
  $('disagreeBox').innerHTML = `<div class="disagree flash"><b>${esc(lawId)}</b> computed “${esc(computed)}”.<br>
    What is actually true here, and why?<input type="text" id="disNote" placeholder="e.g. B1 is overlapped: her bow is past A1's transom">
    <div class="row"><button class="primary" id="disLog">Log disagreement</button><button id="disCancel">Cancel</button></div></div>`;
  $('disNote').focus();
  $('disLog').onclick = () => saving(
    addRecord({ kind: 'disagreement', scenarioId: current().id, lawId, computed, note: $('disNote').value.trim(), boats: ui.boats, status: 'open' })
      .then(() => { renderPanel(); }),
    'Logged. Each entry becomes a new check or a changed law.',
  );
  $('disCancel').onclick = () => { $('disagreeBox').innerHTML = ''; };
}

function saveNewScenario() {
  const title = $('newTitle').value.trim();
  if (!title) return flash('Give the new scenario a title.', true);
  const scenarioId = `U${String(store.customScenarios.length + 1).padStart(2, '0')}`;
  return saving(
    addRecord({ kind: 'scenario', scenarioId, title, boats: ui.boats, from: current().id })
      .then(() => loadScenario(scenarios().length - 1)),
    `Saved as ${scenarioId}.`,
  );
}

// ---------- canvas interaction ----------
const toWorld = (e) => {
  const r = cv.getBoundingClientRect();
  const dpr = cv.width / r.width;
  return view.toWorld((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr);
};
const boatAt = ([x, y]) => ui.boats.reduce((best, b) => {
  const d = Math.hypot(b.x - x, b.y - y);
  return d < PICK_RADIUS && (!best || d < best.d) ? { id: b.id, d } : best;
}, null)?.id ?? null;
const updateBoat = (id, f) => setBoats(ui.boats.map((b) => (b.id === id ? f(b) : b)));
let drag = null;

cv.addEventListener('pointerdown', (e) => {
  if (current().threshold) return;
  const p = toWorld(e);
  const id = boatAt(p);
  ui = { ...ui, selected: id };
  if (id) { const b = ui.boats.find((x) => x.id === id); drag = { id, dx: b.x - p[0], dy: b.y - p[1] }; cv.setPointerCapture(e.pointerId); }
  redraw();
});
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [x, y] = toWorld(e);
  updateBoat(drag.id, (b) => ({ ...b, x: +(x + drag.dx).toFixed(2), y: +(y + drag.dy).toFixed(2) }));
});
cv.addEventListener('pointerup', () => { drag = null; });
cv.addEventListener('wheel', (e) => {
  if (current().threshold) return;
  const id = boatAt(toWorld(e)) ?? ui.selected;
  if (!id) return;
  e.preventDefault();
  const step = (e.shiftKey ? 1 : 5) * Math.sign(e.deltaY || e.deltaX);
  updateBoat(id, (b) => ({ ...b, hdg: (((b.hdg + step) % 360) + 360) % 360 }));
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === 'ArrowRight') loadScenario(ui.idx + 1);
  if (e.key === 'ArrowLeft') loadScenario(ui.idx - 1);
  if (ui.selected && (e.key === '-' || e.key === '=')) {
    const d = e.key === '-' ? -0.1 : 0.1;
    updateBoat(ui.selected, (b) => ({ ...b, spd: +Math.min(1, Math.max(0, b.spd + d)).toFixed(1) }));
  }
});

$('panel').addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.disagree) return showDisagree(t.dataset.disagree, t.dataset.computed);
  if (t.dataset.order) return orderClick(t.dataset.order);
  if (t.dataset.thr) {
    const s = current();
    const thr = t.dataset.thr === 'restart'
      ? { phase: 'min', value: s.threshold.min, steps: [] }
      : answerThreshold(ui.thr, s.threshold, t.dataset.thr === 'yes');
    ui = { ...ui, thr, boats: applyThreshold(s, thr.value) };
    redraw();
    $('laws').innerHTML = lawsHtml();
    $('judge').innerHTML = thresholdHtml(s);
    return;
  }
  if (t.id === 'save') return saveJudgment();
  if (t.id === 'reset') return loadScenario(ui.idx);
  if (t.id === 'saveNew') return saveNewScenario();
});

$('prev').onclick = () => loadScenario(ui.idx - 1);
$('next').onclick = () => loadScenario(ui.idx + 1);
$('pick').onchange = (e) => loadScenario(Number(e.target.value));
document.querySelectorAll('[data-opt]').forEach((el) => {
  el.onchange = () => { opts = { ...opts, [el.dataset.opt]: el.checked }; redraw(); };
});
window.addEventListener('resize', resize);

// ---------- boot ----------
try {
  [sprites, store] = await Promise.all([loadSprites('assets/dinghy.svg'), loadStore()]);
  updateProgress();
  loadScenario(0);
} catch (err) {
  console.error(err);
  $('panel').innerHTML = `<div class="flash error">Could not start: ${esc(err.message)}<br>Start it with: node serve.mjs</div>`;
}
