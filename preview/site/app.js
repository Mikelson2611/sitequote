(() => {
  // src/engine.js
  var JOB_TYPES = {
    pvc_ceiling: "PVC ceiling (cielo raso / plaf\xF3n PVC)",
    drywall_ceiling: "Gypsum board ceiling (plaf\xF3n de yeso)",
    acoustic_ceiling: "Suspended 2x2 ceiling (plaf\xF3n suspendido 61x61)",
    paint_walls: "Paint walls (pintura de paredes)",
    paint_ceiling: "Paint ceiling (pintura de techo)"
  };
  var MATERIALS = {
    pvc_panel: { name: "PVC panel 0.25 x 5.95 m", unit: "pc" },
    pvc_molding: { name: "PVC perimeter molding 5.95 m", unit: "pc" },
    furring_3m: { name: "Metal furring channel / omega 3.05 m", unit: "pc" },
    screw_panel: { name: "Pan-head screw / clip for panels", unit: "pc" },
    anchor: { name: "Anchor + screw (ceiling fixing)", unit: "pc" },
    gypsum_board: { name: 'Gypsum board 1/2" 1.22 x 2.44 m', unit: "pc" },
    carrier_3m: { name: 'Main carrier channel 1-1/2" 3.05 m', unit: "pc" },
    hanger_wire: { name: "Hanger wire point (wire + anchor)", unit: "pc" },
    wall_angle_3m: { name: "Wall angle 3.05 m", unit: "pc" },
    drywall_screw: { name: 'Drywall screw 1"', unit: "pc" },
    joint_compound: { name: "Joint compound", unit: "kg" },
    joint_tape: { name: "Joint tape", unit: "m" },
    acoustic_tile: { name: "Ceiling tile 61 x 61 cm", unit: "pc" },
    main_tee: { name: "Main tee 3.66 m", unit: "pc" },
    cross_tee_4: { name: "Cross tee 1.22 m", unit: "pc" },
    cross_tee_2: { name: "Cross tee 0.61 m", unit: "pc" },
    paint_gal: { name: "Paint", unit: "gal" },
    primer_gal: { name: "Primer / sealer", unit: "gal" }
  };
  var DEFAULT_SETTINGS = {
    currency: "DOP",
    taxPercent: 18,
    // ITBIS in the Dominican Republic; set 0 if not applicable
    marginPercent: 20,
    // overhead + profit applied to materials + labor
    wastePercent: 10,
    rules: {
      pvcBattenSpacing: 0.5,
      // m between battens under PVC panels
      drywallFurringSpacing: 0.406,
      // 16 in
      carrierSpacing: 1.22,
      // 4 ft
      hangerSpacing: 1.22,
      anchorSpacing: 0.6,
      drywallScrewsPerBoard: 32,
      jointCompoundKgPerM2: 0.7,
      jointTapeMPerM2: 1.3,
      paintCoveragePerGalM2: 35,
      // per coat
      paintCoats: 2,
      primerCoats: 1
    },
    prices: {},
    // materialKey -> unit price (set by the team)
    labor: {}
    // jobType -> labor price per m2 (set by the team)
  };
  var ceil = Math.ceil;
  var r2 = (n) => Math.round(n * 100) / 100;
  function mergeSettings(s) {
    const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!s) return base;
    return Object.assign(base, s, {
      rules: Object.assign(base.rules, s.rules || {}),
      prices: Object.assign({}, s.prices || {}),
      labor: Object.assign({}, s.labor || {})
    });
  }
  function validateArea(a) {
    const errors = [];
    if (!a || typeof a !== "object") return ["Area is empty"];
    if (!JOB_TYPES[a.type]) errors.push("Unknown job type: " + a.type);
    for (const k of ["length", "width"]) {
      const v = Number(a[k]);
      if (!(v > 0) || v > 500) errors.push((a.name || "Area") + ": " + k + " must be between 0 and 500 m");
    }
    if (a.type === "paint_walls") {
      const h2 = Number(a.height);
      if (!(h2 > 0) || h2 > 30) errors.push((a.name || "Area") + ": height is required for wall painting (0-30 m)");
      const op = Number(a.openings || 0);
      if (op < 0) errors.push((a.name || "Area") + ": openings cannot be negative");
    }
    return errors;
  }
  function takeoffArea(a, settings) {
    const s = mergeSettings(settings);
    const R = s.rules;
    const w = 1 + (Number(s.wastePercent) || 0) / 100;
    const L = Math.max(Number(a.length), Number(a.width));
    const W = Math.min(Number(a.length), Number(a.width));
    const area = L * W;
    const perimeter = 2 * (L + W);
    const items = {};
    const add = (k, q) => {
      if (q > 0) items[k] = (items[k] || 0) + q;
    };
    let workArea = area;
    if (a.type === "pvc_ceiling") {
      const panelW = 0.25, panelL = 5.95;
      const rows = ceil(L / panelW);
      let panels;
      if (W <= panelL) {
        const perPanel = Math.floor(panelL / W);
        panels = ceil(rows / perPanel);
      } else {
        panels = rows * ceil(W / panelL);
      }
      add("pvc_panel", ceil(panels * w));
      add("pvc_molding", ceil(perimeter * w / 5.95));
      const battens = ceil(W / R.pvcBattenSpacing) + 1;
      add("furring_3m", ceil(battens * L * w / 3.05));
      add("screw_panel", ceil(rows * battens * w));
      add("anchor", ceil(battens * (ceil(L / R.anchorSpacing) + 1) * w));
    } else if (a.type === "drywall_ceiling") {
      const boardArea = 1.22 * 2.44;
      const boards = ceil(area * w / boardArea);
      add("gypsum_board", boards);
      const furring = ceil(W / R.drywallFurringSpacing) + 1;
      add("furring_3m", ceil(furring * L * w / 3.05));
      const carriers = ceil(L / R.carrierSpacing) + 1;
      add("carrier_3m", ceil(carriers * W * w / 3.05));
      add("hanger_wire", ceil(carriers * (ceil(W / R.hangerSpacing) + 1)));
      add("wall_angle_3m", ceil(perimeter * w / 3.05));
      add("drywall_screw", ceil(boards * R.drywallScrewsPerBoard));
      add("joint_compound", ceil(area * R.jointCompoundKgPerM2 * w));
      add("joint_tape", ceil(area * R.jointTapeMPerM2 * w));
    } else if (a.type === "acoustic_ceiling") {
      add("acoustic_tile", ceil(area * w / (0.61 * 0.61)));
      const mains = ceil(W / 1.22) + 1;
      add("main_tee", ceil(mains * L * w / 3.66));
      add("cross_tee_4", ceil(area * w / (1.22 * 0.61)));
      add("cross_tee_2", ceil(area * w / (1.22 * 1.22)));
      add("wall_angle_3m", ceil(perimeter * w / 3.05));
      add("hanger_wire", ceil(mains * (ceil(L / R.hangerSpacing) + 1)));
    } else if (a.type === "paint_walls") {
      const wall = Math.max(0, perimeter * Number(a.height) - Number(a.openings || 0));
      workArea = wall;
      add("paint_gal", ceil(wall * R.paintCoats * w / R.paintCoveragePerGalM2));
      if (R.primerCoats > 0) add("primer_gal", ceil(wall * R.primerCoats * w / R.paintCoveragePerGalM2));
    } else if (a.type === "paint_ceiling") {
      add("paint_gal", ceil(area * R.paintCoats * w / R.paintCoveragePerGalM2));
      if (R.primerCoats > 0) add("primer_gal", ceil(area * R.primerCoats * w / R.paintCoveragePerGalM2));
    }
    return { measure: { area: r2(area), perimeter: r2(perimeter), workArea: r2(workArea) }, items };
  }
  function buildQuote(takeoff, settings) {
    const s = mergeSettings(settings);
    const areas = takeoff && takeoff.areas || [];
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
      const p2 = s.prices[k];
      const price = p2 === void 0 || p2 === null || p2 === "" ? null : Number(p2);
      if (price === null) missingPrices.push(MATERIALS[k].name);
      return { key: k, name: MATERIALS[k].name, unit: MATERIALS[k].unit, qty, unitPrice: price, total: price === null ? null : r2(qty * price) };
    });
    const laborLines = Object.entries(laborByType).map(([type, m2]) => {
      const p2 = s.labor[type];
      const price = p2 === void 0 || p2 === null || p2 === "" ? null : Number(p2);
      if (price === null) missingPrices.push("Labor: " + JOB_TYPES[type]);
      return { type, name: "Labor: " + JOB_TYPES[type], unit: "m2", qty: r2(m2), unitPrice: price, total: price === null ? null : r2(m2 * price) };
    });
    const sum = (ls) => r2(ls.reduce((acc, l) => acc + (l.total || 0), 0));
    const materials = sum(materialLines);
    const labor = sum(laborLines);
    const margin = r2((materials + labor) * (Number(s.marginPercent) || 0) / 100);
    const subtotal = r2(materials + labor + margin);
    const tax = r2(subtotal * (Number(s.taxPercent) || 0) / 100);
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
  var TYPE_ALIASES = [
    [/acoustic|suspend|2x2|61x61|tile|losa/i, "acoustic_ceiling"],
    [/pvc/i, "pvc_ceiling"],
    [/drywall|gypsum|yeso|sheetrock|plafon|plafón/i, "drywall_ceiling"],
    [/paint.*wall|pintura.*pared|walls|paredes/i, "paint_walls"],
    [/paint|pintura/i, "paint_ceiling"]
  ];
  function parseAreas(text2) {
    if (!text2 || typeof text2 !== "string") return { areas: [], errors: ["No areas given"] };
    const trimmed = text2.trim();
    if (trimmed.startsWith("[")) {
      try {
        const arr = JSON.parse(trimmed);
        return { areas: arr, errors: [] };
      } catch (e) {
        return { areas: [], errors: ["Invalid JSON"] };
      }
    }
    const areas = [], errors = [];
    for (const raw of trimmed.split(/[;\n]+/)) {
      const part = raw.trim();
      if (!part) continue;
      const dims = part.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i);
      if (!dims) {
        errors.push('No dimensions (L x W) in: "' + part + '"');
        continue;
      }
      let type = JOB_TYPES[part.match(/\b(pvc_ceiling|drywall_ceiling|acoustic_ceiling|paint_walls|paint_ceiling)\b/)?.[1]] ? part.match(/\b(pvc_ceiling|drywall_ceiling|acoustic_ceiling|paint_walls|paint_ceiling)\b/)[1] : null;
      if (!type) {
        for (const [re, t] of TYPE_ALIASES) if (re.test(part)) {
          type = t;
          break;
        }
      }
      if (!type) {
        errors.push('No job type in: "' + part + '"');
        continue;
      }
      const num = (s) => Number(String(s).replace(",", "."));
      const h2 = part.match(/\b(?:h|height|alto|altura)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
      const op = part.match(/\b(?:minus|openings|menos|huecos)\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i);
      const name = part.slice(0, dims.index).replace(/[:\-–]+\s*$/, "").trim() || "Area " + (areas.length + 1);
      const a = { name, type, length: num(dims[1]), width: num(dims[2]) };
      if (h2) a.height = num(h2[1]);
      if (op) a.openings = num(op[1]);
      areas.push(a);
    }
    return { areas, errors };
  }
  function quoteToText(q) {
    if (!q.ok) return "Cannot calculate: " + q.errors.join("; ");
    const f = (n) => n === null ? "price not set" : q.currency + " " + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const lines = [];
    lines.push("Areas:");
    q.perArea.forEach((a) => lines.push("- " + a.name + " (" + JOB_TYPES[a.type] + "): " + a.measure.workArea + " m2"));
    lines.push("Materials (incl. " + q.summary.wastePercent + "% waste):");
    q.materialLines.forEach((l) => lines.push("- " + l.qty + " " + l.unit + " " + l.name + " = " + f(l.total)));
    q.laborLines.forEach((l) => lines.push("- " + l.name + " " + l.qty + " m2 = " + f(l.total)));
    lines.push("Materials " + f(q.summary.materials) + " | Labor " + f(q.summary.labor) + " | Margin " + f(q.summary.margin) + " | Tax " + f(q.summary.tax) + " | TOTAL " + f(q.summary.total));
    if (q.missingPrices.length) lines.push("WARNING: prices not set for: " + q.missingPrices.join(", ") + ". Totals exclude them.");
    return lines.join("\n");
  }

  // src/adf.js
  var text = (t, marks) => marks ? { type: "text", text: String(t), marks } : { type: "text", text: String(t) };
  var p = (...c) => ({ type: "paragraph", content: c });
  var cell = (t, header, strong) => ({ type: header ? "tableHeader" : "tableCell", content: [p(text(t, strong ? [{ type: "strong" }] : void 0))] });
  var row = (cells, header) => ({ type: "tableRow", content: cells.map((c) => cell(c, header)) });
  function money(n, cur) {
    if (n === null || n === void 0) return "not set";
    return cur + " " + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function quoteToAdf(q, meta) {
    const cur = q.currency;
    const content = [];
    content.push({ type: "heading", attrs: { level: 3 }, content: [text("Quote " + meta.ref + (meta.client ? " \xB7 " + meta.client : ""))] });
    content.push(p(text("Scope: " + q.perArea.map((a) => a.name + " (" + JOB_TYPES[a.type] + ", " + a.measure.workArea + " m\xB2)").join("; "))));
    const rows = [row(["Item", "Qty", "Unit", "Unit price", "Total"], true)];
    for (const l of q.materialLines) rows.push(row([l.name, String(l.qty), l.unit, money(l.unitPrice, cur), money(l.total, cur)]));
    for (const l of q.laborLines) rows.push(row([l.name, String(l.qty), l.unit, money(l.unitPrice, cur), money(l.total, cur)]));
    content.push({ type: "table", attrs: { isNumberColumnEnabled: false, layout: "default" }, content: rows });
    const s = q.summary;
    content.push(p(
      text("Materials " + money(s.materials, cur) + " \xB7 Labor " + money(s.labor, cur) + " \xB7 Overhead & profit (" + s.marginPercent + "%) " + money(s.margin, cur) + " \xB7 Tax (" + s.taxPercent + "%) " + money(s.tax, cur) + " \xB7 "),
      text("TOTAL " + money(s.total, cur), [{ type: "strong" }])
    ));
    content.push(p(text("Quantities include " + s.wastePercent + "% waste and are rounded up to full commercial units.", [{ type: "em" }])));
    if (q.missingPrices.length) {
      content.push({ type: "panel", attrs: { panelType: "warning" }, content: [p(text("Prices not set for: " + q.missingPrices.join(", ") + ". Total excludes these lines."))] });
    }
    if (meta.notes) content.push(p(text("Notes: " + meta.notes)));
    return { version: 1, type: "doc", content };
  }

  // src/handlers.js
  function makeHandlers(deps) {
    const { store: store2, jira: jira2 } = deps;
    const settingsKey = "settings";
    const takeoffKey = (issueId) => "takeoff:" + issueId;
    async function getSettings() {
      return mergeSettings(await store2.get(settingsKey));
    }
    async function saveSettings(settings, accountId) {
      const s = mergeSettings(settings);
      for (const k of ["taxPercent", "marginPercent", "wastePercent"]) {
        const v = Number(s[k]);
        if (!(v >= 0 && v <= 100)) throw new Error(k + " must be between 0 and 100");
        s[k] = v;
      }
      for (const [k, v] of Object.entries(s.prices)) {
        if (v === "" || v === null) {
          delete s.prices[k];
          continue;
        }
        if (!(Number(v) >= 0)) throw new Error("Invalid price for " + k);
        s.prices[k] = Number(v);
      }
      for (const [k, v] of Object.entries(s.labor)) {
        if (v === "" || v === null) {
          delete s.labor[k];
          continue;
        }
        if (!(Number(v) >= 0)) throw new Error("Invalid labor price for " + k);
        s.labor[k] = Number(v);
      }
      s.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      s.updatedBy = accountId || null;
      await store2.set(settingsKey, s);
      return s;
    }
    async function getIssueData(issueId) {
      const settings = await getSettings();
      const takeoff = await store2.get(takeoffKey(issueId)) || { areas: [], client: "", notes: "", history: [] };
      const quote = takeoff.areas.length ? buildQuote(takeoff, settings) : null;
      return { takeoff, settings, quote };
    }
    async function saveTakeoff(issueId, input, accountId) {
      const prev = await store2.get(takeoffKey(issueId)) || { history: [] };
      const areas = (input.areas || []).map((a) => ({
        name: String(a.name || "").slice(0, 80),
        type: a.type,
        length: Number(a.length),
        width: Number(a.width),
        ...a.height !== void 0 && a.height !== "" ? { height: Number(a.height) } : {},
        ...a.openings !== void 0 && a.openings !== "" ? { openings: Number(a.openings) } : {}
      }));
      const errors = areas.flatMap(validateArea);
      if (errors.length) return { ok: false, errors };
      const takeoff = {
        areas,
        client: String(input.client || "").slice(0, 120),
        notes: String(input.notes || "").slice(0, 1e3),
        history: prev.history || [],
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        updatedBy: accountId || null
      };
      await store2.set(takeoffKey(issueId), takeoff);
      return { ok: true, ...await getIssueData(issueId) };
    }
    async function postQuote(issueId, issueKey, accountId) {
      const { takeoff, settings } = await getIssueData(issueId);
      if (!takeoff.areas.length) return { ok: false, errors: ["Add at least one area first"] };
      const quote = buildQuote(takeoff, settings);
      if (!quote.ok) return quote;
      const number = (takeoff.history || []).length + 1;
      const ref = issueKey + "-Q" + number;
      await jira2.postComment(issueKey, quoteToAdf(quote, { ref, client: takeoff.client, notes: takeoff.notes }));
      takeoff.history = [...takeoff.history || [], { ref, total: quote.summary.total, currency: quote.currency, complete: quote.complete, at: (/* @__PURE__ */ new Date()).toISOString(), by: accountId || null }].slice(-50);
      await store2.set(takeoffKey(issueId), takeoff);
      return { ok: true, ref, quote, takeoff };
    }
    async function rovoEstimate(payload) {
      const { areas, errors } = parseAreas(payload.areas);
      if (!areas.length) return "I could not read any area. " + errors.join(" ") + ' Expected format per area: "<name> <length> x <width> <job type> [h <height>] [minus <openings m2>]". Job types: ' + Object.keys(JOB_TYPES).join(", ");
      const q = buildQuote({ areas }, await getSettings());
      return (errors.length ? "Skipped: " + errors.join(" ") + "\n" : "") + quoteToText(q);
    }
    async function rovoSaveTakeoff(payload, accountId) {
      const ctx2 = payload.context && payload.context.jira || {};
      let issueId = ctx2.issueId;
      const issueKey = payload.issueKey || ctx2.issueKey;
      if (!issueKey && !issueId) return "Tell me which Jira work item to save the takeoff on (issue key).";
      if (!issueId || payload.issueKey) issueId = (await jira2.getIssue(issueKey)).id;
      const { areas, errors } = parseAreas(payload.areas);
      if (!areas.length) return "No valid areas. " + errors.join(" ");
      const res = await saveTakeoff(issueId, { areas, client: payload.client || "" }, accountId);
      if (!res.ok) return "Not saved: " + res.errors.join("; ");
      return "Saved " + areas.length + " area(s) on " + issueKey + ".\n" + quoteToText(res.quote);
    }
    async function rovoGetQuote(payload) {
      const ctx2 = payload.context && payload.context.jira || {};
      const issueKey = payload.issueKey || ctx2.issueKey;
      if (!issueKey) return "Tell me which Jira work item (issue key).";
      const issueId = payload.issueKey ? (await jira2.getIssue(issueKey)).id : ctx2.issueId || (await jira2.getIssue(issueKey)).id;
      const { quote, takeoff } = await getIssueData(issueId);
      if (!quote) return issueKey + " has no takeoff yet.";
      const hist = (takeoff.history || []).map((h2) => h2.ref + " " + h2.currency + " " + h2.total + " (" + h2.at.slice(0, 10) + ")").join(", ");
      return quoteToText(quote) + (hist ? "\nQuotes already sent: " + hist : "");
    }
    return { getSettings, saveSettings, getIssueData, saveTakeoff, postQuote, rovoEstimate, rovoSaveTakeoff, rovoGetQuote };
  }

  // preview/mock-bridge.js
  var store = {
    get: async (k) => {
      const v = localStorage.getItem("sq:" + k);
      return v ? JSON.parse(v) : void 0;
    },
    set: async (k, v) => {
      localStorage.setItem("sq:" + k, JSON.stringify(v));
    }
  };
  var jira = {
    postComment: async (key, adf) => {
      window.parent.postMessage({ type: "comment", key, adf }, "*");
      return {};
    },
    getIssue: async () => ({ id: "10014" })
  };
  var h = makeHandlers({ store, jira });
  var params = new URLSearchParams(location.search);
  var ctx = { moduleKey: params.get("module") || "sitequote-panel", accountId: "local", extension: { issue: { id: "10014", key: "JOB-14" } } };
  var map = {
    getSettings: () => h.getSettings(),
    saveSettings: (p2) => h.saveSettings(p2.settings, "local"),
    getIssueData: () => h.getIssueData("10014"),
    saveTakeoff: (p2) => h.saveTakeoff("10014", p2, "local"),
    postQuote: () => h.postQuote("10014", "JOB-14", "local")
  };
  var invoke = async (fn, payload) => {
    await new Promise((r) => setTimeout(r, 250));
    return map[fn](payload || {});
  };
  var view = { getContext: async () => ctx, theme: { enable: async () => {
  } } };

  // static/main/src/app.js
  var $ = (sel, el) => (el || document).querySelector(sel);
  var esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var money2 = (n, cur) => n === null || n === void 0 ? '<span class="miss">not set</span>' : esc(cur) + " " + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var state = { mode: "issue", tab: "takeoff", takeoff: { areas: [], client: "", notes: "", history: [] }, settings: mergeSettings(), dirty: false, busy: false, msg: null };
  function toast(text2, kind) {
    state.msg = { text: text2, kind: kind || "ok" };
    render();
    setTimeout(() => {
      state.msg = null;
      render();
    }, 4e3);
  }
  async function call(fn, payload) {
    state.busy = true;
    render();
    try {
      return await invoke(fn, payload || {});
    } catch (e) {
      toast(e.message || String(e), "err");
      throw e;
    } finally {
      state.busy = false;
      render();
    }
  }
  function liveQuote() {
    return state.takeoff.areas.length ? buildQuote(state.takeoff, state.settings) : null;
  }
  function areaRow(a, i) {
    const needsH = a.type === "paint_walls";
    return '<tr data-i="' + i + '"><td><input data-f="name" value="' + esc(a.name) + '" placeholder="Living room"></td><td><select data-f="type">' + Object.entries(JOB_TYPES).map(([k, v]) => '<option value="' + k + '"' + (a.type === k ? " selected" : "") + ">" + esc(v) + "</option>").join("") + '</select></td><td><input data-f="length" type="number" step="0.01" min="0" value="' + esc(a.length) + '" class="num"></td><td><input data-f="width" type="number" step="0.01" min="0" value="' + esc(a.width) + '" class="num"></td><td>' + (needsH ? '<input data-f="height" type="number" step="0.01" min="0" value="' + esc(a.height) + '" class="num">' : '<span class="dim">\u2014</span>') + "</td><td>" + (needsH ? '<input data-f="openings" type="number" step="0.01" min="0" value="' + esc(a.openings || 0) + '" class="num">' : '<span class="dim">\u2014</span>') + '</td><td><button class="icon" data-act="del" title="Remove">\u2715</button></td></tr>';
  }
  function quoteHtml(q) {
    if (!q) return '<p class="dim">Add areas in the Takeoff tab to see materials and price.</p>';
    if (!q.ok) return '<div class="banner err">' + q.errors.map(esc).join("<br>") + "</div>";
    const cur = q.currency;
    const s = q.summary;
    let h2 = "";
    if (q.missingPrices.length) h2 += '<div class="banner warn"><b>' + q.missingPrices.length + ' price(s) not set.</b> Totals exclude them. Set them in <a href="#" data-act="tab" data-tab="prices">Price list</a>.</div>';
    h2 += '<div class="cards"><div class="card"><div class="k">Materials</div><div class="v">' + money2(s.materials, cur) + '</div></div><div class="card"><div class="k">Labor</div><div class="v">' + money2(s.labor, cur) + '</div></div><div class="card"><div class="k">Overhead & profit ' + s.marginPercent + '%</div><div class="v">' + money2(s.margin, cur) + '</div></div><div class="card"><div class="k">Tax ' + s.taxPercent + '%</div><div class="v">' + money2(s.tax, cur) + '</div></div><div class="card total"><div class="k">Total</div><div class="v">' + money2(s.total, cur) + "</div></div></div>";
    h2 += '<table class="grid"><thead><tr><th>Item</th><th class="r">Qty</th><th>Unit</th><th class="r">Unit price</th><th class="r">Total</th></tr></thead><tbody>';
    for (const l of q.materialLines.concat(q.laborLines)) h2 += "<tr><td>" + esc(l.name) + '</td><td class="r">' + l.qty + "</td><td>" + l.unit + '</td><td class="r">' + money2(l.unitPrice, cur) + '</td><td class="r">' + money2(l.total, cur) + "</td></tr>";
    h2 += '</tbody></table><p class="dim small">Quantities include ' + s.wastePercent + "% waste, rounded up to full commercial units (panels, boards, 3.05 m profiles, gallons).</p>";
    h2 += '<details><summary>Per-area breakdown</summary><table class="grid"><thead><tr><th>Area</th><th>Job</th><th class="r">m\xB2</th><th>Materials</th></tr></thead><tbody>' + q.perArea.map((a) => "<tr><td>" + esc(a.name) + "</td><td>" + esc(JOB_TYPES[a.type]) + '</td><td class="r">' + a.measure.workArea + "</td><td>" + Object.entries(a.items).map(([k, v]) => v + " " + MATERIALS[k].unit + " " + esc(MATERIALS[k].name)).join("<br>") + "</td></tr>").join("") + "</tbody></table></details>";
    return h2;
  }
  function pricesHtml() {
    const s = state.settings;
    const num = (path, v, step) => '<input type="number" min="0" step="' + (step || "0.01") + '" data-s="' + path + '" value="' + esc(v === void 0 || v === null ? "" : v) + '" class="num" placeholder="not set">';
    let h2 = `<p class="dim">Your team's own prices. Shared by every work item. Empty = not set (shown as a warning on quotes, never guessed).</p>`;
    h2 += '<div class="row3"><label>Currency<input data-s="currency" value="' + esc(s.currency) + '" maxlength="4"></label><label>Tax %' + num("taxPercent", s.taxPercent) + "</label><label>Overhead & profit %" + num("marginPercent", s.marginPercent) + "</label><label>Waste %" + num("wastePercent", s.wastePercent) + "</label></div>";
    h2 += '<h4>Materials</h4><table class="grid"><thead><tr><th>Material</th><th>Unit</th><th class="r">Unit price (' + esc(s.currency) + ")</th></tr></thead><tbody>" + Object.entries(MATERIALS).map(([k, m]) => "<tr><td>" + esc(m.name) + "</td><td>" + m.unit + '</td><td class="r">' + num("prices." + k, s.prices[k]) + "</td></tr>").join("") + "</tbody></table>";
    h2 += '<h4>Labor (per m\xB2)</h4><table class="grid"><tbody>' + Object.entries(JOB_TYPES).map(([k, v]) => "<tr><td>" + esc(v) + '</td><td class="r">' + num("labor." + k, s.labor[k]) + "</td></tr>").join("") + "</tbody></table>";
    h2 += '<details><summary>Calculation rules (advanced)</summary><table class="grid"><tbody>' + Object.entries(s.rules).map(([k, v]) => "<tr><td>" + esc(k) + '</td><td class="r">' + num("rules." + k, v, "0.001") + "</td></tr>").join("") + "</tbody></table></details>";
    h2 += '<div class="actions"><button class="primary" data-act="saveSettings">Save price list</button></div>';
    return h2;
  }
  function render() {
    const root = $("#root");
    const q = liveQuote();
    const tabs = state.mode === "admin" ? [] : [["takeoff", "Takeoff"], ["quote", "Quote" + (q && q.ok ? " \xB7 " + state.settings.currency + " " + Math.round(q.summary.total).toLocaleString("en-US") : "")], ["prices", "Price list"]];
    let h2 = "";
    if (state.msg) h2 += '<div class="toast ' + state.msg.kind + '">' + esc(state.msg.text) + "</div>";
    if (tabs.length) h2 += "<nav>" + tabs.map(([k, v]) => '<button data-act="tab" data-tab="' + k + '" class="' + (state.tab === k ? "on" : "") + '">' + esc(v) + "</button>").join("") + (state.busy ? '<span class="spin">Saving\u2026</span>' : "") + "</nav>";
    const tab = state.mode === "admin" ? "prices" : state.tab;
    if (tab === "takeoff") {
      h2 += '<div class="row2"><label>Client<input data-t="client" value="' + esc(state.takeoff.client) + '" placeholder="Client name"></label><label>Notes on quote<input data-t="notes" value="' + esc(state.takeoff.notes) + '" placeholder="Validity, payment terms\u2026"></label></div>';
      h2 += '<div class="quick"><input id="quick" placeholder="Quick add: Living 5 x 4 pvc; Bedroom 3.5x3 drywall; Hall walls 6x2 paint walls h 2.6 minus 3"><button data-act="quick">Add</button></div>';
      h2 += '<table class="grid areas"><thead><tr><th>Area</th><th>Job</th><th>Length m</th><th>Width m</th><th>Wall height m</th><th>Openings m\xB2</th><th></th></tr></thead><tbody>' + state.takeoff.areas.map(areaRow).join("") + "</tbody></table>";
      if (!state.takeoff.areas.length) h2 += '<p class="dim">No areas yet. Add one, or ask the SiteQuote Estimator agent in Rovo to read the measurements from this work item.</p>';
      h2 += '<div class="actions"><button data-act="add">+ Add area</button><span class="grow"></span>' + (q && q.ok ? '<span class="sum">' + q.materialLines.length + " materials \xB7 total " + money2(q.summary.total, state.settings.currency) + "</span>" : "") + '<button class="primary" data-act="saveTakeoff"' + (state.dirty ? "" : " disabled") + ">" + (state.dirty ? "Save takeoff" : "Saved") + "</button></div>";
    } else if (tab === "quote") {
      h2 += quoteHtml(q);
      if (q && q.ok) h2 += '<div class="actions"><button data-act="copy">Copy as text</button><span class="grow"></span><button class="primary" data-act="postQuote">Post quote to work item</button></div>';
      const hist = state.takeoff.history || [];
      if (hist.length) h2 += '<h4>Quotes sent</h4><ul class="hist">' + hist.slice().reverse().map((x) => "<li><b>" + esc(x.ref) + "</b> " + money2(x.total, x.currency) + " \xB7 " + esc(new Date(x.at).toLocaleString()) + (x.complete ? "" : ' <span class="miss">(incomplete prices)</span>') + "</li>").join("") + "</ul>";
    } else {
      h2 += pricesHtml();
    }
    root.innerHTML = h2;
  }
  function setPath(obj, path, v) {
    const parts = path.split(".");
    let o = obj;
    while (parts.length > 1) o = o[parts.shift()];
    o[parts[0]] = v;
  }
  document.addEventListener("input", (e) => {
    const t = e.target;
    const tr = t.closest("tr[data-i]");
    if (tr && t.dataset.f) {
      const a = state.takeoff.areas[Number(tr.dataset.i)];
      a[t.dataset.f] = t.dataset.f === "name" || t.dataset.f === "type" ? t.value : t.value === "" ? "" : Number(t.value);
      state.dirty = true;
      if (t.dataset.f === "type") render();
      else updateSummaryOnly();
    } else if (t.dataset.t) {
      state.takeoff[t.dataset.t] = t.value;
      state.dirty = true;
      updateSummaryOnly();
    } else if (t.dataset.s) {
      const p2 = t.dataset.s;
      setPath(state.settings, p2, p2 === "currency" ? t.value.toUpperCase() : t.value === "" ? null : Number(t.value));
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.tagName === "SELECT") render();
  });
  function updateSummaryOnly() {
    const q = liveQuote();
    const sum = $(".sum");
    const btn = $('[data-act="saveTakeoff"]');
    if (btn) {
      btn.disabled = !state.dirty;
      btn.textContent = state.dirty ? "Save takeoff" : "Saved";
    }
    if (sum) sum.innerHTML = q && q.ok ? q.materialLines.length + " materials \xB7 total " + money2(q.summary.total, state.settings.currency) : q ? '<span class="miss">' + esc(q.errors[0]) + "</span>" : "";
    const nav = $('nav button[data-tab="quote"]');
    if (nav) nav.textContent = "Quote" + (q && q.ok ? " \xB7 " + state.settings.currency + " " + Math.round(q.summary.total).toLocaleString("en-US") : "");
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    e.preventDefault();
    const act = b.dataset.act;
    if (act === "tab") {
      state.tab = b.dataset.tab;
      render();
    } else if (act === "add") {
      state.takeoff.areas.push({ name: "", type: "pvc_ceiling", length: "", width: "" });
      state.dirty = true;
      render();
    } else if (act === "del") {
      state.takeoff.areas.splice(Number(b.closest("tr").dataset.i), 1);
      state.dirty = true;
      render();
    } else if (act === "quick") {
      const { areas, errors } = parseAreas($("#quick").value);
      state.takeoff.areas.push(...areas);
      if (areas.length) state.dirty = true;
      render();
      if (errors.length) toast(errors.join(" "), "err");
      else if (areas.length) toast("Added " + areas.length + " area(s)");
    } else if (act === "saveTakeoff") {
      const res = await call("saveTakeoff", { areas: state.takeoff.areas, client: state.takeoff.client, notes: state.takeoff.notes });
      if (res.ok) {
        state.takeoff = res.takeoff;
        state.dirty = false;
        toast("Takeoff saved");
      } else toast(res.errors.join(" \xB7 "), "err");
    } else if (act === "postQuote") {
      if (state.dirty) {
        const r = await call("saveTakeoff", { areas: state.takeoff.areas, client: state.takeoff.client, notes: state.takeoff.notes });
        if (!r.ok) return toast(r.errors.join(" \xB7 "), "err");
        state.dirty = false;
      }
      const res = await call("postQuote");
      if (res.ok) {
        state.takeoff = res.takeoff;
        toast("Quote " + res.ref + " posted as a comment on this work item");
      } else toast(res.errors.join(" \xB7 "), "err");
    } else if (act === "copy") {
      const txt = quoteToText(liveQuote());
      try {
        await navigator.clipboard.writeText(txt);
        toast("Copied");
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        toast("Copied");
      }
    } else if (act === "saveSettings") {
      try {
        state.settings = mergeSettings(await call("saveSettings", { settings: state.settings }));
        toast("Price list saved for the whole site");
      } catch (_) {
      }
    }
  });
  (async function init() {
    try {
      await view.theme.enable();
    } catch (_) {
    }
    const ctx2 = await view.getContext();
    state.mode = ctx2.moduleKey === "sitequote-admin" ? "admin" : "issue";
    if (state.mode === "admin") state.settings = mergeSettings(await invoke("getSettings"));
    else {
      const d = await invoke("getIssueData");
      state.takeoff = d.takeoff;
      state.settings = mergeSettings(d.settings);
      if (!state.takeoff.areas.length) state.tab = "takeoff";
    }
    render();
  })();
})();
