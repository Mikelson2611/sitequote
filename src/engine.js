// SiteQuote calculation engine. Pure functions, no Forge dependencies.
// All dimensions in meters. Rules of thumb are explicit, documented and editable in settings.

export const JOB_TYPES = {
  pvc_ceiling: 'PVC ceiling (cielo raso / plafón PVC)',
  drywall_ceiling: 'Gypsum board ceiling (plafón de yeso)',
  acoustic_ceiling: 'Suspended 2x2 ceiling (plafón suspendido 61x61)',
  paint_walls: 'Paint walls (pintura de paredes)',
  paint_ceiling: 'Paint ceiling (pintura de techo)'
};

// Material catalog: standard commercial sizes. Prices are NOT included: each team sets its own.
export const MATERIALS = {
  pvc_panel: { name: 'PVC panel 0.25 x 5.95 m', unit: 'pc' },
  pvc_molding: { name: 'PVC perimeter molding 5.95 m', unit: 'pc' },
  furring_3m: { name: 'Metal furring channel / omega 3.05 m', unit: 'pc' },
  screw_panel: { name: 'Pan-head screw / clip for panels', unit: 'pc' },
  anchor: { name: 'Anchor + screw (ceiling fixing)', unit: 'pc' },
  gypsum_board: { name: 'Gypsum board 1/2" 1.22 x 2.44 m', unit: 'pc' },
  carrier_3m: { name: 'Main carrier channel 1-1/2" 3.05 m', unit: 'pc' },
  hanger_wire: { name: 'Hanger wire point (wire + anchor)', unit: 'pc' },
  wall_angle_3m: { name: 'Wall angle 3.05 m', unit: 'pc' },
  drywall_screw: { name: 'Drywall screw 1"', unit: 'pc' },
  joint_compound: { name: 'Joint compound', unit: 'kg' },
  joint_tape: { name: 'Joint tape', unit: 'm' },
  acoustic_tile: { name: 'Ceiling tile 61 x 61 cm', unit: 'pc' },
  main_tee: { name: 'Main tee 3.66 m', unit: 'pc' },
  cross_tee_4: { name: 'Cross tee 1.22 m', unit: 'pc' },
  cross_tee_2: { name: 'Cross tee 0.61 m', unit: 'pc' },
  paint_gal: { name: 'Paint', unit: 'gal' },
  primer_gal: { name: 'Primer / sealer', unit: 'gal' }
};

export const DEFAULT_SETTINGS = {
  currency: 'DOP',
  taxPercent: 18,          // ITBIS in the Dominican Republic; set 0 if not applicable
  marginPercent: 20,       // overhead + profit applied to materials + labor
  wastePercent: 10,
  rules: {
    pvcBattenSpacing: 0.5,     // m between battens under PVC panels
    drywallFurringSpacing: 0.406, // 16 in
    carrierSpacing: 1.22,      // 4 ft
    hangerSpacing: 1.22,
    anchorSpacing: 0.6,
    drywallScrewsPerBoard: 32,
    jointCompoundKgPerM2: 0.7,
    jointTapeMPerM2: 1.3,
    paintCoveragePerGalM2: 35, // per coat
    paintCoats: 2,
    primerCoats: 1
  },
  prices: {},   // materialKey -> unit price (set by the team)
  labor: {}     // jobType -> labor price per m2 (set by the team)
};


// Optional starter values so a new team can try the app immediately. These are EXAMPLE prices (DOP, Dominican Republic
// 2026, approximate) that the user loads explicitly with a button and must replace with their own supplier prices.
export const SAMPLE_PRICES = {
  prices: { pvc_panel: 450, pvc_molding: 250, furring_3m: 180, screw_panel: 2, anchor: 10, gypsum_board: 550, carrier_3m: 260, hanger_wire: 25, wall_angle_3m: 120, drywall_screw: 1.5, joint_compound: 60, joint_tape: 5, acoustic_tile: 120, main_tee: 350, cross_tee_4: 110, cross_tee_2: 60, paint_gal: 1200, primer_gal: 900 },
  labor: { pvc_ceiling: 250, drywall_ceiling: 350, acoustic_ceiling: 200, paint_walls: 80, paint_ceiling: 100 }
};

const ceil = Math.ceil;
const r2 = (n) => Math.round(n * 100) / 100;

export function mergeSettings(s) {
  const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  if (!s) return base;
  return Object.assign(base, s, {
    rules: Object.assign(base.rules, s.rules || {}),
    prices: Object.assign({}, s.prices || {}),
    labor: Object.assign({}, s.labor || {})
  });
}

export function validateArea(a) {
  const errors = [];
  if (!a || typeof a !== 'object') return ['Area is empty'];
  if (!JOB_TYPES[a.type]) errors.push('Unknown job type: ' + a.type);
  for (const k of ['length', 'width']) {
    const v = Number(a[k]);
    if (!(v > 0) || v > 500) errors.push((a.name || 'Area') + ': ' + k + ' must be between 0 and 500 m');
  }
  if (a.type === 'paint_walls') {
    const h = Number(a.height);
    if (!(h > 0) || h > 30) errors.push((a.name || 'Area') + ': height is required for wall painting (0-30 m)');
    const op = Number(a.openings || 0);
    if (op < 0) errors.push((a.name || 'Area') + ': openings cannot be negative');
  }
  return errors;
}

