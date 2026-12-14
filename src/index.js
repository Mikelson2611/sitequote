import Resolver from '@forge/resolver';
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
  async getIssue(issueKey) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary`);
    if (!res.ok) throw new Error('Issue ' + issueKey + ' not found or no access (' + res.status + ')');
    return res.json();
  }
};

const h = makeHandlers({ store: { get: (k) => kvs.get(k), set: (k, v) => kvs.set(k, v) }, jira });
const resolver = new Resolver();
const issueOf = (context) => (context.extension && context.extension.issue) || {};

resolver.define('getSettings', () => h.getSettings());
resolver.define('saveSettings', ({ payload, context }) => h.saveSettings(payload.settings, context.accountId));
resolver.define('getIssueData', ({ context }) => h.getIssueData(issueOf(context).id));
resolver.define('saveTakeoff', ({ payload, context }) => h.saveTakeoff(issueOf(context).id, payload, context.accountId));
resolver.define('postQuote', ({ context }) => h.postQuote(issueOf(context).id, issueOf(context).key, context.accountId));

export const handler = resolver.getDefinitions();
export const estimate = (payload) => h.rovoEstimate(payload);
export const saveTakeoffAction = (payload, context) => h.rovoSaveTakeoff(payload, context && context.principal ? context.principal.accountId : null);
export const getQuoteAction = (payload) => h.rovoGetQuote(payload);
