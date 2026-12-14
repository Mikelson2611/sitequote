import { invoke, view } from '@forge/bridge';
import { JOB_TYPES, MATERIALS, SAMPLE_PRICES, DEFAULT_SETTINGS, buildQuote, parseAreas, quoteToText, mergeSettings } from '../../../src/engine.js';

const $ = (sel, el) => (el || document).querySelector(sel);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, cur) => (n === null || n === undefined ? '<span class="miss">not set</span>' : esc(cur) + ' ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

const state = { mode: 'issue', tab: 'takeoff', takeoff: { areas: [], client: '', notes: '', history: [] }, settings: mergeSettings(), dirty: false, busy: false, msg: null };

function toast(text, kind) { state.msg = { text, kind: kind || 'ok' }; render(); setTimeout(() => { state.msg = null; render(); }, 4000); }

async function call(fn, payload) {
  state.busy = true; render();
  try { return await invoke(fn, payload || {}); }
  catch (e) { toast(e.message || String(e), 'err'); throw e; }
  finally { state.busy = false; render(); }
}

function liveQuote() { return state.takeoff.areas.length ? buildQuote(state.takeoff, state.settings) : null; }

function areaRow(a, i) {
  const needsH = a.type === 'paint_walls';
  return '<tr data-i="' + i + '">' +
    '<td><input data-f="name" value="' + esc(a.name) + '" placeholder="Living room"></td>' +
    '<td><select data-f="type">' + Object.entries(JOB_TYPES).map(([k, v]) => '<option value="' + k + '"' + (a.type === k ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select></td>' +
    '<td><input data-f="length" type="number" step="0.01" min="0" value="' + esc(a.length) + '" class="num"></td>' +
    '<td><input data-f="width" type="number" step="0.01" min="0" value="' + esc(a.width) + '" class="num"></td>' +
    '<td>' + (needsH ? '<input data-f="height" type="number" step="0.01" min="0" value="' + esc(a.height) + '" class="num">' : '<span class="dim">—</span>') + '</td>' +
    '<td>' + (needsH ? '<input data-f="openings" type="number" step="0.01" min="0" value="' + esc(a.openings || 0) + '" class="num">' : '<span class="dim">—</span>') + '</td>' +
    '<td><button class="icon" data-act="del" title="Remove">✕</button></td></tr>';
}

function quoteHtml(q) {
  if (!q) return '<p class="dim">Add areas in the Takeoff tab to see materials and price.</p>';
  if (!q.ok) return '<div class="banner err">' + q.errors.map(esc).join('<br>') + '</div>';
  const cur = q.currency;
  const s = q.summary;
  let h = '';
  if (q.missingPrices.length) h += '<div class="banner warn"><b>' + q.missingPrices.length + ' price(s) not set.</b> Totals exclude them. Set them in <a href="#" data-act="tab" data-tab="prices">Price list</a>.</div>';
  h += '<div class="cards">' +
    '<div class="card"><div class="k">Materials</div><div class="v">' + money(s.materials, cur) + '</div></div>' +
    '<div class="card"><div class="k">Labor</div><div class="v">' + money(s.labor, cur) + '</div></div>' +
    '<div class="card"><div class="k">Overhead & profit ' + s.marginPercent + '%</div><div class="v">' + money(s.margin, cur) + '</div></div>' +
    '<div class="card"><div class="k">Tax ' + s.taxPercent + '%</div><div class="v">' + money(s.tax, cur) + '</div></div>' +
    '<div class="card total"><div class="k">Total</div><div class="v">' + money(s.total, cur) + '</div></div></div>';
  h += '<table class="grid"><thead><tr><th>Item</th><th class="r">Qty</th><th>Unit</th><th class="r">Unit price</th><th class="r">Total</th></tr></thead><tbody>';
  for (const l of q.materialLines.concat(q.laborLines)) h += '<tr><td>' + esc(l.name) + '</td><td class="r">' + l.qty + '</td><td>' + l.unit + '</td><td class="r">' + money(l.unitPrice, cur) + '</td><td class="r">' + money(l.total, cur) + '</td></tr>';
  h += '</tbody></table><p class="dim small">Quantities include ' + s.wastePercent + '% waste, rounded up to full commercial units (panels, boards, 3.05 m profiles, gallons).</p>';
  h += '<details><summary>Per-area breakdown</summary><table class="grid"><thead><tr><th>Area</th><th>Job</th><th class="r">m²</th><th>Materials</th></tr></thead><tbody>' +
    q.perArea.map((a) => '<tr><td>' + esc(a.name) + '</td><td>' + esc(JOB_TYPES[a.type]) + '</td><td class="r">' + a.measure.workArea + '</td><td>' + Object.entries(a.items).map(([k, v]) => v + ' ' + MATERIALS[k].unit + ' ' + esc(MATERIALS[k].name)).join('<br>') + '</td></tr>').join('') + '</tbody></table></details>';
  return h;
}

function pricesHtml() {
  const s = state.settings;
  const num = (path, v, step) => '<input type="number" min="0" step="' + (step || '0.01') + '" data-s="' + path + '" value="' + esc(v === undefined || v === null ? '' : v) + '" class="num" placeholder="not set">';
  let h = '<p class="dim">Your team\'s own prices. Shared by every work item. Empty = not set (shown as a warning on quotes, never guessed).</p>';
  h += '<div class="row3"><label>Currency<input data-s="currency" value="' + esc(s.currency) + '" maxlength="4"></label><label>Tax %' + num('taxPercent', s.taxPercent) + '</label><label>Overhead & profit %' + num('marginPercent', s.marginPercent) + '</label><label>Waste %' + num('wastePercent', s.wastePercent) + '</label></div>';
  h += '<h4>Materials</h4><table class="grid"><thead><tr><th>Material</th><th>Unit</th><th class="r">Unit price (' + esc(s.currency) + ')</th></tr></thead><tbody>' +
    Object.entries(MATERIALS).map(([k, m]) => '<tr><td>' + esc(m.name) + '</td><td>' + m.unit + '</td><td class="r">' + num('prices.' + k, s.prices[k]) + '</td></tr>').join('') + '</tbody></table>';
  h += '<h4>Labor (per m²)</h4><table class="grid"><tbody>' + Object.entries(JOB_TYPES).map(([k, v]) => '<tr><td>' + esc(v) + '</td><td class="r">' + num('labor.' + k, s.labor[k]) + '</td></tr>').join('') + '</tbody></table>';
  h += '<details><summary>Calculation rules (advanced)</summary><table class="grid"><tbody>' + Object.entries(s.rules).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="r">' + num('rules.' + k, v, '0.001') + '</td></tr>').join('') + '</tbody></table></details>';
  h += '<div class="actions"><button data-act="samplePrices" title="Fills empty prices with example DOP values so you can try the app. Replace them with your own.">Load example prices (DOP)</button><span class="grow"></span><button class="primary" data-act="saveSettings">Save price list</button></div>';
  return h;
}

function render() {
  const root = $('#root');
  const q = liveQuote();
  const tabs = state.mode === 'admin' ? [] : [['takeoff', 'Takeoff'], ['quote', 'Quote' + (q && q.ok ? ' · ' + state.settings.currency + ' ' + Math.round(q.summary.total).toLocaleString('en-US') : '')], ['prices', 'Price list']];
  let h = '';
  if (state.msg) h += '<div class="toast ' + state.msg.kind + '">' + esc(state.msg.text) + '</div>';
  if (tabs.length) h += '<nav>' + tabs.map(([k, v]) => '<button data-act="tab" data-tab="' + k + '" class="' + (state.tab === k ? 'on' : '') + '">' + esc(v) + '</button>').join('') + (state.busy ? '<span class="spin">Saving…</span>' : '') + '</nav>';
  const tab = state.mode === 'admin' ? 'prices' : state.tab;
  if (tab === 'takeoff') {
    h += '<div class="row2"><label>Client<input data-t="client" value="' + esc(state.takeoff.client) + '" placeholder="Client name"></label><label>Notes on quote<input data-t="notes" value="' + esc(state.takeoff.notes) + '" placeholder="Validity, payment terms…"></label></div>';
    h += '<div class="quick"><input id="quick" placeholder="Quick add: Living 5 x 4 pvc; Bedroom 3.5x3 drywall; Hall walls 6x2 paint walls h 2.6 minus 3"><button data-act="quick">Add</button></div>';
    h += '<table class="grid areas"><thead><tr><th>Area</th><th>Job</th><th>Length m</th><th>Width m</th><th>Wall height m</th><th>Openings m²</th><th></th></tr></thead><tbody>' + state.takeoff.areas.map(areaRow).join('') + '</tbody></table>';
    if (!state.takeoff.areas.length) h += '<p class="dim">No areas yet. Add one, or ask the SiteQuote Estimator agent in Rovo to read the measurements from this work item.</p>';
    h += '<div class="actions"><button data-act="add">+ Add area</button><span class="grow"></span>' + (q && q.ok ? '<span class="sum">' + q.materialLines.length + ' materials · total ' + money(q.summary.total, state.settings.currency) + '</span>' : '') + '<button class="primary" data-act="saveTakeoff"' + (state.dirty ? '' : ' disabled') + '>' + (state.dirty ? 'Save takeoff' : 'Saved') + '</button></div>';
  } else if (tab === 'quote') {
    h += quoteHtml(q);
    if (q && q.ok) h += '<div class="actions"><button data-act="copy">Copy as text</button><span class="grow"></span><button class="primary" data-act="postQuote">Post quote to work item</button></div>';
    const hist = state.takeoff.history || [];
    if (hist.length) h += '<h4>Quotes sent</h4><ul class="hist">' + hist.slice().reverse().map((x) => '<li><b>' + esc(x.ref) + '</b> ' + money(x.total, x.currency) + ' · ' + esc(new Date(x.at).toLocaleString()) + (x.complete ? '' : ' <span class="miss">(incomplete prices)</span>') + '</li>').join('') + '</ul>';
  } else {
    h += pricesHtml();
  }
  root.innerHTML = h;
}

function setPath(obj, path, v) {
  const parts = path.split('.');
  let o = obj;
  while (parts.length > 1) o = o[parts.shift()];
  o[parts[0]] = v;
}

document.addEventListener('input', (e) => {
  const t = e.target;
  const tr = t.closest('tr[data-i]');
  if (tr && t.dataset.f) {
    const a = state.takeoff.areas[Number(tr.dataset.i)];
    a[t.dataset.f] = t.dataset.f === 'name' || t.dataset.f === 'type' ? t.value : t.value === '' ? '' : Number(t.value);
    state.dirty = true;
    if (t.dataset.f === 'type') render(); else updateSummaryOnly();
  } else if (t.dataset.t) { state.takeoff[t.dataset.t] = t.value; state.dirty = true; updateSummaryOnly(); }
  else if (t.dataset.s) {
    const p = t.dataset.s;
    setPath(state.settings, p, p === 'currency' ? t.value.toUpperCase() : t.value === '' ? null : Number(t.value));
  }
});
document.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') render(); });

function updateSummaryOnly() {
  const q = liveQuote();
  const sum = $('.sum');
  const btn = $('[data-act="saveTakeoff"]');
  if (btn) { btn.disabled = !state.dirty; btn.textContent = state.dirty ? 'Save takeoff' : 'Saved'; }
  if (sum) sum.innerHTML = q && q.ok ? q.materialLines.length + ' materials · total ' + money(q.summary.total, state.settings.currency) : (q ? '<span class="miss">' + esc(q.errors[0]) + '</span>' : '');
  const nav = $('nav button[data-tab="quote"]');
  if (nav) nav.textContent = 'Quote' + (q && q.ok ? ' · ' + state.settings.currency + ' ' + Math.round(q.summary.total).toLocaleString('en-US') : '');
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  e.preventDefault();
  const act = b.dataset.act;
  if (act === 'tab') { state.tab = b.dataset.tab; render(); }
  else if (act === 'add') { state.takeoff.areas.push({ name: '', type: 'pvc_ceiling', length: '', width: '' }); state.dirty = true; render(); }
  else if (act === 'del') { state.takeoff.areas.splice(Number(b.closest('tr').dataset.i), 1); state.dirty = true; render(); }
  else if (act === 'quick') {
    const { areas, errors } = parseAreas($('#quick').value);
    state.takeoff.areas.push(...areas); if (areas.length) state.dirty = true;
    render();
    if (errors.length) toast(errors.join(' '), 'err'); else if (areas.length) toast('Added ' + areas.length + ' area(s)');
  } else if (act === 'saveTakeoff') {
    const res = await call('saveTakeoff', { areas: state.takeoff.areas, client: state.takeoff.client, notes: state.takeoff.notes });
    if (res.ok) { state.takeoff = res.takeoff; state.dirty = false; toast('Takeoff saved'); } else toast(res.errors.join(' · '), 'err');
  } else if (act === 'postQuote') {
    if (state.dirty) { const r = await call('saveTakeoff', { areas: state.takeoff.areas, client: state.takeoff.client, notes: state.takeoff.notes }); if (!r.ok) return toast(r.errors.join(' · '), 'err'); state.dirty = false; }
    const res = await call('postQuote');
    if (res.ok) { state.takeoff = res.takeoff; toast('Quote ' + res.ref + ' posted as a comment on this work item'); } else toast(res.errors.join(' · '), 'err');
  } else if (act === 'copy') {
    const txt = quoteToText(liveQuote());
    try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch (_) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied'); }
  } else if (act === 'samplePrices') {
    for (const [k, v] of Object.entries(SAMPLE_PRICES.prices)) if (state.settings.prices[k] == null) state.settings.prices[k] = v;
    for (const [k, v] of Object.entries(SAMPLE_PRICES.labor)) if (state.settings.labor[k] == null) state.settings.labor[k] = v;
    render(); toast('Example prices loaded. Replace them with your supplier prices, then Save.');
  } else if (act === 'saveSettings') {
    try { state.settings = mergeSettings(await call('saveSettings', { settings: state.settings })); toast('Price list saved for the whole site'); } catch (_) {}
  }
});

(async function init() {
  try { await view.theme.enable(); } catch (_) {}
  const ctx = await view.getContext();
  state.mode = ctx.moduleKey === 'sitequote-admin' ? 'admin' : 'issue';
  if (state.mode === 'admin') state.settings = mergeSettings(await invoke('getSettings'));
  else {
    const d = await invoke('getIssueData');
    state.takeoff = d.takeoff; state.settings = mergeSettings(d.settings);
    if (!state.takeoff.areas.length) state.tab = 'takeoff';
  }
  render();
})();
