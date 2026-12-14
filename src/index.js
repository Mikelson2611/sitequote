import { makeResolver } from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { makeHandlers } from './handlers.js';
import { buildQuote, parseAreas, quoteToText } from './engine.js';

const jira = {
  async postComment(issueKey, adf) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adf })
    });
    if (!res.ok) throw new Error('Jira comment failed: ' + res.status + ' ' + (await res.text()));
    return res.json();
  },
  async getIssue(issueKey) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`);
    if (!res.ok) throw new Error('Issue ' + issueKey + ' not found or no access (' + res.status + ')');
    return res.json();
  }
};

const h = makeHandlers({ store: { get: (k) => kvs.get(k), set: (k, v) => kvs.set(k, v) }, jira });
const issueOf = (context) => (context.extension && context.extension.issue) || {};

export const handler = makeResolver({
  getSettings: () => h.getSettings(),
  saveSettings: ({ payload, context }) => h.saveSettings(payload.settings, context.accountId),
  getIssueData: ({ context }) => h.getIssueData(issueOf(context).id),
  saveTakeoff: ({ payload, context }) => h.saveTakeoff(issueOf(context).id, payload, context.accountId),
  postQuote: ({ context }) => h.postQuote(issueOf(context).id, issueOf(context).key, context.accountId)
});
export const estimate = (payload) => h.rovoEstimate(payload);
export const saveTakeoffAction = (payload, context) => h.rovoSaveTakeoff(payload, context && context.principal ? context.principal.accountId : null);
export const getQuoteAction = (payload) => h.rovoGetQuote(payload);

// Web trigger: lets other systems (a website form, WhatsApp bot, spreadsheet script) request an estimate
// and optionally save the takeoff + post the quote on a work item. Runs as the app.
const jiraAsApp = {
  async postComment(issueKey, adf) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ body: adf })
    });
    if (!res.ok) throw new Error('Jira comment failed: ' + res.status + ' ' + (await res.text()));
    return res.json();
  },
  async getIssue(issueKey) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`);
    if (!res.ok) throw new Error('Issue ' + issueKey + ' not found (' + res.status + ')');
    return res.json();
  }
};
const hApp = makeHandlers({ store: { get: (k) => kvs.get(k), set: (k, v) => kvs.set(k, v) }, jira: jiraAsApp });
const reply = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(obj) });

export const webhook = async (request) => {
  try {
    const body = request.body ? JSON.parse(request.body) : {};
    const { areas, errors } = parseAreas(body.areas);
    if (!areas.length) return reply(400, { ok: false, errors });
    if (!body.issueKey) {
      const quote = buildQuote({ areas }, await hApp.getSettings());
      return reply(quote.ok ? 200 : 400, { ...quote, text: quoteToText(quote) });
    }
    const issue = await jiraAsApp.getIssue(body.issueKey);
    const saved = await hApp.saveTakeoff(issue.id, { areas, client: body.client || '', notes: body.notes || '' }, 'webhook');
    if (!saved.ok) return reply(400, saved);
    if (body.post === false) return reply(200, { ok: true, quote: saved.quote });
    const posted = await hApp.postQuote(issue.id, body.issueKey, 'webhook');
    return reply(posted.ok ? 200 : 400, { ok: posted.ok, ref: posted.ref, total: posted.quote && posted.quote.summary.total, complete: posted.quote && posted.quote.complete });
  } catch (e) {
    console.error('webhook failed', e.message);
    return reply(500, { ok: false, error: e.message });
  }
};
