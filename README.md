# SiteQuote — takeoffs & quotes for finishing contractors, inside Jira

SiteQuote is an Atlassian Forge app for small contractors and maintenance teams who do **PVC ceilings, gypsum-board ceilings (plafón), suspended 2x2 ceilings and painting**. It turns room measurements on a Jira work item into a material takeoff rounded to real commercial units, prices it with the team's own price list, and posts a numbered quote back to the work item.

Built for Codegeist 2026 — category **Apps for Specialized Industries** (construction / facility maintenance), bonus **Best Agents (Rovo)**.

![Takeoff](docs/takeoff.png)
![Quote comment](docs/quote-comment.png)

## Features
- **Issue panel (Custom UI)** with three tabs: Takeoff, Quote, Price list.
- **Quick add** in plain English or Spanish: `Living 5 x 4 pvc; Bedroom 3,5x3 plafón de yeso; Hall walls 6x2 paint walls h 2.6 minus 3`.
- **Calculation engine** (`src/engine.js`) with documented, editable rules: 0.25 x 5.95 m PVC panels with cut optimisation, 1.22 x 2.44 m boards, 16" furring, 4' carriers, hanger points, 3.05 m profiles, 61x61 tiles and tees, paint coats + primer with openings subtracted, configurable waste.
- **Price list** (materials, labor per m², currency, tax, overhead & profit) stored app-wide in Forge KVS. Missing prices are flagged, never guessed.
- **Post quote to work item**: formatted ADF comment with a table and a reference (JOB-14-Q1, Q2…) plus quote history.
- **Admin page** (Jira settings → Apps → SiteQuote price list).
- **Rovo agent "SiteQuote Estimator"** with three reusable actions: `estimate-materials`, `save-takeoff`, `get-quote`.
- No external services, no API keys.

## Install / deploy
```bash
npm install
npm run build              # builds static/main/dist (Custom UI)
npm test                   # 10 unit tests
forge register             # writes your own app id into manifest.yml
forge deploy -e production
forge install --site <your-site>.atlassian.net --product jira -e production
```
Open any work item → **⋯ / Apps → SiteQuote — takeoff & quote**. Set prices in the **Price list** tab first.

## Local preview
`npm run preview` builds the same UI against a mocked Forge bridge (`preview/mock-bridge.js`, localStorage + fake Jira page). Serve the repo root (`python3 -m http.server`) and open `/preview/index.html`.

## License
MIT