// Returns { measure: {area, perimeter, ...}, items: {materialKey: qty} }
export function takeoffArea(a, settings) {
  const s = mergeSettings(settings);
  const R = s.rules;
  const w = 1 + (Number(s.wastePercent) || 0) / 100;
  const L = Math.max(Number(a.length), Number(a.width));
  const W = Math.min(Number(a.length), Number(a.width));
  const area = L * W;
  const perimeter = 2 * (L + W);
  const items = {};
  const add = (k, q) => { if (q > 0) items[k] = (items[k] || 0) + q; };
  let workArea = area;

  if (a.type === 'pvc_ceiling') {
    const panelW = 0.25, panelL = 5.95;
    const rows = ceil(L / panelW);              // panels run across the short side
    let panels;
    if (W <= panelL) {
      const perPanel = Math.floor(panelL / W);   // how many row pieces one 5.95 m panel yields
      panels = ceil(rows / perPanel);
    } else {
      panels = rows * ceil(W / panelL);
    }
    add('pvc_panel', ceil(panels * w));
    add('pvc_molding', ceil((perimeter * w) / 5.95));
    const battens = ceil(W / R.pvcBattenSpacing) + 1; // battens run along the long side
    add('furring_3m', ceil((battens * L * w) / 3.05));
    add('screw_panel', ceil(rows * battens * w));
    add('anchor', ceil(battens * (ceil(L / R.anchorSpacing) + 1) * w));
  } else if (a.type === 'drywall_ceiling') {
    const boardArea = 1.22 * 2.44;
    const boards = ceil((area * w) / boardArea);
    add('gypsum_board', boards);
    const furring = ceil(W / R.drywallFurringSpacing) + 1;
    add('furring_3m', ceil((furring * L * w) / 3.05));
    const carriers = ceil(L / R.carrierSpacing) + 1;
    add('carrier_3m', ceil((carriers * W * w) / 3.05));
    add('hanger_wire', ceil(carriers * (ceil(W / R.hangerSpacing) + 1)));
    add('wall_angle_3m', ceil((perimeter * w) / 3.05));
    add('drywall_screw', ceil(boards * R.drywallScrewsPerBoard));
    add('joint_compound', ceil(area * R.jointCompoundKgPerM2 * w));
    add('joint_tape', ceil(area * R.jointTapeMPerM2 * w));
  } else if (a.type === 'acoustic_ceiling') {
    add('acoustic_tile', ceil((area * w) / (0.61 * 0.61)));
    const mains = ceil(W / 1.22) + 1;
    add('main_tee', ceil((mains * L * w) / 3.66));
    add('cross_tee_4', ceil((area * w) / (1.22 * 0.61)));
    add('cross_tee_2', ceil((area * w) / (1.22 * 1.22)));
    add('wall_angle_3m', ceil((perimeter * w) / 3.05));
    add('hanger_wire', ceil(mains * (ceil(L / R.hangerSpacing) + 1)));
  } else if (a.type === 'paint_walls') {
    const wall = Math.max(0, perimeter * Number(a.height) - Number(a.openings || 0));
    workArea = wall;
    add('paint_gal', ceil((wall * R.paintCoats * w) / R.paintCoveragePerGalM2));
    if (R.primerCoats > 0) add('primer_gal', ceil((wall * R.primerCoats * w) / R.paintCoveragePerGalM2));
  } else if (a.type === 'paint_ceiling') {
    add('paint_gal', ceil((area * R.paintCoats * w) / R.paintCoveragePerGalM2));
    if (R.primerCoats > 0) add('primer_gal', ceil((area * R.primerCoats * w) / R.paintCoveragePerGalM2));
  }
  return { measure: { area: r2(area), perimeter: r2(perimeter), workArea: r2(workArea) }, items };
}

