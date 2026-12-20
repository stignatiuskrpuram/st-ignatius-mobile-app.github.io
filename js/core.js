/* Shared data layer, date helpers and recurring-event engine. */
(function () {
  const CFG = window.PC_CONFIG || {};
  const TZ = CFG.timezone || "Asia/Kolkata";
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- Dates (all calendar logic uses ISO date strings in Asia/Kolkata) ---------- */
  function todayISO() {
    if (CFG.allowDateOverride) {
      const q = new URLSearchParams(location.search).get("today");
      if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
    }
    return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  function nowMinutes() {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":");
    return (+p[0]) * 60 + (+p[1]);
  }
  const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const iso = (dt) => dt.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dow = (s) => parse(s).getUTCDay(); // 0 = Sunday
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const WD = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  function fmt(s, opt) {
    const d = parse(s);
    const o = Object.assign({ timeZone: "UTC" }, opt || { day: "numeric", month: "long" });
    return new Intl.DateTimeFormat("en-IN", o).format(d);
  }
  function fmtTime(hhmm) {
    if (!hhmm) return "";
    let [h, m] = hhmm.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
    return m ? `${h}:${String(m).padStart(2, "0")} ${ap}` : `${h}:00 ${ap}`;
  }
  const BYDAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

  /* ---------- Recurring rules ----------
     weekly  {freq:'weekly', byday:'SU'}
     monthly {freq:'monthly', byday:'SU', nth:1}         – nth weekday of the month (nth:-1 = last)
     monthly {freq:'monthly', byday:'SU', after_day:13}  – first such weekday falling after the given date */
  function ruleMatches(rule, s) {
    const d = parse(s), wd = d.getUTCDay(), day = d.getUTCDate();
    if (BYDAY[rule.byday] !== wd) return false;
    if (rule.freq === "weekly") return true;
    if (rule.freq === "monthly") {
      if (rule.nth > 0) return Math.ceil(day / 7) === rule.nth;
      if (rule.nth === -1) return day + 7 > daysInMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
      if (rule.after_day) return day > rule.after_day && day <= rule.after_day + 7;
    }
    return false;
  }
  function occurrences(services, overrides, from, to) {
    const out = [];
    for (let s = from; s <= to; s = addDays(s, 1)) {
      for (const sv of services) {
        if (sv.status === "archived" || !sv.rule) continue;
        if (sv.valid_from && s < sv.valid_from) continue;
        if (sv.valid_to && s > sv.valid_to) continue;
        if (!ruleMatches(sv.rule, s)) continue;
        const ov = (overrides || []).find(o => o.service_id === sv.id && o.date === s);
        if (ov && ov.action === "cancel") { out.push({ date: s, svc: sv, cancelled: true, note: ov.note }); continue; }
        if (ov && ov.action === "reschedule") { out.push({ date: ov.new_date || s, svc: sv, start: ov.new_start || sv.start, rescheduled: true, note: ov.note }); continue; }
        out.push({ date: s, svc: sv, start: sv.start });
      }
    }
    // reschedules that move an occurrence into the window from outside it
    for (const ov of overrides || []) {
      if (ov.action === "reschedule" && ov.new_date >= from && ov.new_date <= to && !(ov.date >= from && ov.date <= to)) {
        const sv = services.find(x => x.id === ov.service_id);
        if (sv) out.push({ date: ov.new_date, svc: sv, start: ov.new_start || sv.start, rescheduled: true, note: ov.note });
      }
    }
    return out.sort((a, b) => (a.date + (a.start || "99")).localeCompare(b.date + (b.start || "99")));
  }

  /* ---------- Bible links ---------- */
  function bibleUrl(reading, config) {
    const tpl = (config && config.bible_link_template) || "https://www.biblegateway.com/passage/?search={q}&version={v}";
    const deut = (reading.books || []).includes("Sirach");
    const v = deut ? (config && config.bible_version_deuterocanon) || "NRSVUE" : (config && config.bible_version) || "NKJV";
    return tpl.replace("{q}", encodeURIComponent(reading.query)).replace("{v}", v);
  }

  /* ---------- Data layer ----------
     1. Backend API (if configured) → 2. bundled JSON in /data → 3. last good copy in localStorage. */
  async function getJSON(url, timeout = 12000) {
    if (window.PC_EMBED && window.PC_EMBED[url]) return JSON.parse(JSON.stringify(window.PC_EMBED[url]));  // standalone preview file
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (j && j.ok === false) throw new Error(j.error || "Request failed");
      return j;
    } finally { clearTimeout(t); }
  }
  const api = CFG.apiBase ? (params) => getJSON(CFG.apiBase + "?" + new URLSearchParams(params).toString()) : null;

  async function loadPublic() {
    const key = "pc.public";
    try {
      const data = api ? (await api({ action: "public" })).data : await getJSON("data/parish.json");
      LS.set(key, { at: Date.now(), data });
      return { data, source: api ? "live" : "bundled" };
    } catch (e) {
      const c = LS.get(key);
      if (c) return { data: c.data, source: "cache", stale: true };
      throw e;
    }
  }
  async function loadCalendarYear(year) {
    const key = "pc.cal." + year;
    try {
      let data;
      if (api) data = (await api({ action: "calendar", year })).data;
      else {
        const idx = await getJSON("data/calendar-index.json");
        if (!idx.files[year]) return null;
        data = await getJSON(idx.files[year]);
      }
      if (!data || !data.days || !data.days.length) return null;
      LS.set(key, { at: Date.now(), data });
      return data;
    } catch (e) {
      const c = LS.get(key);
      return c ? c.data : null;
    }
  }

  /* Clean text pasted from Word or a web page: keep paragraphs, headings, bold/italic/underline, lists and tables;
     drop every attribute, style, script, image and link. Used both when the admin pastes and when the app displays. */
  const KEEP = new Set(["P", "BR", "B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "H2", "H3", "H4", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "BLOCKQUOTE"]);
  const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "META", "LINK", "TITLE", "HEAD", "SVG", "MATH", "IMG", "VIDEO", "AUDIO", "FORM", "INPUT", "BUTTON", "SELECT", "TEXTAREA"]);
  function cleanHTML(html) {
    if (!html) return "";
    const doc = new DOMParser().parseFromString("<body>" + String(html).replace(/<!--[\s\S]*?-->/g, "") + "</body>", "text/html");
    const out = document.createElement("div");
    const walk = (src, dst) => {
      for (const n of [...src.childNodes]) {
        if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); continue; }
        if (n.nodeType !== 1) continue;
        let tag = n.tagName.toUpperCase();
        if (DROP.has(tag)) continue;
        if (tag === "H1") tag = "H2"; if (tag === "H5" || tag === "H6") tag = "H4"; if (tag === "DIV") tag = "P";
        if (KEEP.has(tag)) { const e = document.createElement(tag); walk(n, e); dst.appendChild(e); }
        else walk(n, dst);   // unwrap spans, fonts, Word <o:p> etc. but keep their text
      }
    };
    walk(doc.body, out);
    out.querySelectorAll("p,li,h2,h3,h4").forEach(e => { if (!e.textContent.trim() && !e.querySelector("br")) e.remove(); });
    return out.innerHTML.replace(/\u00a0/g, " ").trim();
  }
  /* Plain text (typed or pasted without formatting) → paragraphs and bullet lists */
  function textToHTML(t) {
    const esc = (x) => x.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    return String(t || "").trim().split(/\n\s*\n/).map(block => {
      const lines = block.split("\n");
      if (lines.every(l => /^\s*([-•*]|\d+[.)])\s+/.test(l))) return "<ul>" + lines.map(l => "<li>" + esc(l.replace(/^\s*([-•*]|\d+[.)])\s+/, "")) + "</li>").join("") + "</ul>";
      return "<p>" + lines.map(esc).join("<br>") + "</p>";
    }).join("");
  }
  /* Drive links: inline viewer address and direct download address */
  function driveId(u) { const m = String(u || "").match(/drive\.google\.com\/(?:file\/d\/|uc\?(?:export=download&)?id=|open\?id=)([\w-]+)/); return m ? m[1] : null; }
  const pdfViewUrl = (u) => { const id = driveId(u); return id ? `https://drive.google.com/file/d/${id}/preview` : u; };
  const pdfDownloadUrl = (u, dl) => dl || (driveId(u) ? `https://drive.google.com/uc?export=download&id=${driveId(u)}` : u);

  window.PC = { cleanHTML, textToHTML, pdfViewUrl, pdfDownloadUrl, CFG, LS, todayISO, nowMinutes, parse, iso, addDays, dow, daysInMonth, MONTHS, WD, fmt, fmtTime, ruleMatches, occurrences, bibleUrl, getJSON, api, loadPublic, loadCalendarYear };
})();
