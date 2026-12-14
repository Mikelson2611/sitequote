import { JOB_TYPES } from './engine.js';

const text = (t, marks) => (marks ? { type: 'text', text: String(t), marks } : { type: 'text', text: String(t) });
const p = (...c) => ({ type: 'paragraph', content: c });
const cell = (t, header, strong) => ({ type: header ? 'tableHeader' : 'tableCell', content: [p(text(t, strong ? [{ type: 'strong' }] : undefined))] });
const row = (cells, header) => ({ type: 'tableRow', content: cells.map((c) => cell(c, header)) });

export function money(n, cur) {
  if (n === null || n === undefined) return 'not set';
  return cur + ' ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function quoteToAdf(q, meta) {
  const cur = q.currency;
  const content = [];
  content.push({ type: 'heading', attrs: { level: 3 }, content: [text('Quote ' + meta.ref + (meta.client ? ' · ' + meta.client : ''))] });
  content.push(p(text('Scope: ' + q.perArea.map((a) => a.name + ' (' + JOB_TYPES[a.type] + ', ' + a.measure.workArea + ' m²)').join('; '))));
  const rows = [row(['Item', 'Qty', 'Unit', 'Unit price', 'Total'], true)];
  for (const l of q.materialLines) rows.push(row([l.name, String(l.qty), l.unit, money(l.unitPrice, cur), money(l.total, cur)]));
  for (const l of q.laborLines) rows.push(row([l.name, String(l.qty), l.unit, money(l.unitPrice, cur), money(l.total, cur)]));
  content.push({ type: 'table', attrs: { isNumberColumnEnabled: false, layout: 'default' }, content: rows });
  const s = q.summary;
  content.push(p(
    text('Materials ' + money(s.materials, cur) + ' · Labor ' + money(s.labor, cur) + ' · Overhead & profit (' + s.marginPercent + '%) ' + money(s.margin, cur) + ' · Tax (' + s.taxPercent + '%) ' + money(s.tax, cur) + ' · '),
    text('TOTAL ' + money(s.total, cur), [{ type: 'strong' }])
  ));
  content.push(p(text('Quantities include ' + s.wastePercent + '% waste and are rounded up to full commercial units.', [{ type: 'em' }])));
  if (q.missingPrices.length) {
    content.push({ type: 'panel', attrs: { panelType: 'warning' }, content: [p(text('Prices not set for: ' + q.missingPrices.join(', ') + '. Total excludes these lines.'))] });
  }
  if (meta.notes) content.push(p(text('Notes: ' + meta.notes)));
  return { version: 1, type: 'doc', content };
}
