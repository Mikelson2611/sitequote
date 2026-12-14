# SiteQuote — Codegeist 2026 Devpost submission (final draft)

Deadline: Tue Dec 22, 2026, 12:00 PM PT = **4:00 PM Santo Domingo (UTC-4)**.

## Project name
SiteQuote — Material Takeoffs & Quotes for Contractors, Inside Jira

## Elevator pitch (tagline)
From room measurements to a priced, consistent quote on the Jira work item in under a minute.

## Demo video
`docs/sitequote-final.mp4` in the repo (2:31, 1280x720). Must be uploaded to **YouTube, public**, and the link pasted here. The first 48 s are real Jira screenshots from the JOB-2 flow; the rest is the earlier local walkthrough, labeled "local walkthrough" on screen.

## Category
**Apps for Specialized Industries** (construction / facility maintenance).

## Bonus prizes
- **Best Agents (Rovo):** optional. The app ships a `rovo:agent` plus three `action` modules in the manifest and they are deployed, but Rovo is not available on our free developer site, so the agent was **not** exercised inside Rovo chat. Only tick this if you accept that caveat; otherwise leave it unticked.
- Best app with Atlassian MCP: no.
- Best apps with Teamwork Graph integration: no.
- Best Marketplace published app: no (not submitted for listing).

## Try it out links
- Installation link: https://developer.atlassian.com/console/install/060a820a-2edb-4a05-ad0b-39c8e08a8460?product=jira (the full signed link is in the form / your notes — paste the signed one).
- Source code: https://github.com/Mikelson2611/sitequote

## Built with
Atlassian Forge, Forge Custom UI, Forge KVS (storage), Jira REST API, Forge resolver, Rovo agent + actions (manifest), JavaScript, esbuild, Node test runner.

---

## About the project (description)

### Inspiration
My family runs a small maintenance business in the Dominican Republic: PVC ceilings, gypsum-board ceilings (plafón), suspended ceilings and painting. Every job starts with measurements in a notebook. Then someone spends time counting panels, profiles and gallons, checking supplier prices, and typing a quote to send the client. A missed item or a wrong rounding means losing money or losing the client. Teams that track jobs in Jira still keep the estimate somewhere else, so the job and its quote drift apart. We wanted the measurements, the material list, the price and the quote history to live on the work item itself.

### What it does
SiteQuote adds a **SiteQuote — takeoff & quote** panel to every Jira work item, with three tabs:

- **Takeoff.** Enter each area (room) with a name, job type, length and width in meters; wall painting also takes wall height and the area of doors and windows to subtract. A quick-add box accepts plain shorthand in English or Spanish, e.g. `Sala 5x4 pvc; Habitación 3,5x3 plafón de yeso; Pasillo paredes 6x2 pintura h 2.6 menos 3`.
- **Quote.** Turns the areas into a material list rounded up to real commercial units: 0.25 x 5.95 m PVC panels (with cut optimization for narrow rooms), 1.22 x 2.44 m gypsum boards, 3.05 m profiles, hanger points, screws, joint compound and tape, 61x61 cm tiles and tees, and gallons of paint and primer. It adds labor per m², overhead & profit, and tax (ITBIS 18% by default), all configurable. Totals update live as dimensions change. A per-area breakdown shows where each quantity comes from.
- **Price list.** The team's own material and labor prices, shared by every work item and stored in Forge storage. A missing price is flagged as "not set" and never guessed. A "Load example prices (DOP)" button fills empty fields with labeled example values so a new team can try it right away.

**Post quote to work item** writes the quote as a formatted Jira comment (table + totals) with a reference such as `JOB-2-Q1`, and keeps a quote history on the item. The next number is computed from the stored history and the quote comments already on the item, so it keeps incrementing. The same price list is also editable from a Jira **admin page** (Jira settings → Apps → SiteQuote price list).

The manifest also includes a **Rovo agent, "SiteQuote Estimator"**, with three actions (`estimate-materials`, `save-takeoff`, `get-quote`) that other agents can reuse. It is deployed, but Rovo is not enabled/available on our free developer site, so we could not open or test the agent in Rovo chat. The actions' logic is the same shared handler code used by the panel, which was tested (unit tests and the deployed runtime).

