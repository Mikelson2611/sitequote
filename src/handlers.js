import { buildQuote, mergeSettings, parseAreas, quoteToText, validateArea, JOB_TYPES } from './engine.js';
import { quoteToAdf } from './adf.js';

// deps: { store: {get(k), set(k,v)}, jira: {postComment(issueIdOrKey, adf), getIssue(key)} }
export function makeHandlers(deps) {
  const { store, jira } = deps;
  const settingsKey = 'settings';
  const takeoffKey = (issueId) => 'takeoff:' + issueId;

  async function getSettings() {
    return mergeSettings(await store.get(settingsKey));
  }

  async function saveSettings(settings, accountId) {
    const s = mergeSettings(settings);
    for (const k of ['taxPercent', 'marginPercent', 'wastePercent']) {
      const v = Number(s[k]);
      if (!(v >= 0 && v <= 100)) throw new Error(k + ' must be between 0 and 100');
      s[k] = v;
    }
    for (const [k, v] of Object.entries(s.prices)) {
      if (v === '' || v === null) { delete s.prices[k]; continue; }
      if (!(Number(v) >= 0)) throw new Error('Invalid price for ' + k);
      s.prices[k] = Number(v);
    }
    for (const [k, v] of Object.entries(s.labor)) {
      if (v === '' || v === null) { delete s.labor[k]; continue; }
      if (!(Number(v) >= 0)) throw new Error('Invalid labor price for ' + k);
      s.labor[k] = Number(v);
    }
    s.updatedAt = new Date().toISOString();
    s.updatedBy = accountId || null;
    await store.set(settingsKey, s);
    return s;
  }

  async function getIssueData(issueId) {
    const settings = await getSettings();
    const takeoff = (await store.get(takeoffKey(issueId))) || { areas: [], client: '', notes: '', history: [] };
    const quote = takeoff.areas.length ? buildQuote(takeoff, settings) : null;
    return { takeoff, settings, quote };
  }

  async function saveTakeoff(issueId, input, accountId) {
    const prev = (await store.get(takeoffKey(issueId))) || { history: [] };
    const areas = (input.areas || []).map((a) => ({
      name: String(a.name || '').slice(0, 80),
      type: a.type,
      length: Number(a.length),
      width: Number(a.width),
      ...(a.height !== undefined && a.height !== '' ? { height: Number(a.height) } : {}),
      ...(a.openings !== undefined && a.openings !== '' ? { openings: Number(a.openings) } : {})
    }));
    const errors = areas.flatMap(validateArea);
    if (errors.length) return { ok: false, errors };
    const takeoff = {
      areas,
      client: String(input.client || '').slice(0, 120),
      notes: String(input.notes || '').slice(0, 1000),
      history: prev.history || [],
      updatedAt: new Date().toISOString(),
      updatedBy: accountId || null
    };
    await store.set(takeoffKey(issueId), takeoff);
    return { ok: true, ...(await getIssueData(issueId)) };
  }

  async function postQuote(issueId, issueKey, accountId) {
    const { takeoff, settings } = await getIssueData(issueId);
    if (!takeoff.areas.length) return { ok: false, errors: ['Add at least one area first'] };
    const quote = buildQuote(takeoff, settings);
    if (!quote.ok) return quote;
    // Next number = 1 + the highest Q number found in the stored history AND in existing
    // SiteQuote quote comments on the work item (comments survive storage resets / other environments).
    let maxN = Number(takeoff.quoteSeq) || 0;
    for (const x of takeoff.history || []) {
      const m = String(x.ref || '').match(/-Q(\d+)$/);
      if (m) maxN = Math.max(maxN, Number(m[1]));
    }
    if (jira.listQuoteNumbers) {
      try {
        for (const n of await jira.listQuoteNumbers(issueKey)) maxN = Math.max(maxN, n);
      } catch (e) {
        console.error('listQuoteNumbers failed', e && e.message);
      }
    }
    const number = maxN + 1;
    takeoff.quoteSeq = number;
    const ref = issueKey + '-Q' + number;
    await jira.postComment(issueKey, quoteToAdf(quote, { ref, client: takeoff.client, notes: takeoff.notes }));
    takeoff.history = [...(takeoff.history || []), { ref, total: quote.summary.total, currency: quote.currency, complete: quote.complete, at: new Date().toISOString(), by: accountId || null }].slice(-50);
    await store.set(takeoffKey(issueId), takeoff);
    return { ok: true, ref, quote, takeoff };
  }

  // Rovo action: estimate from free text, no side effects
  async function rovoEstimate(payload) {
    const { areas, errors } = parseAreas(payload.areas);
    if (!areas.length) return 'I could not read any area. ' + errors.join(' ') + ' Expected format per area: "<name> <length> x <width> <job type> [h <height>] [minus <openings m2>]". Job types: ' + Object.keys(JOB_TYPES).join(', ');
    const q = buildQuote({ areas }, await getSettings());
    return (errors.length ? 'Skipped: ' + errors.join(' ') + '\n' : '') + quoteToText(q);
  }

  // Rovo action: save a takeoff on the current (or given) issue
  async function rovoSaveTakeoff(payload, accountId) {
    const ctx = (payload.context && payload.context.jira) || {};
    let issueId = ctx.issueId;
    const issueKey = payload.issueKey || ctx.issueKey;
    if (!issueKey && !issueId) return 'Tell me which Jira work item to save the takeoff on (issue key).';
    if (!issueId || payload.issueKey) issueId = (await jira.getIssue(issueKey)).id;
    const { areas, errors } = parseAreas(payload.areas);
    if (!areas.length) return 'No valid areas. ' + errors.join(' ');
    const res = await saveTakeoff(issueId, { areas, client: payload.client || '' }, accountId);
    if (!res.ok) return 'Not saved: ' + res.errors.join('; ');
    return 'Saved ' + areas.length + ' area(s) on ' + issueKey + '.\n' + quoteToText(res.quote);
  }

  async function rovoGetQuote(payload) {
    const ctx = (payload.context && payload.context.jira) || {};
    const issueKey = payload.issueKey || ctx.issueKey;
    if (!issueKey) return 'Tell me which Jira work item (issue key).';
    const issueId = payload.issueKey ? (await jira.getIssue(issueKey)).id : (ctx.issueId || (await jira.getIssue(issueKey)).id);
    const { quote, takeoff } = await getIssueData(issueId);
    if (!quote) return issueKey + ' has no takeoff yet.';
    const hist = (takeoff.history || []).map((h) => h.ref + ' ' + h.currency + ' ' + h.total + ' (' + h.at.slice(0, 10) + ')').join(', ');
    return quoteToText(quote) + (hist ? '\nQuotes already sent: ' + hist : '');
  }

  return { getSettings, saveSettings, getIssueData, saveTakeoff, postQuote, rovoEstimate, rovoSaveTakeoff, rovoGetQuote };
}
