import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takeoffArea, buildQuote, parseAreas, mergeSettings } from '../src/engine.js';
import { makeHandlers } from '../src/handlers.js';
import { quoteToAdf } from '../src/adf.js';

test('PVC ceiling 5 x 4 m', () => {
  const t = takeoffArea({ type: 'pvc_ceiling', length: 5, width: 4 });
  assert.equal(t.measure.area, 20);
  assert.equal(t.items.pvc_panel, 22);   // 20 rows of 0.25 m, one 5.95 m panel per row, +10% waste
  assert.equal(t.items.pvc_molding, 4);  // 18 m perimeter +10% / 5.95
  assert.equal(t.items.furring_3m, 17);  // 9 battens x 5 m +10% / 3.05
});

test('PVC panels are cut efficiently in narrow rooms', () => {
  const t = takeoffArea({ type: 'pvc_ceiling', length: 4, width: 2 }, { wastePercent: 0 });
  assert.equal(t.items.pvc_panel, 8); // 16 rows of 2 m, 2 pieces per 5.95 m panel
});

test('Gypsum ceiling 4 x 3 m', () => {
  const t = takeoffArea({ type: 'drywall_ceiling', length: 4, width: 3 });
  assert.equal(t.items.gypsum_board, 5);
  assert.equal(t.items.drywall_screw, 160);
  assert.equal(t.items.wall_angle_3m, 6);
});

test('Wall painting subtracts openings and uses coats + primer', () => {
  const t = takeoffArea({ type: 'paint_walls', length: 4, width: 3, height: 2.5, openings: 2 });
  assert.equal(t.measure.workArea, 33);
  assert.equal(t.items.paint_gal, 3);
  assert.equal(t.items.primer_gal, 2);
});

test('Suspended ceiling 6 x 5 m', () => {
  const t = takeoffArea({ type: 'acoustic_ceiling', length: 6, width: 5 });
  assert.equal(t.items.acoustic_tile, 89);
});

test('Quote totals, margin, tax and missing prices', () => {
  const s = mergeSettings({ taxPercent: 18, marginPercent: 10, wastePercent: 0, prices: { gypsum_board: 500 }, labor: { drywall_ceiling: 100 } });
  const q = buildQuote({ areas: [{ name: 'Office', type: 'drywall_ceiling', length: 2.44, width: 1.22 }] }, s);
  assert.ok(q.ok);
  assert.equal(q.materialLines.find((l) => l.key === 'gypsum_board').total, 500);
  assert.equal(q.summary.labor, 298); // 2.98 m2 x 100
  assert.equal(q.summary.margin, 79.8);
  assert.equal(q.summary.total, 1035.8);
  assert.ok(q.missingPrices.length > 0);
  assert.equal(q.complete, false);
});

test('Invalid areas are rejected', () => {
  const q = buildQuote({ areas: [{ type: 'paint_walls', length: 3, width: 0 }] }, {});
  assert.equal(q.ok, false);
  assert.equal(q.errors.length, 2);
});

test('parseAreas understands English and Spanish shorthand', () => {
  const { areas, errors } = parseAreas('Sala 5 x 4 pvc; Habitación 3,5x3 plafón de yeso; Pasillo 6x2 pintura paredes altura 2.6 menos 3; Oficina 6x5 suspendido');
  assert.deepEqual(errors, []);
  assert.deepEqual(areas.map((a) => a.type), ['pvc_ceiling', 'drywall_ceiling', 'paint_walls', 'acoustic_ceiling']);
  assert.equal(areas[1].length, 3.5);
  assert.equal(areas[2].height, 2.6);
  assert.equal(areas[2].openings, 3);
  assert.equal(areas[0].name, 'Sala');
});

test('handlers: save takeoff, post quote comment, history and Rovo actions', async () => {
  const db = new Map();
  const posted = [];
  const h = makeHandlers({
    store: { get: async (k) => db.get(k), set: async (k, v) => { db.set(k, v); } },
    jira: { postComment: async (key, adf) => { posted.push({ key, adf }); return {}; }, getIssue: async () => ({ id: '10001' }) }
  });
  await h.saveSettings({ prices: { pvc_panel: 450 }, labor: { pvc_ceiling: 250 } }, 'acc');
  const r = await h.saveTakeoff('10001', { areas: [{ name: 'Sala', type: 'pvc_ceiling', length: 5, width: 4 }], client: 'Ana' }, 'acc');
  assert.ok(r.ok);
  const p = await h.postQuote('10001', 'JOB-1', 'acc');
  assert.equal(p.ref, 'JOB-1-Q1');
  assert.equal(posted[0].key, 'JOB-1');
  assert.equal(posted[0].adf.type, 'doc');
  const p2 = await h.postQuote('10001', 'JOB-1', 'acc');
  assert.equal(p2.ref, 'JOB-1-Q2');
  const est = await h.rovoEstimate({ areas: 'Sala 5x4 pvc' });
  assert.match(est, /22 pc PVC panel/);
  const saved = await h.rovoSaveTakeoff({ areas: 'Cocina 3x3 yeso', context: { jira: { issueKey: 'JOB-1', issueId: '10001' } } }, 'acc');
  assert.match(saved, /Saved 1 area/);
  const got = await h.rovoGetQuote({ context: { jira: { issueKey: 'JOB-1', issueId: '10001' } } });
  assert.match(got, /JOB-1-Q2/);
  await assert.rejects(() => h.saveSettings({ taxPercent: 150 }));
});

test('ADF output is a valid doc with a table', () => {
  const q = buildQuote({ areas: [{ name: 'A', type: 'paint_ceiling', length: 3, width: 3 }] }, {});
  const d = quoteToAdf(q, { ref: 'X-Q1', client: 'C', notes: '' });
  assert.equal(d.version, 1);
  assert.ok(d.content.some((n) => n.type === 'table'));
  assert.ok(d.content.some((n) => n.type === 'panel'));
});

test('quote numbers increment from stored history, quoteSeq and existing quote comments', async () => {
  const db = new Map();
  const posted = [];
  let existing = [1]; // e.g. a Q1 posted by another environment's storage
  const h = makeHandlers({
    store: { get: async (k) => db.get(k), set: async (k, v) => { db.set(k, v); } },
    jira: { postComment: async (key, adf) => { posted.push(adf); }, getIssue: async () => ({ id: '10001' }), listQuoteNumbers: async () => existing }
  });
  await h.saveTakeoff('10001', { areas: [{ name: 'Sala', type: 'pvc_ceiling', length: 5, width: 4 }] });
  assert.equal((await h.postQuote('10001', 'JOB-1')).ref, 'JOB-1-Q2');
  // storage lost: history and seq disappear, but the comments remain
  const saved = db.get('takeoff:10001');
  db.set('takeoff:10001', { ...saved, history: [], quoteSeq: 0 });
  existing = [1, 2];
  assert.equal((await h.postQuote('10001', 'JOB-1')).ref, 'JOB-1-Q3');
  // comment lookup fails: fall back to stored quoteSeq
  db.set('takeoff:10001', { ...db.get('takeoff:10001'), history: [] });
  existing = [];
  assert.equal((await h.postQuote('10001', 'JOB-1')).ref, 'JOB-1-Q4');
  // history truncated at 50 entries still increments
  const t2 = db.get('takeoff:10001');
  db.set('takeoff:10001', { ...t2, quoteSeq: 0 });
  assert.equal((await h.postQuote('10001', 'JOB-1')).ref, 'JOB-1-Q5');
});