Verified in real Jira on our site: on JOB-2, with the example DOP prices, the quick-add `Sala 5x4 pvc; Habitación 3,5x3 plafón de yeso; Pasillo paredes 6x2 pintura h 2.6 menos 3` produced 3 areas and a total of **DOP 56,630.09** (materials 28,230.00, labor 11,763.00, overhead & profit 7,998.60, tax 8,638.49), and "Post quote" posted `Quote JOB-2-Q1` as a comment.

### How we built it
- **Atlassian Forge**: Custom UI `jira:issuePanel` and `jira:adminPage`, resolver functions (`makeResolver`), Forge KVS for the price list and per-item takeoffs, Jira REST API to post comments as the current user.
- **Calculation engine** (`src/engine.js`): pure JavaScript with documented rules of thumb (batten spacing, furring spacing, screws per board, paint coverage per gallon, waste %) that each team can edit in the Price list tab.
- **Rovo**: `rovo:agent` + three `action` modules in the manifest, sharing the same handlers.
- **Tests**: 11 unit tests (node --test) for quantities, pricing, parsing, handlers and quote numbering. `forge lint` passes.
- No external services, no API keys, no Forge LLM usage.

### Challenges we ran into
- Getting quantities a crew would actually buy: rounding to commercial units, getting several pieces from one 5.95 m PVC panel, grid spacing for carriers and hangers.
- The app worked locally but crashed on the real Forge runtime (`@forge/resolver` default import under the Forge bundler). We found it through Forge logs and fixed it with `makeResolver`.
- Quote numbers repeated when the same item had quotes from different environments' storage; fixed by also reading existing quote comments.
- Rovo is not available on the free developer site, so the agent could not be tried in chat.

### Accomplishments that we're proud of
- A complete tool a real finishing crew could use: bilingual quick entry, real commercial units, the team's own prices, native Jira comments.
- Running and verified inside real Jira, not only locally.
- No setup beyond installing the app and entering prices.

### What we learned
Forge Custom UI plus KVS is a simple way to keep business data next to the work, and testing on the real runtime catches problems that local tests don't.

### What's next for SiteQuote
Confluence quote pages / printable PDF quotes, CSV import of supplier price lists, a Jira Service Management request form so clients can ask for a quote, and trying the Rovo agent on a site where Rovo is available.

---

## How the project meets the main technology requirement
SiteQuote is built on **Atlassian Forge** (it has a `manifest.yml` and Forge modules) and integrates with **Jira**: a Custom UI issue panel on work items, a Jira admin page, Forge KVS storage, and the Jira REST API to post quote comments. The manifest also declares a **Rovo** agent (`rovo:agent`) and three reusable `action` modules.

## Testing instructions for judges
1. Open the installation link, choose your Jira Cloud site and install SiteQuote (needs site admin).
2. Open any Jira work item. Open the apps / ••• menu and choose **SiteQuote — takeoff & quote**.
3. Go to **Price list** → **Load example prices (DOP)** → **Save price list** (or enter your own prices).
4. In **Takeoff**, paste into quick add: `Sala 5x4 pvc; Habitación 3,5x3 plafón de yeso; Pasillo paredes 6x2 pintura h 2.6 menos 3` → **Add** → **Save takeoff**.
5. Open **Quote** to see materials, labor, overhead, tax and total, then **Post quote to work item**. The quote appears as a comment with a reference like `KEY-Q1`.
6. Optional: Jira settings → Apps → **SiteQuote price list** (admin page).
No external accounts or keys are needed. The Rovo agent requires Rovo to be enabled on the site.

---

## Devpost form fields / requirements checklist (from the Codegeist rules)
| Item | Value / status |
| --- | --- |
| Project name, tagline | above |
| About the project (description) | above |
| "Built with" tags | above |
| Demo video link (YouTube, public, under 5 min; should show the project working) | **pending upload**; file `docs/sitequote-final.mp4` (2:31) |
| Installation link for judges + instructions | link above (paste the full signed link); instructions above |
| Category | Apps for Specialized Industries |
| Bonus prizes | none, or Rovo agents with the caveat above |
| Explanation of how it meets the technology requirement | above |
| Forge app ID | `060a820a-2edb-4a05-ad0b-39c8e08a8460` (include if the form asks) |
| Atlassian account email used | saulblanco2126@gmail.com (include if the form asks) |
| Marketplace listing / review ticket | not applicable (not submitted) |
| Judges' test-site access | not needed: judges install via the installation link on their own Jira site; no credentials shared |
| Language | English |

The exact custom questions on the Devpost form can only be seen in the browser; check them when submitting.
