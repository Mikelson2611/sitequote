import { makeResolver } from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { makeHandlers } from './handlers.js';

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
  // Numbers of SiteQuote quotes already posted as comments on this work item.
  async listQuoteNumbers(issueKey) {
    const nums = [];
    const re = new RegExp('Quote\\s+' + issueKey.replace(/[^A-Za-z0-9-]/g, '') + '-Q(\\d+)', 'g');
    let startAt = 0;
    for (let page = 0; page < 20; page++) {
      const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment?startAt=${startAt}&maxResults=100`);
      if (!res.ok) throw new Error('Jira comments failed: ' + res.status);
      const data = await res.json();
      for (const c of data.comments || []) {
        const body = typeof c.body === 'string' ? c.body : JSON.stringify(c.body || '');
        for (const m of body.matchAll(re)) nums.push(Number(m[1]));
      }
      startAt += (data.comments || []).length;
      if (!data.comments || !data.comments.length || startAt >= (data.total || 0)) break;
    }
    return nums;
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

