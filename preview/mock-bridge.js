// LOCAL PREVIEW ONLY: replaces @forge/bridge so the real app code runs outside Jira.
// Storage = localStorage, Jira comments = rendered by the harness page.
import { makeHandlers } from '../src/handlers.js';
const store = {
  get: async (k) => { const v = localStorage.getItem('sq:' + k); return v ? JSON.parse(v) : undefined; },
  set: async (k, v) => { localStorage.setItem('sq:' + k, JSON.stringify(v)); }
};
const jira = {
  postComment: async (key, adf) => { window.parent.postMessage({ type: 'comment', key, adf }, '*'); return {}; },
  getIssue: async () => ({ id: '10014' })
};
const h = makeHandlers({ store, jira });
const params = new URLSearchParams(location.search);
const ctx = { moduleKey: params.get('module') || 'sitequote-panel', accountId: 'local', extension: { issue: { id: '10014', key: 'JOB-14' } } };
const map = {
  getSettings: () => h.getSettings(),
  saveSettings: (p) => h.saveSettings(p.settings, 'local'),
  getIssueData: () => h.getIssueData('10014'),
  saveTakeoff: (p) => h.saveTakeoff('10014', p, 'local'),
  postQuote: () => h.postQuote('10014', 'JOB-14', 'local')
};
export const invoke = async (fn, payload) => { await new Promise((r) => setTimeout(r, 250)); return map[fn](payload || {}); };
export const view = { getContext: async () => ctx, theme: { enable: async () => {} } };