export function buildQuote(takeoff, settings) {
  const s = mergeSettings(settings);
  const areas = (takeoff && takeoff.areas) || [];
  const errors = [];
  areas.forEach((a) => errors.push(...validateArea(a)));
  if (errors.length) return { ok: false, errors };

  const totals = {};
  const laborByType = {};
  const perArea = areas.map((a) => {
    const t = takeoffArea(a, s);
    for (const [k, q] of Object.entries(t.items)) totals[k] = (totals[k] || 0) + q;
    laborByType[a.type] = (laborByType[a.type] || 0) + t.measure.workArea;
    return { name: a.name || JOB_TYPES[a.type], type: a.type, measure: t.measure, items: t.items };
  });

  const missingPrices = [];
  const materialLines = Object.entries(totals).map(([k, qty]) => {
    const p = s.prices[k];
    const price = p === undefined || p === null || p === '' ? null : Number(p);
    if (price === null) missingPrices.push(MATERIALS[k].name);
    return { key: k, name: MATERIALS[k].name, unit: MATERIALS[k].unit, qty, unitPrice: price, total: price === null ? null : r2(qty * price) };
  });
  const laborLines = Object.entries(laborByType).map(([type, m2]) => {
    const p = s.labor[type];
    const price = p === undefined || p === null || p === '' ? null : Number(p);
    if (price === null) missingPrices.push('Labor: ' + JOB_TYPES[type]);
    return { type, name: 'Labor: ' + JOB_TYPES[type], unit: 'm2', qty: r2(m2), unitPrice: price, total: price === null ? null : r2(m2 * price) };
  });
  const sum = (ls) => r2(ls.reduce((acc, l) => acc + (l.total || 0), 0));
  const materials = sum(materialLines);
  const labor = sum(laborLines);
  const margin = r2(((materials + labor) * (Number(s.marginPercent) || 0)) / 100);
  const subtotal = r2(materials + labor + margin);
  const tax = r2((subtotal * (Number(s.taxPercent) || 0)) / 100);
  return {
    ok: true,
    currency: s.currency,
    perArea,
    materialLines,
    laborLines,
    missingPrices,
    complete: missingPrices.length === 0,
    summary: { materials, labor, margin, marginPercent: s.marginPercent, subtotal, tax, taxPercent: s.taxPercent, total: r2(subtotal + tax), wastePercent: s.wastePercent }
  };
}

// Parses compact text such as:
// "Living room 5 x 4 pvc_ceiling; Bedroom 3.5x3 drywall; Hall walls 6x2 h2.6 paint walls minus 3.2"
const TYPE_ALIASES = [
  [/acoustic|suspend|2x2|61x61|tile|losa/i, 'acoustic_ceiling'],
  [/pvc/i, 'pvc_ceiling'],
  [/drywall|gypsum|yeso|sheetrock|plafon|plafón/i, 'drywall_ceiling'],
  [/paint.*wall|pintura.*pared|walls|paredes/i, 'paint_walls'],
  [/paint|pintura/i, 'paint_ceiling']
];
export function parseAreas(text) {
  if (!text || typeof text !== 'string') return { areas: [], errors: ['No areas given'] };
  const trimmed = text.trim();
  if (trimmed.startsWith('[')) {
    try { const arr = JSON.parse(trimmed); return { areas: arr, errors: [] }; } catch (e) { return { areas: [], errors: ['Invalid JSON'] }; }
  }
  const areas = [], errors = [];
  for (const raw of trimmed.split(/[;\n]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const dims = part.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i);
    if (!dims) { errors.push('No dimensions (L x W) in: "' + part + '"'); continue; }
    let type = JOB_TYPES[part.match(/\b(pvc_ceiling|drywall_ceiling|acoustic_ceiling|paint_walls|paint_ceiling)\b/)?.[1]] ? part.match(/\b(pvc_ceiling|drywall_ceiling|acoustic_ceiling|paint_walls|paint_ceiling)\b/)[1] : null;
    if (!type) for (const [re, t] of TYPE_ALIASES) if (re.test(part)) { type = t; break; }
    if (!type) { errors.push('No job type in: "' + part + '"'); continue; }
    const num = (s) => Number(String(s).replace(',', '.'));
    const h = part.match(/\b(?:h|height|alto|altura)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
    const op = part.match(/\b(?:minus|openings|menos|huecos)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
    const name = part.slice(0, dims.index).replace(/[:\-–]+\s*$/, '').trim() || ('Area ' + (areas.length + 1));
    const a = { name, type, length: num(dims[1]), width: num(dims[2]) };
    if (h) a.height = num(h[1]);
    if (op) a.openings = num(op[1]);
    areas.push(a);
  }
  return { areas, errors };
}

export function quoteToText(q) {
  if (!q.ok) return 'Cannot calculate: ' + q.errors.join('; ');
  const f = (n) => (n === null ? 'price not set' : q.currency + ' ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const lines = [];
  lines.push('Areas:');
  q.perArea.forEach((a) => lines.push('- ' + a.name + ' (' + JOB_TYPES[a.type] + '): ' + a.measure.workArea + ' m2'));
  lines.push('Materials (incl. ' + q.summary.wastePercent + '% waste):');
  q.materialLines.forEach((l) => lines.push('- ' + l.qty + ' ' + l.unit + ' ' + l.name + ' = ' + f(l.total)));
  q.laborLines.forEach((l) => lines.push('- ' + l.name + ' ' + l.qty + ' m2 = ' + f(l.total)));
  lines.push('Materials ' + f(q.summary.materials) + ' | Labor ' + f(q.summary.labor) + ' | Margin ' + f(q.summary.margin) + ' | Tax ' + f(q.summary.tax) + ' | TOTAL ' + f(q.summary.total));
  if (q.missingPrices.length) lines.push('WARNING: prices not set for: ' + q.missingPrices.join(', ') + '. Totals exclude them.');
  return lines.join('\n');
}
