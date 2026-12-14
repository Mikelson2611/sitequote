# Proof of real deployment (2026-12-14)

## forge install list
```
┌──────────────────────────────────────┬─────────────┬──────────────┬───────────────────────────────────┬─────────┬────────────┐
│ Installation ID                      │ Environment │ Installed in │ Connected to                      │ Version │ Status     │
├──────────────────────────────────────┼─────────────┼──────────────┼───────────────────────────────────┼─────────┼────────────┤
│ 72ae564b-46a6-4124-a2aa-a47f6e68b7f9 │ production  │ Site         │ sitequote-dev.atlassian.net: Jira │ 2       │ Up-to-date │
├──────────────────────────────────────┼─────────────┼──────────────┼───────────────────────────────────┼─────────┼────────────┤
│ 7b481adf-951a-429a-99eb-b8e35da94386 │ development │ Site         │ sitequote-dev.atlassian.net: Jira │ 2       │ Up-to-date │
└──────────────────────────────────────┴─────────────┴──────────────┴───────────────────────────────────┴─────────┴────────────┘
```
## Jira project and work item created through the Jira REST API
```
JOB-1 - Cielo raso y pintura – apartamento Ana Pérez (project Obras)
```
## Quote comment posted by the deployed Forge runtime (author = the app)
Triggered through a web trigger kept only on the `proof-webhook` branch (dev environment), which runs the same handlers as the issue panel and the Rovo actions.
```
author: SiteQuote | created: 2026-12-14T03:32:54.609-0400
Quote JOB-1-Q1 · Ana Pérez
Scope: Sala (PVC ceiling (cielo raso / plafón PVC), 21.32 m²); Habitación principal (Gypsum board ceiling (plafón de yeso), 12.24 m²); Pasillo paredes (Paint walls (pintura de paredes), 35.44 m²); Ofi
Materials DOP 0.00 · Labor DOP 0.00 · Overhead & profit (20%) DOP 0.00 · Tax (18%) DOP 0.00 · TOTAL DOP 0.00
Quantities include 10% waste and are rounded up to full commercial units.
Notes: Posted by the deployed Forge runtime
table rows: 23
```
## Note
The development install used for the web-trigger proof was removed afterwards; only the production install remains.

## Bug found only by running on real Forge
The first deploy failed at runtime: `TypeError: out_namespaceObject is not a constructor` (default import of @forge/resolver under the Forge bundler). Fixed by using `makeResolver`; redeployed and verified.
