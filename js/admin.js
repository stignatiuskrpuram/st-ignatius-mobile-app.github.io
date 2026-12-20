/* Parish Connect – administration portal.
   All authentication and permission checks happen on the server (backend/apps-script).
   Without a configured backend the portal opens only as a clearly-labelled design preview that saves nothing. */
(function () {
  const I = window.ICONS, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CFG = window.PC_CONFIG || {};
  const LIVE = !!CFG.apiBase;
  const A = { token: sessionStorage.getItem("pc.admin.token"), me: null, preview: false, mod: "home", cache: {}, idleTimer: null };
  const ROLE_LABEL = { SUPER: "Super Admin", CHURCH: "Church Admin", CALENDAR: "Calendar Admin", ANNOUNCEMENT: "Announcement Admin", SUNDAY_SCHOOL: "Sunday School Admin", YOUTH: "Youth Association Admin", VANITHA: "Vanitha Samajam Admin", TRUST: "Trust Admin", SCHOOL: "Public School Admin" };
  const ORGS = [["church", "Church"], ["sunday-school", "Sunday School"], ["youth", "Youth Association"], ["vanitha", "Vanitha Samajam"], ["trust", "Church Trust"], ["school", "Public School"]];
  const ORG_ROLE = { "sunday-school": "SUNDAY_SCHOOL", youth: "YOUTH", vanitha: "VANITHA", trust: "TRUST", school: "SCHOOL" };

  /* ---------------- transport ---------------- */
  async function call(action, payload) {
    if (A.preview) return previewCall(action, payload || {});
    const r = await fetch(CFG.apiBase, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ action, token: A.token }, payload || {})) });
    const j = await r.json();
    if (!j.ok) {
      if (j.code === "AUTH") { signOut(j.error); throw new Error(j.error); }
      if (j.code === "PIN_CHANGE_REQUIRED") { renderChangePin(true); throw new Error(j.error); }
      throw new Error(j.error || "Request failed");
    }
    bumpIdle();
    return j.data;
  }
  // Design preview: operates on an in-memory copy of the bundled data. Nothing is sent or saved.
  let PV = null;
  async function previewCall(action, p) {
    if (!PV) {
      const pub = await PC.getJSON("data/parish.json"); const cal = await PC.getJSON("data/calendar-2027.json");
      const tag = (x) => Object.assign({ status: "published" }, x);
      PV = { church: [tag(Object.assign({ id: "church" }, pub.church))], payment: [tag(Object.assign({ id: "payment" }, pub.payment))], config: [tag(Object.assign({ id: "config" }, pub.config))],
        contacts: pub.contacts.map(tag), organisations: pub.organisations.map(tag), services: pub.services.map(tag), overrides: [], events: pub.events.map(tag), announcements: [], documents: [], photos: [],
        links: pub.links.map((l, i) => tag(Object.assign({ id: "lnk-" + i }, l))), cal, admins: [{ id: "adm-preview", name: "Preview user", mobile: "910000000000", roles: ["SUPER"], active: true }], audit: [] };
    }
    const ent = p.entity;
    switch (action) {
      case "list": return PV[ent].filter(x => x.status !== "deleted");
      case "save": { const it = Object.assign({}, p.item); if (["church", "payment", "config"].includes(ent)) it.id = ent; it.id = it.id || ent.slice(0, 3) + "-" + Math.random().toString(36).slice(2, 8); it.status = it.status || "published"; const i = PV[ent].findIndex(x => x.id === it.id); i >= 0 ? (PV[ent][i] = it) : PV[ent].push(it); return it; }
      case "setStatus": case "remove": { const it = PV[ent].find(x => x.id === p.id); it.status = action === "remove" ? "deleted" : p.status; return it; }
      case "calendarYears": return [{ year: PV.cal.calendar_year, status: "published", meta: PV.cal }];
      case "calendarMonth": return PV.cal.days.filter(d => d.month === +p.month);
      case "calendarSaveDay": { const i = PV.cal.days.findIndex(d => d.date === p.day.date); PV.cal.days[i] = p.day; return p.day; }
      case "calendarImport": return { year: p.calendar.calendar_year, days: p.calendar.days.length, status: "preview – not saved" };
      case "admins": return PV.admins;
      case "audit": return [];
      case "upload": return { url: "#preview-upload", download_url: "#preview-upload", name: p.filename };
      default: return { preview: true };
    }
  }

  /* ---------------- session handling ---------------- */
  function bumpIdle() {
    clearTimeout(A.idleTimer);
    if (!A.token || A.preview) return;
    A.idleTimer = setTimeout(() => signOut("You were signed out after 15 minutes of inactivity."), 15 * 60 * 1000);
  }
  ["click", "keydown", "touchstart"].forEach(ev => document.addEventListener(ev, () => { if (A.token) bumpIdle(); }, { passive: true }));
  async function signOut(msg) {
    if (A.token && !A.preview) { try { await fetch(CFG.apiBase, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ action: "logout", token: A.token }) }); } catch (e) {} }
    A.token = null; A.me = null; A.preview = false; PV = null; sessionStorage.removeItem("pc.admin.token"); clearTimeout(A.idleTimer);
    renderLogin(msg);
  }

  /* ---------------- login ---------------- */
  function renderLogin(msg) {
    document.body.innerHTML = `<div class="login"><div class="panel"><img class="roundel" src="assets/img/patron-roundel.jpg" alt="">
      <h2>Administrator sign-in</h2><p class="lead">St. Ignatius JSO Church – Parish Connect</p>
      ${msg ? `<p class="err">${esc(msg)}</p>` : ""}
      ${LIVE ? `<form class="form" id="lf" autocomplete="off"><div class="field"><label for="mob">Registered mobile number</label><input id="mob" type="tel" inputmode="tel" placeholder="98765 43210" required autocomplete="username"></div>
        <div class="field"><label for="pin">PIN</label><input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" minlength="6" maxlength="8" required autocomplete="current-password"><div class="hint">Your mobile number identifies your account; no SMS is sent. Forgot your PIN? Ask the Super Admin to reset it.</div></div>
        <button class="btn primary block" type="submit">Sign in</button><p class="err hidden" id="lerr"></p></form>`
      : `<p class="err" style="background:#FBF1DA;color:#5B4518">The admin portal is not connected to the parish database yet. Sign-in becomes available once the backend is deployed and its address is added to <b>js/config.js</b>.</p>
         <button class="btn block" id="pvbtn">Open design preview (nothing is saved)</button>`}
      <p class="small muted" style="margin-top:16px"><a href="./">← Back to the parish app</a></p></div></div>`;
    const f = $("#lf");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault(); const b = f.querySelector("button"); b.disabled = true; b.textContent = "Signing in…"; $("#lerr").classList.add("hidden");
      try {
        const r = await fetch(CFG.apiBase, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "login", mobile: $("#mob").value, pin: $("#pin").value }) }).then(r => r.json());
        if (!r.ok) throw new Error(r.error);
        A.token = r.data.token; sessionStorage.setItem("pc.admin.token", A.token); A.me = r.data; bumpIdle();
        A.me.must_change_pin ? renderChangePin(true) : renderShell();
      } catch (err) { $("#lerr").textContent = err.message || "Sign-in failed. Check your connection."; $("#lerr").classList.remove("hidden"); b.disabled = false; b.textContent = "Sign in"; }
    };
    const pv = $("#pvbtn"); if (pv) pv.onclick = () => { A.preview = true; A.me = { name: "Preview user", roles: ["SUPER"] }; renderShell(); };
  }
  function renderChangePin(forced) {
    const html = `<div class="${forced ? "login" : ""}"><div class="panel"><h2>${forced ? "Set your own PIN" : "Change PIN"}</h2>
      <p class="lead">${forced ? "You signed in with a temporary PIN. Choose a new 6–8 digit PIN to continue." : "Choose a new 6–8 digit PIN."}</p>
      <form class="form" id="cp"><div class="field"><label for="c0">Current PIN</label><input id="c0" type="password" inputmode="numeric" required></div>
      <div class="field"><label for="c1">New PIN</label><input id="c1" type="password" inputmode="numeric" minlength="6" maxlength="8" required><div class="hint">Avoid repeated or sequential digits such as 111111 or 123456.</div></div>
      <div class="field"><label for="c2">Confirm new PIN</label><input id="c2" type="password" inputmode="numeric" required></div>
      <button class="btn primary" type="submit">Save new PIN</button> ${forced ? `<button class="btn" type="button" id="so">Sign out</button>` : ""}<p id="cpmsg"></p></form></div></div>`;
    if (forced) document.body.innerHTML = html; else $("#content").innerHTML = html;
    const so = $("#so"); if (so) so.onclick = () => signOut();
    $("#cp").onsubmit = async (e) => {
      e.preventDefault(); const m = $("#cpmsg");
      if ($("#c1").value !== $("#c2").value) { m.className = "err"; m.textContent = "The new PINs do not match."; return; }
      try { await call("changePin", { current_pin: $("#c0").value, new_pin: $("#c1").value }); A.me.must_change_pin = false; if (forced) renderShell(); else { m.className = "okmsg"; m.textContent = "PIN changed."; e.target.reset(); } }
      catch (err) { m.className = "err"; m.textContent = err.message; }
    };
  }

  /* ---------------- shell ---------------- */
  const has = (r) => A.me && (A.me.roles.includes("SUPER") || A.me.roles.includes(r));
  const anyOrg = () => Object.values(ORG_ROLE).some(has);
  const MODULES = [
    ["home", "Overview", "home", () => true],
    ["church", "Church information", "info", () => has("CHURCH")],
    ["contacts", "Parish contacts", "phone", () => has("CHURCH") || anyOrg()],
    ["organisations", "Organisations", "people", () => has("CHURCH") || anyOrg()],
    ["calendar", "Liturgical calendar", "calendar", () => has("CALENDAR")],
    ["services", "Church programme – regular services", "chalice", () => has("CHURCH") || has("CALENDAR") || anyOrg()],
    ["events", "Church programme – events & feasts", "star", () => has("CHURCH") || has("CALENDAR") || anyOrg()],
    ["announcements", "Announcements", "megaphone", () => has("CHURCH") || has("ANNOUNCEMENT") || anyOrg()],
    ["documents", "Documents", "doc", () => has("CHURCH") || has("ANNOUNCEMENT") || anyOrg()],
    ["photos", "Photographs", "eye", () => has("CHURCH") || has("ANNOUNCEMENT") || anyOrg()],
    ["payment", "Payment information", "pay", () => has("CHURCH")],
    ["links", "Website and social links", "web", () => has("CHURCH")],
    ["admins", "Administrators", "lock", () => has("SUPER")],
    ["audit", "Activity history", "scroll", () => has("SUPER")],
    ["config", "App configuration", "globe", () => has("SUPER")],
    ["backup", "Import, export and backup", "download", () => has("SUPER")],
    ["pin", "Change my PIN", "lock", () => !A.preview]
  ];
  function renderShell() {
    document.body.className = "admin";
    document.body.innerHTML = `${A.preview ? `<div class="banner">Design preview – not connected to the parish database. Sign-in is simulated and nothing you change is saved.</div>` : ""}
      <header class="a-top"><div class="a-top-in"><img class="roundel" src="assets/img/patron-roundel.jpg" alt="" style="width:38px;height:38px"><div style="flex:1"><b>Parish Connect admin</b><br><span>${esc(A.me.name)} · ${A.me.roles.map(r => ROLE_LABEL[r]).join(", ")}</span></div>
      <a class="btn" href="./" target="_blank" rel="noopener">View app</a><button class="btn" id="out">Sign out</button></div></header>
      <div class="a-wrap"><nav class="a-nav" aria-label="Admin sections">${MODULES.filter(m => m[3]()).map(m => `<button data-mod="${m[0]}">${I(m[2])}${m[1]}</button>`).join("")}</nav><section id="content"></section></div>`;
    $("#out").onclick = () => signOut();
    $(".a-nav").onclick = (e) => { const b = e.target.closest("[data-mod]"); if (b) open(b.dataset.mod); };
    open("home");
  }
  async function open(mod) {
    A.mod = mod; $$(".a-nav button").forEach(b => b.dataset.mod === mod ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
    const c = $("#content"); c.innerHTML = `<div class="panel"><p class="muted">Loading…</p></div>`;
    try {
      if (mod === "home") return renderHome();
      if (mod === "pin") return renderChangePin(false);
      if (mod === "calendar") return renderCalendarAdmin();
      if (mod === "admins") return renderAdmins();
      if (mod === "audit") return renderAudit();
      if (mod === "backup") return renderBackup();
      if (["church", "payment", "config"].includes(mod)) return renderSingleton(mod);
      return renderList(mod);
    } catch (e) { c.innerHTML = `<div class="panel"><p class="err">${esc(e.message)}</p></div>`; }
  }
  function renderHome() {
    $("#content").innerHTML = `<div class="panel"><h2>Welcome, ${esc(A.me.name)}</h2><p class="lead">Choose a section on the left. Changes appear in the parish app within a few minutes – no website update is needed.</p>
      <div class="rows">${MODULES.filter(m => m[3]() && m[0] !== "home").map(m => `<div class="rowi"><div><b>${m[1]}</b></div><div class="act"><button class="btn sm" data-go="${m[0]}">Open</button></div></div>`).join("")}</div></div>`;
    $("#content").onclick = (e) => { const b = e.target.closest("[data-go]"); if (b) open(b.dataset.go); };
  }

  /* ---------------- generic forms ---------------- */
  const orgOptions = () => ORGS.filter(([id]) => has("CHURCH") || has("ANNOUNCEMENT") || has(ORG_ROLE[id] || "x") || (id === "school" && has("TRUST"))).map(([v, l]) => [v, l]);
  const SCHEMAS = {
    contacts: { title: "Parish contacts", lead: "Office bearers shown with call, WhatsApp and save-contact buttons.", label: (x) => x.name, sub: (x) => `${x.designation} · ${(ORGS.find(o => o[0] === x.group) || [0, x.group])[1]} · ${x.phone}`,
      fields: [["name", "Name", "text", { req: 1 }], ["designation", "Designation", "text", { req: 1 }], ["group", "Belongs to", "select", { opts: orgOptions }], ["phone", "Mobile number", "tel", { req: 1, hint: "With country code, e.g. +91 98476 83842" }], ["whatsapp", "WhatsApp number (if different)", "tel"], ["order", "Display order", "number"], ["photo", "Photograph (optional)", "image"], ["published", "Approved for public display", "check"]] },
    organisations: { title: "Organisations", lead: "Pages for Sunday School, Youth Association, Vanitha Samajam, Trust and the Public School. Sections left empty stay hidden from visitors.", label: (x) => x.name, sub: (x) => x.meeting || "",
      fields: [["name", "Full name", "text", { req: 1 }], ["short", "Short name", "text"], ["meeting", "Regular meeting", "text"], ["intro", "Introduction", "textarea"], ["sections", "Page sections", "sections"], ["links", "Website and social media links", "linklist"], ["link_notes", "Internal notes (not shown)", "lines"],
        ["logo", "School logo", "image", { only: "school" }], ["tagline", "School motto", "text", { only: "school", hint: "e.g. Learn • Grow • Shine" }], ["headline", "Headline", "text", { only: "school" }],
        ["admissions_open", "Admissions are open (shows the admission banner)", "check", { only: "school" }], ["admissions_title", "Admission banner text", "text", { only: "school", hint: "e.g. Admission Open 2027–28" }],
        ["classes", "Classes offered – one per line", "lines", { only: "school" }], ["highlights", "Why choose us – one per line", "lines", { only: "school" }],
        ["closing", "Closing line", "text", { only: "school" }], ["phone", "School phone", "text", { only: "school" }], ["whatsapp", "School WhatsApp number (optional)", "text", { only: "school" }],
        ["email", "School email (optional)", "text", { only: "school" }], ["address", "School address", "textarea", { only: "school" }], ["map_url", "Google Maps link (optional)", "text", { only: "school", hint: "Leave empty to search the address in Google Maps." }],
        ["timings", "School timings (optional)", "text", { only: "school" }]] },
    services: { title: "Church programme – regular services", lead: "Regular services and meetings repeat automatically on the app’s Church Programme calendar. Tick “Show on the home page” for the services the home page should list. Use exceptions to cancel or move a single date.", label: (x) => x.title, sub: (x) => ruleText(x.rule) + (x.start ? " · " + PC.fmtTime(x.start) : ""),
      fields: [["title", "Program name", "text", { req: 1 }], ["short_title", "Short name for the home page (optional)", "text"], ["group", "Show under a heading (optional)", "text", { hint: "Programmes with the same heading are shown together, e.g. “Sunday Service” for Morning Prayer and Holy Qurbana." }], ["rule", "Repeats", "rule"], ["start", "Start time", "time"], ["end", "End time", "time"], ["time_text", "Time in words (when there is no clock time)", "text", { hint: "e.g. During Holy Qurbana, After Holy Qurbana" }], ["sort", "Position in the day’s list (optional)", "time", { hint: "For programmes without a clock time: the time they fall at, used only to order the list." }], ["online", "Held online", "check"], ["featured", "Show on the home page", "check"], ["location", "Location", "text"], ["org", "Organisation (optional)", "select", { opts: () => [["", "—"]].concat(ORGS.slice(1)) }], ["note", "Display text (optional)", "text", { hint: "Replaces the automatic “Every Sunday” text" }], ["valid_from", "Starts from", "date"], ["valid_to", "Ends on", "date"]], extra: "overrides" },
    overrides: { title: "Exceptions", label: (x) => `${x.action === "cancel" ? "Cancelled" : "Moved"}: ${x.date}`, sub: (x) => x.note || "",
      fields: [["service_id", "Program", "select", { opts: () => (A.cache.services || []).map(s => [s.id, s.title]) }], ["date", "Date of the regular occurrence", "date", { req: 1 }], ["action", "Change", "select", { opts: () => [["cancel", "Cancel this date"], ["reschedule", "Move to another date or time"]] }], ["new_date", "New date", "date"], ["new_start", "New start time", "time"], ["note", "Note for visitors", "text"]] },
    events: { title: "Church programme – events & feasts", lead: "Feasts and parish programmes with a date; they appear on the Church Programme calendar and under Important Dates on the home page. Leave the date empty and mark it “to be confirmed” when it is not fixed yet.", label: (x) => x.title, sub: (x) => x.start ? x.start + (x.end && x.end !== x.start ? " → " + x.end : "") : "Date to be confirmed" + (x.month ? " (" + x.month + ")" : ""),
      fields: [["title", "Event", "text", { req: 1 }], ["start", "Start date", "date"], ["end", "End date", "date"], ["date_status", "Date status", "select", { opts: () => [["", "Confirmed"], ["to_be_confirmed", "To be confirmed"]] }], ["month", "Expected month (YYYY-MM)", "text"], ["kind", "Type", "select", { opts: () => [["parish", "Parish event"], ["liturgical", "Liturgical event"]] }], ["importance", "Importance", "select", { opts: () => [["normal", "Normal"], ["high", "High"], ["major", "Major feast"]] }], ["org", "Organisation (optional)", "select", { opts: () => [["", "—"]].concat(ORGS.slice(1)) }], ["fast", "This is a fasting period", "check"], ["note", "Note", "text"], ["source", "Source", "text"]] },
    announcements: { title: "Announcements", lead: "Paste the announcement text from Word, upload the PDF, or both. People can read the text in the app and view or download the PDF. It appears on the homepage at the publication time and leaves the homepage automatically after the expiry date.", label: (x) => (x.pinned ? "📌 " : "") + x.title, sub: (x) => `${x.date || ""} · ${(ORGS.find(o => o[0] === (x.org || "church")) || [0, ""])[1]}${x.expires_at ? " · expires " + x.expires_at.slice(0, 10) : ""}`,
      fields: [["title", "Title", "text", { req: 1 }], ["date", "Announcement date", "date", { req: 1 }], ["description", "Short description", "textarea", { hint: "One or two lines shown on the home page." }], ["body_html", "Announcement text", "richtext", { hint: "Paste the announcement straight from Word (Ctrl+V). Paragraphs, headings, bold, lists and tables are kept; colours, fonts and pictures are removed. People read this text in the app without downloading anything." }], ["pdf", "Announcement PDF (optional)", "pdf"], ["org", "Organisation", "select", { opts: orgOptions }], ["publish_at", "Publish at", "datetime", { hint: "Leave empty to publish immediately" }], ["expires_at", "Expires at", "datetime"], ["important", "Mark as important", "check"], ["pinned", "Pin to the homepage", "check"]] },
    documents: { title: "Documents", lead: "PDF documents shown on organisation pages.", label: (x) => x.title, sub: (x) => (ORGS.find(o => o[0] === x.org) || [0, ""])[1],
      fields: [["title", "Title", "text", { req: 1 }], ["date", "Date", "date"], ["org", "Organisation", "select", { opts: orgOptions }], ["pdf", "PDF file", "pdf"]] },
    photos: { title: "Photographs", lead: "Photographs shown on organisation pages.", label: (x) => x.caption || "Photo", sub: (x) => (ORGS.find(o => o[0] === x.org) || [0, ""])[1],
      fields: [["caption", "Caption", "text"], ["org", "Organisation", "select", { opts: orgOptions }], ["url", "Image", "image"]] },
    links: { title: "Website and social links", label: (x) => x.label, sub: (x) => x.url, fields: [["label", "Label", "text", { req: 1 }], ["url", "Link", "url", { req: 1 }], ["kind", "Type", "select", { opts: () => [["web", "Website"], ["instagram", "Instagram"], ["youtube", "YouTube"], ["facebook", "Facebook"], ["whatsapp", "WhatsApp"], ["map", "Map"]] }]] },
    church: { title: "Church information", lead: "Name, contact details and links used throughout the app.", fields: [["name", "Church name", "text", { req: 1 }], ["location", "Location", "text"], ["tagline_ml", "Name in Malayalam", "text", { ml: 1 }], ["phone", "Church phone", "tel"], ["whatsapp", "Church WhatsApp", "tel"], ["whatsapp_group", "WhatsApp group link", "url"], ["website", "Official website", "url"], ["email", "Email", "email"], ["map_url", "Map link", "url"], ["patron_image", "Patron image (small round icon)", "image"], ["patron_image_hero", "Patron image on the homepage", "image"], ["church_image", "Church building photo on the homepage", "image"]] },
    payment: { title: "Payment information", lead: "The church UPI QR code is shown exactly as supplied. This app does not process or record payments.", fields: [["payee_name", "Payee name (as shown in UPI apps)", "text"], ["upi_mobile", "UPI mobile number", "tel"], ["qr_display", "QR image shown in the app", "image"], ["qr_original", "Original QR file for download", "image"], ["upi_id", "UPI ID", "text", { hint: "Decoded from the church's own QR code. Never type a UPI ID made up from the mobile number." }], ["upi_uri", "UPI payment link", "text"], ["upi_id_verified", "UPI ID verified by the treasurer – show the “Pay with a UPI app” button", "check"], ["bank_account_name", "Bank account name", "text"], ["bank_account_number", "Account number", "text"], ["bank_account_type", "Account type", "text"], ["bank_ifsc", "IFSC code", "text"], ["bank_name", "Bank", "text"], ["purposes", "Payment purposes (one per line)", "lines"], ["instructions", "Payment instructions (one per line)", "lines"]] },
    config: { title: "App configuration", lead: "Controls how the permanent QR-code address behaves. Change these only when moving to a new system.", fields: [["mode", "Operating mode", "select", { opts: () => [["standalone", "Standalone Parish Connect"], ["integrated", "Integrated with Church Management System (via API)"], ["redirect", "Redirect visitors to another address"]] }], ["redirect_url", "Redirect address (used in redirect mode)", "url"], ["cms_api_base", "Church Management System API address", "url"], ["upcoming_days", "Days shown in “Coming up”", "number"], ["bible_link_template", "Bible link template", "text", { hint: "{q} = passage, {v} = version" }], ["bible_version", "Bible version", "text"], ["bible_version_deuterocanon", "Bible version for Sirach and other deuterocanonical books", "text"], ["default_language", "Default language", "select", { opts: () => [["en", "English"], ["ml", "Malayalam"]] }]] }
  };
  function ruleText(r) {
    if (!r) return ""; const d = { SU: "Sunday", MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday" }[r.byday];
    if (r.freq === "weekly") return "Every " + d;
    if (r.nth) return ["", "First", "Second", "Third", "Fourth", "Fifth"][r.nth] + " " + d + " of the month";
    if (r.after_day) return `First ${d} after the ${r.after_day}th`;
    return "";
  }
  const toLocal = (isoStr) => { if (!isoStr) return ""; const d = new Date(new Date(isoStr).getTime() + 330 * 60000); return d.toISOString().slice(0, 16); };
  const fromLocal = (v) => v ? new Date(new Date(v + ":00Z").getTime() - 330 * 60000).toISOString() : "";

  function fieldHTML([name, label, type, o], v) {
    o = o || {}; const id = "f_" + name, req = o.req ? "required" : "", hint = o.hint ? `<div class="hint">${esc(o.hint)}</div>` : "";
    switch (type) {
      case "richtext": return `<div class="field"><label id="${id}-l">${label}</label><div class="rte-bar" role="toolbar" aria-label="Formatting"><button type="button" data-rte="bold" aria-label="Bold"><b>B</b></button><button type="button" data-rte="italic" aria-label="Italic"><i>I</i></button><button type="button" data-rte="insertUnorderedList" aria-label="Bulleted list">• List</button><button type="button" data-rte="formatBlock" data-arg="H3" aria-label="Heading">Heading</button><button type="button" data-rte="removeFormat" aria-label="Clear formatting">Clear</button></div><div class="rte" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="${id}-l" data-rich="${name}">${PC.cleanHTML(v || "")}</div>${hint}</div>`;
      case "textarea": return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${name}" ${req}>${esc(v)}</textarea>${hint}</div>`;
      case "lines": return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${name}">${esc((v || []).join("\n"))}</textarea>${hint}</div>`;
      case "select": return `<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${name}">${o.opts().map(([k, l]) => `<option value="${esc(k)}" ${String(v || "") === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${hint}</div>`;
      case "check": return `<label class="check"><input type="checkbox" name="${name}" ${v ? "checked" : ""}>${label}</label>`;
      case "datetime": return `<div class="field"><label for="${id}">${label} <span class="muted small">(India time)</span></label><input id="${id}" type="datetime-local" name="${name}" value="${esc(toLocal(v))}">${hint}</div>`;
      case "rule": { const r = v || { freq: "weekly", byday: "SU" }; const mode = r.freq === "weekly" ? "weekly" : r.nth ? "nth" : "after";
        return `<fieldset><legend>${label}</legend><div class="two"><div class="field"><label>Pattern</label><select name="rule_mode"><option value="weekly" ${mode === "weekly" ? "selected" : ""}>Every week</option><option value="nth" ${mode === "nth" ? "selected" : ""}>Nth weekday of the month</option><option value="after" ${mode === "after" ? "selected" : ""}>First weekday after a date</option></select></div>
          <div class="field"><label>Day</label><select name="rule_byday">${["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map(d => `<option ${r.byday === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
          <div class="field"><label>Which week (Nth)</label><select name="rule_nth">${[1, 2, 3, 4, 5].map(n => `<option ${r.nth === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
          <div class="field"><label>After day of month</label><input type="number" name="rule_after" min="1" max="28" value="${esc(r.after_day || 13)}"></div></div></fieldset>`; }
      case "sections": return `<fieldset><legend>${label}</legend><div id="secs">${(v || []).map(secRow).join("")}</div><button type="button" class="btn sm" id="addsec">Add section</button></fieldset>`;
      case "linklist": return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${name}" placeholder="Instagram | https://instagram.com/...">${esc((v || []).map(l => `${l.label} | ${l.url}`).join("\n"))}</textarea><div class="hint">One per line: Label | https://link</div></div>`;
      case "pdf": case "image": return `<div class="field"><label>${label}</label><div class="pdfbox"><div class="cur" data-for="${name}">${v ? `<a href="${esc(v)}" target="_blank" rel="noopener">Current file</a>` : '<span class="muted">No file yet</span>'}</div>
          <input type="file" data-upload="${type}" data-name="${name}" accept="${type === "pdf" ? "application/pdf" : "image/jpeg,image/png,image/webp"}" style="margin-top:8px"><input type="hidden" name="${name}" value="${esc(v || "")}"><div class="hint">${type === "pdf" ? "PDF only, up to 10 MB." : "JPG, PNG or WebP, up to 5 MB."}${v ? " Choosing a new file replaces the current one." : ""}</div></div></div>`;
      default: return `<div class="field"><label for="${id}">${label}</label><input id="${id}" class="${o.ml ? "ml" : ""}" type="${type === "tel" ? "tel" : type === "url" ? "url" : type === "email" ? "email" : type === "number" ? "number" : type === "date" ? "date" : type === "time" ? "time" : "text"}" name="${name}" value="${esc(v == null ? "" : v)}" ${req}>${hint}</div>`;
    }
  }
  const secRow = (s) => `<div class="sec" style="border-top:1px solid var(--mist);padding:10px 0"><div class="two"><div class="field"><label>Section title</label><input type="text" data-sec="title" value="${esc(s.title)}"></div><label class="check"><input type="checkbox" data-sec="published" ${s.published === false ? "" : "checked"}>Show when filled in</label></div><div class="field"><label>Text</label><textarea data-sec="body">${esc(s.body || "")}</textarea></div><input type="hidden" data-sec="key" value="${esc(s.key || "")}"></div>`;
  function readForm(form, schema, base) {
    const it = Object.assign({}, base), fd = new FormData(form);
    for (const [name, , type] of schema.fields) {
      if (type === "check") it[name] = !!form.querySelector(`[name="${name}"]`).checked;
      else if (type === "lines") it[name] = (fd.get(name) || "").split("\n").map(s => s.trim()).filter(Boolean);
      else if (type === "number") it[name] = fd.get(name) === "" ? null : Number(fd.get(name));
      else if (type === "datetime") it[name] = fromLocal(fd.get(name));
      else if (type === "linklist") it[name] = (fd.get(name) || "").split("\n").map(l => l.split("|").map(s => s.trim())).filter(p => p[0] && p[1]).map(([label, url]) => ({ label, url, kind: /instagram/.test(url) ? "instagram" : /youtu/.test(url) ? "youtube" : /whatsapp/.test(url) ? "whatsapp" : /maps/.test(url) ? "map" : "web" }));
      else if (type === "sections") it[name] = $$(".sec", form).map(r => ({ key: $('[data-sec="key"]', r).value || $('[data-sec="title"]', r).value.toLowerCase().replace(/\W+/g, "-"), title: $('[data-sec="title"]', r).value, body: $('[data-sec="body"]', r).value || null, published: $('[data-sec="published"]', r).checked })).filter(s => s.title);
      else if (type === "rule") { const m = fd.get("rule_mode"), b = fd.get("rule_byday"); it.rule = m === "weekly" ? { freq: "weekly", byday: b } : m === "nth" ? { freq: "monthly", byday: b, nth: +fd.get("rule_nth") } : { freq: "monthly", byday: b, after_day: +fd.get("rule_after") }; }
      else if (type === "richtext") { const el = form.querySelector(`[data-rich="${name}"]`); it[name] = el ? PC.cleanHTML(el.innerHTML) : (it[name] || ""); }
      else if (type === "pdf") { it.pdf_url = fd.get(name) || it.pdf_url || ""; it.download_url = form.dataset.dl || it.download_url || ""; if (schema === SCHEMAS.documents) it.url = it.pdf_url; delete it.pdf; }
      else it[name] = fd.get(name);
    }
    return it;
  }
  function bindRich(form) {
    $$("[data-rich]", form).forEach(ed => {
      ed.addEventListener("paste", (e) => {
        const cd = e.clipboardData; if (!cd) return; e.preventDefault();
        const html = cd.getData("text/html"), txt = cd.getData("text/plain");
        document.execCommand("insertHTML", false, html ? PC.cleanHTML(html) : PC.textToHTML(txt));
      });
      ed.addEventListener("drop", (e) => e.preventDefault());
    });
    $$("[data-rte]", form).forEach(b => b.onclick = () => { const ed = b.closest(".field").querySelector("[data-rich]"); ed.focus(); document.execCommand(b.dataset.rte, false, b.dataset.arg || null); });
  }
  function bindUploads(form, org) {
    $$("[data-upload]", form).forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; const kind = inp.dataset.upload, cur = $(`.cur[data-for="${inp.dataset.name}"]`, form);
      const okType = kind === "pdf" ? f.type === "application/pdf" : /^image\/(jpeg|png|webp)$/.test(f.type);
      if (!okType) { cur.innerHTML = `<span class="err">${kind === "pdf" ? "Choose a PDF file." : "Choose a JPG, PNG or WebP image."}</span>`; inp.value = ""; return; }
      if (f.size > (kind === "pdf" ? 10 : 5) * 1048576) { cur.innerHTML = `<span class="err">The file is larger than ${kind === "pdf" ? 10 : 5} MB.</span>`; inp.value = ""; return; }
      cur.innerHTML = `<span class="muted">Uploading ${esc(f.name)}…</span>`;
      try {
        const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(f); });
        const up = await call("upload", { kind, filename: f.name, mime: f.type, data: b64, org: (form.querySelector('[name="org"]') || {}).value || org || "church" });
        form.querySelector(`input[type=hidden][name="${inp.dataset.name}"]`).value = up.url; if (kind === "pdf") form.dataset.dl = up.download_url;
        cur.innerHTML = `<span class="okmsg" style="display:inline-block">Uploaded: ${esc(up.name)}</span> <a href="${esc(up.url)}" target="_blank" rel="noopener">Preview</a>`;
      } catch (e) { cur.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    });
  }

  async function renderList(ent) {
    const sc = SCHEMAS[ent]; const items = await call("list", { entity: ent }); A.cache[ent] = items;
    if (ent === "services") A.cache.overrides = await call("list", { entity: "overrides" });
    const visible = items.filter(x => canEditClient(ent, x));
    let h = `<div class="panel"><h2>${sc.title}</h2><p class="lead">${sc.lead || ""}</p><div class="bar"><span class="grow muted small">${visible.length} item(s)</span><button class="btn primary sm" data-new="${ent}">Add</button></div>
      <div class="rows">${visible.length ? visible.map(x => rowHTML(ent, sc, x)).join("") : `<div class="rowi"><span class="muted">Nothing here yet. Choose Add to create the first item.</span></div>`}</div></div>`;
    if (sc.extra === "overrides") { const os = SCHEMAS.overrides, ov = A.cache.overrides || []; h += `<div class="panel" style="margin-top:16px"><h2>Exceptions to recurring programs</h2><p class="lead">Cancel or reschedule a single date without changing the pattern.</p><div class="bar"><span class="grow"></span><button class="btn primary sm" data-new="overrides">Add exception</button></div><div class="rows">${ov.length ? ov.map(x => rowHTML("overrides", os, x)).join("") : `<div class="rowi"><span class="muted">No exceptions.</span></div>`}</div></div>`; }
    $("#content").innerHTML = h;
    $("#content").onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.new) return editItem(b.dataset.new, null);
      const ent2 = b.dataset.ent, id = b.dataset.id, list = A.cache[ent2] || [];
      if (b.dataset.edit) return editItem(ent2, list.find(x => x.id === id));
      if (b.dataset.status) { if (b.dataset.status === "deleted" && !confirm("Delete this item? It will be removed from the app. A Super Admin can restore it from a backup.")) return; await call(b.dataset.status === "deleted" ? "remove" : "setStatus", { entity: ent2, id, status: b.dataset.status }); open(A.mod); }
    };
  }
  function canEditClient(ent, x) {
    if (has("CHURCH")) return true;
    if (["announcements", "documents", "photos"].includes(ent) && has("ANNOUNCEMENT")) return true;
    if (["services", "overrides", "events"].includes(ent) && has("CALENDAR")) return true;
    const org = ent === "contacts" ? x.group : ent === "organisations" ? x.id : x.org;
    return !!(org && ((ORG_ROLE[org] && has(ORG_ROLE[org])) || (org === "school" && has("TRUST"))));
  }
  function rowHTML(ent, sc, x) {
    const st = x.status || "published";
    const acts = [`<button class="btn sm" data-edit="1" data-ent="${ent}" data-id="${esc(x.id)}">Edit</button>`];
    if (ent === "announcements" && x.pdf_url) acts.unshift(`<a class="btn sm" href="${esc(x.pdf_url)}" target="_blank" rel="noopener">Preview</a>`);
    if (st === "draft") acts.push(`<button class="btn sm" data-status="published" data-ent="${ent}" data-id="${esc(x.id)}">Publish</button>`);
    if (st === "published") acts.push(`<button class="btn sm" data-status="archived" data-ent="${ent}" data-id="${esc(x.id)}">Archive</button>`);
    if (st === "archived") acts.push(`<button class="btn sm" data-status="published" data-ent="${ent}" data-id="${esc(x.id)}">Restore</button>`);
    acts.push(`<button class="btn sm danger" data-status="deleted" data-ent="${ent}" data-id="${esc(x.id)}">Delete</button>`);
    return `<div class="rowi"><div><b>${esc(sc.label(x))}<span class="st ${st}">${st}</span></b><small>${esc(sc.sub(x))}</small></div><div class="act">${acts.join("")}</div></div>`;
  }
  function editItem(ent, item) {
    const sc = SCHEMAS[ent], isNew = !item; item = item || { status: "draft", published: true, group: (orgOptions()[0] || [""])[0], org: ent === "announcements" || ent === "documents" || ent === "photos" ? (orgOptions()[0] || [""])[0] : "" };
    const v = (n) => n === "pdf" ? item.pdf_url || item.url : item[n];
    const fields = sc.fields.filter(f => !(f[3] && f[3].only) || f[3].only === item.id), scf = Object.assign({}, sc, { fields });
    $("#content").innerHTML = `<div class="panel"><h2>${isNew ? "Add" : "Edit"} – ${sc.title}</h2><form class="form" id="ef">${fields.map(f => fieldHTML(f, v(f[0]))).join("")}
      <p id="emsg"></p><div class="bar"><button class="btn primary" type="submit" data-as="published">${ent === "announcements" ? "Publish" : "Save and publish"}</button><button class="btn" type="submit" data-as="draft">Save as draft</button><button class="btn" type="button" id="cancel">Cancel</button></div></form></div>`;
    const form = $("#ef"); bindUploads(form); bindRich(form);
    const add = $("#addsec"); if (add) add.onclick = () => $("#secs").insertAdjacentHTML("beforeend", secRow({ title: "", body: "" }));
    $("#cancel").onclick = () => open(A.mod);
    let as = "published"; $$("[data-as]", form).forEach(b => b.onclick = () => as = b.dataset.as);
    form.onsubmit = async (e) => {
      e.preventDefault(); const m = $("#emsg");
      const it = readForm(form, scf, item); it.status = as;
      if (ent === "announcements" && as === "published" && !it.pdf_url && !it.description) { m.className = "err"; m.textContent = "Upload the announcement PDF or add a short description before publishing."; return; }
      if (it.expires_at && it.publish_at && it.expires_at <= it.publish_at) { m.className = "err"; m.textContent = "The expiry time must be after the publication time."; return; }
      try { await call("save", { entity: ent, item: it }); open(A.mod); } catch (err) { m.className = "err"; m.textContent = err.message; }
    };
  }
  async function renderSingleton(ent) {
    const sc = SCHEMAS[ent]; const item = (await call("list", { entity: ent }))[0] || {};
    $("#content").innerHTML = `<div class="panel"><h2>${sc.title}</h2><p class="lead">${sc.lead}</p>${ent === "config" ? `<p class="note">The permanent QR code always points to the same public address. “Redirect” sends visitors from that address to a new system; “Integrated” keeps this app and reads data from the Church Management System when its API is ready.</p>` : ""}
      <form class="form" id="ef">${sc.fields.map(f => fieldHTML(f, item[f[0]])).join("")}<p id="emsg"></p><div class="bar"><button class="btn primary" type="submit">Save</button></div></form></div>`;
    const form = $("#ef"); bindUploads(form); bindRich(form);
    form.onsubmit = async (e) => {
      e.preventDefault(); const m = $("#emsg"); const it = readForm(form, sc, item); it.status = "published";
      if (ent === "config" && it.mode === "redirect" && !it.redirect_url) { m.className = "err"; m.textContent = "Add the redirect address before choosing redirect mode."; return; }
      if (ent === "config" && it.mode === "redirect" && !confirm("All visitors who open the app (including from the printed QR code) will be sent to " + it.redirect_url + ". Continue?")) return;
      try { await call("save", { entity: ent, item: it }); m.className = "okmsg"; m.textContent = "Saved. The app shows the change within a few minutes."; } catch (err) { m.className = "err"; m.textContent = err.message; }
    };
  }

  /* ---------------- calendar admin ---------------- */
  const BOOKS = { "Gen": ["Genesis", "ഉല്പ."], "Exod": ["Exodus", "പുറ."], "Lev": ["Leviticus", "ലേവ്യ."], "Num": ["Numbers", "സംഖ്യ."], "Deut": ["Deuteronomy", "ആവ."], "Josh": ["Joshua", "യോശു."], "Judg": ["Judges", "ന്യായാ."], "Ruth": ["Ruth", "രൂത്ത്"], "1 Sam": ["1 Samuel", "1 ശമു."], "2 Sam": ["2 Samuel", "2 ശമു."], "1 Kgs": ["1 Kings", "1 രാജാ."], "2 Kgs": ["2 Kings", "2 രാജാ."], "Job": ["Job", "ഇയ്യോ."], "Ps": ["Psalms", "സങ്കീ."], "Prov": ["Proverbs", "സദൃ."], "Eccl": ["Ecclesiastes", "സഭാ."], "Isa": ["Isaiah", "ഏശാ."], "Jer": ["Jeremiah", "യിര."], "Ezek": ["Ezekiel", "ഹസ്കി."], "Dan": ["Daniel", "ദാനി."], "Hos": ["Hosea", "ഹോശ."], "Joel": ["Joel", "യോവേൽ"], "Mic": ["Micah", "മീഖാ."], "Hag": ["Haggai", "ഹഗ്ഗാ."], "Zech": ["Zechariah", "സഖ."], "Mal": ["Malachi", "മലാഖി"], "Sir": ["Sirach", "ബാർ ആസീറെ"], "Matt": ["Matthew", "മത്തായി"], "Mark": ["Mark", "മർക്കോസ്"], "Luke": ["Luke", "ലൂക്കോസ്"], "John": ["John", "യോഹന്നാൻ"], "Acts": ["Acts", "പ്രക്സീസ്"], "Rom": ["Romans", "റോമ."], "1 Cor": ["1 Corinthians", "1 കൊരി."], "2 Cor": ["2 Corinthians", "2 കൊരി."], "Gal": ["Galatians", "ഗലാ."], "Eph": ["Ephesians", "എഫെ."], "Phil": ["Philippians", "ഫിലി."], "Col": ["Colossians", "കൊലോ."], "1 Thess": ["1 Thessalonians", "1 തെസ്സ."], "2 Thess": ["2 Thessalonians", "2 തെസ്സ."], "1 Tim": ["1 Timothy", "1 തീമോ."], "2 Tim": ["2 Timothy", "2 തീമോ."], "Titus": ["Titus", "തീത്തോ."], "Phlm": ["Philemon", "ഫിലേ."], "Heb": ["Hebrews", "എബ്രാ."], "Jas": ["James", "യാക്കോബ്"], "1 Pet": ["1 Peter", "1 പത്രോ."], "2 Pet": ["2 Peter", "2 പത്രോ."], "1 John": ["1 John", "1 യോഹ."], "2 John": ["2 John", "2 യോഹ."], "3 John": ["3 John", "3 യോഹ."], "Jude": ["Jude", "യൂദാ"], "Rev": ["Revelation", "വെളിപാട്"] };
  const BOOK_RE = new RegExp("^(" + Object.keys(BOOKS).sort((a, b) => b.length - a.length).map(b => b.replace(/ /g, "\\s")).join("|") + ")\\s+(.*)$");
  function parseRef(s) {
    const parts = []; let cur = null;
    for (const tok of s.split(",").map(t => t.trim()).filter(Boolean)) {
      const m = tok.match(BOOK_RE);
      if (m) { cur = m[1].replace(/\s+/g, " "); parts.push([cur, m[2]]); }
      else if (!cur) throw new Error(`“${s}” must start with a book abbreviation such as Matt, Luke, Isa or 1 Cor.`);
      else parts[parts.length - 1][1] += ", " + tok;
    }
    if (!parts.length) throw new Error("Empty reference");
    return { ref: parts.map(([b, v]) => `${b} ${v}`).join("; "), ref_ml: parts.map(([b, v]) => `${BOOKS[b][1]} ${v}`).join("; "), query: parts.map(([b, v]) => `${BOOKS[b][0]} ${v.replace(/\s/g, "")}`).join(";"), books: parts.map(([b]) => BOOKS[b][0]), testament: parts.every(([b]) => Object.keys(BOOKS).indexOf(b) < 27) ? "OT" : "NT" };
  }
  const refsToText = (L) => (L || []).map(r => r.ref.replace(/; /g, ", ")).join("\n");
  const textToRefs = (t) => t.split("\n").map(s => s.trim()).filter(Boolean).map(parseRef);

  async function renderCalendarAdmin(sel) {
    const years = (await call("calendarYears")).sort((a, b) => a.year - b.year);
    const now = PC.todayISO(), thisY = +now.slice(0, 4);
    const y = (sel && sel.y) || ((years.find(x => x.year === thisY) || years[0] || {}).year) || thisY;
    const ym = years.find(x => x.year === y), cov = ym && ym.meta && ym.meta.coverage;
    const m = (sel && sel.m) || (y === thisY && (!cov || (now >= cov.from && now <= cov.to)) ? +now.slice(5, 7) : cov ? +cov.from.slice(5, 7) : 1);
    const days = years.length ? await call("calendarMonth", { year: y, month: m }) : [];
    A.cache.calDays = days;
    $("#content").innerHTML = `<div class="panel"><h2>Liturgical calendar</h2><p class="lead">Edit individual dates, or import a complete new year. Each year is stored separately; the 2027 data is never reused for other years.</p>
      <div class="bar"><select id="cy" class="btn">${years.map(x => `<option ${x.year === y ? "selected" : ""} value="${x.year}">${x.year} (${x.status})</option>`).join("") || "<option>No years imported</option>"}</select>
      <select id="cm" class="btn">${PC.MONTHS.map((n, i) => `<option value="${i + 1}" ${i + 1 === m ? "selected" : ""}>${n}</option>`).join("")}</select><span class="grow"></span>
      <label class="btn sm">Import year (JSON or CSV)<input type="file" id="cimp" accept=".json,.csv,application/json,text/csv" hidden></label></div>
      <p id="cmsg"></p>
      <div class="calgrid">${days.map(d => `<button class="calday ${d.verification && d.verification.status === "flagged_for_review" ? "flag" : ""}" data-date="${d.date}"><b>${d.day}</b> <span class="st ${d.verification ? d.verification.status : ""}" style="margin:0">${d.verification && d.verification.status === "flagged_for_review" ? "check" : d.publication_status === "draft" ? "draft" : ""}</span><span>${esc(((d.titles[0] || {}).en) || (d.commemorations ? d.commemorations.en.slice(0, 60) : "—"))}</span></button>`).join("")}</div></div>`;
    $("#cy").onchange = () => renderCalendarAdmin({ y: +$("#cy").value, m: +$("#cm").value });
    $("#cm").onchange = () => renderCalendarAdmin({ y: +$("#cy").value, m: +$("#cm").value });
    $(".calgrid").onclick = (e) => { const b = e.target.closest("[data-date]"); if (b) editDay(A.cache.calDays.find(d => d.date === b.dataset.date), { y, m }); };
    $("#cimp").onchange = async (e) => {
      const f = e.target.files[0]; const msg = $("#cmsg"); if (!f) return;
      try {
        const text = await f.text(); const cal = f.name.toLowerCase().endsWith(".csv") ? csvToCalendar(text) : JSON.parse(text);
        const flagged = cal.days.filter(d => d.verification && d.verification.status === "flagged_for_review").length;
        if (!confirm(`Import the ${cal.calendar_year} calendar with ${cal.days.length} days (${flagged} flagged for checking)? This replaces any existing ${cal.calendar_year} calendar.`)) return;
        const r = await call("calendarImport", { calendar: cal, publish: true });
        msg.className = "okmsg"; msg.textContent = `Imported ${r.days} days for ${r.year} (${r.status}).`; setTimeout(() => renderCalendarAdmin({ y: r.year, m: 1 }), 900);
      } catch (err) { msg.className = "err"; msg.textContent = err.message; }
    };
  }
  function editDay(d, back) {
    const t1 = d.titles.find(t => t.role === "primary") || { en: "", ml: "" }, t2 = d.titles.find(t => t.role === "secondary") || { en: "", ml: "" };
    const g = d.readings.gospel;
    $("#content").innerHTML = `<div class="panel"><h2>${PC.fmt(d.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2><p class="lead">${esc(d.malayalam_date.display_en)} · source page ${d.source.page}</p>
      <form class="form" id="df">
      <fieldset><legend>Liturgical title</legend><div class="two"><div class="field"><label>English</label><input type="text" name="t1en" value="${esc(t1.en)}"></div><div class="field"><label>Malayalam</label><input type="text" class="ml" name="t1ml" value="${esc(t1.ml)}"></div>
        <div class="field"><label>Second line – English</label><input type="text" name="t2en" value="${esc(t2.en)}"></div><div class="field"><label>Second line – Malayalam</label><input type="text" class="ml" name="t2ml" value="${esc(t2.ml)}"></div></div></fieldset>
      <fieldset><legend>Commemorations and church feasts</legend><div class="two"><div class="field"><label>English</label><textarea name="cen">${esc(d.commemorations ? d.commemorations.en : "")}</textarea></div><div class="field"><label>Malayalam</label><textarea class="ml" name="cml">${esc(d.commemorations ? d.commemorations.ml : "")}</textarea></div></div></fieldset>
      <fieldset><legend>Fasting, holidays and importance</legend><div class="two"><div class="field"><label>Fast – English</label><input type="text" name="fen" value="${esc(d.fasting ? d.fasting.en : "")}"></div><div class="field"><label>Fast – Malayalam</label><input type="text" class="ml" name="fml" value="${esc(d.fasting ? d.fasting.ml : "")}"></div>
        <div class="field"><label>Public holidays (one per line: Malayalam | English)</label><textarea name="hol">${esc(d.public_holidays.map(h => h.ml + " | " + h.en).join("\n"))}</textarea></div>
        <div class="field"><label>Importance</label><select name="imp">${["normal", "sunday", "high", "major"].map(x => `<option ${d.importance === x ? "selected" : ""}>${x}</option>`).join("")}</select><label class="check" style="margin-top:12px"><input type="checkbox" name="th" ${d.thaniya_day ? "checked" : ""}>Thaniya day (●)</label></div></div></fieldset>
      <fieldset><legend>Bible readings – one reference per line, e.g. “Matt 4:1-11” or “Isa 60:1-7, 11-16”</legend><div class="two">
        <div class="field"><label>Evening Prayer gospel (unmarked)</label><textarea name="ev">${esc(refsToText(g.evening))}</textarea></div><div class="field"><label>Morning Prayer gospel (*)</label><textarea name="mo">${esc(refsToText(g.morning))}</textarea></div>
        <div class="field"><label>Holy Qurbana gospel (red)</label><textarea name="qu">${esc(refsToText(g.qurbana))}</textarea></div><div class="field"><label>Special service gospel (**)</label><textarea name="sp">${esc(refsToText(g.special))}</textarea></div>
        <div class="field"><label>Old Testament</label><textarea name="ot">${esc(refsToText(d.readings.old_testament))}</textarea></div><div class="field"><label>Apostolic (Acts / Epistles)</label><textarea name="ap">${esc(refsToText(d.readings.apostolic))}</textarea></div></div>
        ${d.readings.additional_services.length ? `<p class="hint">This day also has readings for: ${d.readings.additional_services.map(s => esc(s.label.en)).join(", ")} (kept unchanged; edit them through calendar import).</p>` : ""}</fieldset>
      <fieldset><legend>Verification and publication</legend><div class="two"><div class="field"><label>Verification status</label><select name="vs">${[["transcribed_pending_review", "Transcribed – awaiting review"], ["verified", "Verified against the printed calendar"], ["flagged_for_review", "Flagged – needs checking"], ["no_entry_in_source", "No entry in the printed calendar"]].map(([k, l]) => `<option value="${k}" ${d.verification.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div class="field"><label>Publication</label><select name="ps"><option value="published">Published</option><option value="draft" ${d.publication_status === "draft" ? "selected" : ""}>Draft (hidden from visitors)</option></select></div></div>
        <div class="field"><label>Verification notes (one per line; shown to visitors while flagged)</label><textarea name="vn">${esc(d.verification.notes.join("\n"))}</textarea></div></fieldset>
      <p id="dmsg"></p><div class="bar"><button class="btn primary" type="submit">Save date</button><button class="btn" type="button" id="dback">Back to month</button></div></form></div>`;
    $("#dback").onclick = () => renderCalendarAdmin(back);
    $("#df").onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target), m = $("#dmsg");
      try {
        const nd = JSON.parse(JSON.stringify(d));
        nd.titles = []; if (f.get("t1en") || f.get("t1ml")) nd.titles.push({ en: f.get("t1en"), ml: f.get("t1ml"), role: "primary" }); if (f.get("t2en") || f.get("t2ml")) nd.titles.push({ en: f.get("t2en"), ml: f.get("t2ml"), role: "secondary" });
        nd.commemorations = f.get("cen") || f.get("cml") ? { en: f.get("cen"), ml: f.get("cml") } : null;
        nd.fasting = f.get("fen") || f.get("fml") ? { en: f.get("fen"), ml: f.get("fml") } : null;
        nd.public_holidays = f.get("hol").split("\n").map(l => l.split("|").map(s => s.trim())).filter(p => p[0]).map(([ml, en]) => ({ ml, en: en || ml }));
        nd.importance = f.get("imp"); nd.thaniya_day = !!e.target.th.checked;
        nd.readings.gospel = { evening: textToRefs(f.get("ev")), morning: textToRefs(f.get("mo")), qurbana: textToRefs(f.get("qu")), special: textToRefs(f.get("sp")) };
        nd.readings.old_testament = textToRefs(f.get("ot")); nd.readings.apostolic = textToRefs(f.get("ap"));
        nd.verification.status = f.get("vs"); nd.verification.notes = f.get("vn").split("\n").map(s => s.trim()).filter(Boolean); nd.publication_status = f.get("ps");
        await call("calendarSaveDay", { day: nd }); m.className = "okmsg"; m.textContent = "Saved.";
      } catch (err) { m.className = "err"; m.textContent = err.message; }
    };
  }
  /* CSV import: same columns as the exported calendar-YYYY.csv (edit in Excel / Google Sheets, then import). */
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false; text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = rows.shift(); return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
  }
  function csvToCalendar(text) {
    const rows = parseCSV(text); if (!rows.length || !rows[0].date) throw new Error("The CSV must have the same columns as the exported calendar CSV.");
    const year = +rows[0].date.slice(0, 4); const WDml = ["ഞായർ", "തിങ്കൾ", "ചൊവ്വ", "ബുധൻ", "വ്യാഴം", "വെള്ളി", "ശനി"];
    const split = (s) => s ? s.split(" | ").map(x => x.trim()).filter(Boolean).map(parseRef) : [];
    const days = rows.map(r => {
      const ten = r.title_en ? r.title_en.split(" / ") : [], tml = r.title_ml ? r.title_ml.split(" / ") : [];
      const dt = r.date, wd = PC.dow(dt);
      return { date: dt, year, month: +dt.slice(5, 7), day: +dt.slice(8), weekday: { en: PC.WD[wd], ml: WDml[wd] },
        malayalam_date: { display_en: r.malayalam_date, display_ml: r.malayalam_date, day: +(r.malayalam_date.match(/\d+/) || [0])[0] }, syriac_month: { en: "", ml: "" },
        titles: ten.map((en, i) => ({ en, ml: tml[i] || "", role: i ? "secondary" : "primary" })), public_holidays: r.public_holidays ? r.public_holidays.split("; ").map(h => ({ en: h, ml: h })) : [],
        fasting: r.fasting_en ? { en: r.fasting_en, ml: r.fasting_en } : null, thaniya_day: r.thaniya_day === "yes",
        commemorations: r.commemorations_en || r.commemorations_ml ? { en: r.commemorations_en, ml: r.commemorations_ml } : null,
        readings: { gospel: { evening: split(r.evening_gospel), morning: split(r.morning_gospel), qurbana: split(r.qurbana_gospel), special: split(r.special_gospel) }, old_testament: split(r.old_testament), apostolic: split(r.apostolic), additional_services: [] },
        importance: r.importance || "normal", parish_events: [], source: { document: "Imported CSV", page: +r.source_page || null },
        verification: { status: r.verification_status || "transcribed_pending_review", notes: r.verification_notes ? [r.verification_notes] : [] }, publication_status: "published" };
    });
    return { schema_version: "1.0", calendar_year: year, source: { document: "Imported from CSV" }, legend: null, months: [], days, verification_flags: [] };
  }

  /* ---------------- administrators, audit, backup ---------------- */
  async function renderAdmins() {
    const list = await call("admins");
    $("#content").innerHTML = `<div class="panel"><h2>Administrators</h2><p class="lead">Only people registered here can sign in. Office bearers are not given access automatically.</p>
      <div class="bar"><span class="grow"></span><button class="btn primary sm" id="addadm">Register administrator</button></div>
      <div class="rows">${list.map(a => `<div class="rowi"><div><b>${esc(a.name)}<span class="st ${a.active ? "published" : "archived"}">${a.active ? "active" : "inactive"}</span>${a.locked ? '<span class="st draft">locked</span>' : ""}${a.must_change_pin ? '<span class="st draft">temporary PIN</span>' : ""}</b><small>+${esc(a.mobile)} · ${a.roles.map(r => ROLE_LABEL[r]).join(", ")}${a.last_login ? " · last sign-in " + new Date(a.last_login).toLocaleString("en-IN") : ""}</small></div>
        <div class="act"><button class="btn sm" data-aedit="${a.id}">Edit</button><button class="btn sm" data-areset="${a.id}">Reset PIN</button><button class="btn sm" data-arevoke="${a.id}">Sign out everywhere</button></div></div>`).join("")}</div></div>`;
    A.cache.admins = list;
    $("#addadm").onclick = () => adminForm(null);
    $("#content").onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.aedit) adminForm(list.find(a => a.id === b.dataset.aedit));
      if (b.dataset.areset) { const p = prompt("Enter a temporary PIN (6–8 digits). Give it to the administrator in person; they must change it at next sign-in."); if (p) { try { await call("adminResetPin", { id: b.dataset.areset, temp_pin: p }); alert("PIN reset. Their existing sessions were signed out."); } catch (err) { alert(err.message); } } }
      if (b.dataset.arevoke) { try { const r = await call("adminRevokeSessions", { id: b.dataset.arevoke }); alert(`${r.revoked || 0} session(s) signed out.`); } catch (err) { alert(err.message); } }
    };
  }
  /* Office-bearer positions and the rights the parish agreed for each. Choosing a position ticks the roles; they can still be adjusted. */
  const POSITIONS = [
    ["", "— choose a position (optional) —", []],
    ["church-secretary", "Church Secretary", ["CHURCH", "ANNOUNCEMENT"]], ["church-treasurer", "Church Treasurer", ["CHURCH", "ANNOUNCEMENT"]],
    ["church-joint-secretary", "Church Joint Secretary", ["CHURCH", "ANNOUNCEMENT"]], ["church-joint-treasurer", "Church Joint Treasurer", ["CHURCH", "ANNOUNCEMENT"]],
    ["ss-hm", "Sunday School Headmaster", ["SUNDAY_SCHOOL"]],
    ["youth-secretary", "Youth Association Secretary", ["YOUTH"]], ["youth-treasurer", "Youth Association Treasurer", ["YOUTH"]],
    ["vanitha-secretary", "Vanitha Samajam Secretary", ["VANITHA"]], ["vanitha-treasurer", "Vanitha Samajam Treasurer", ["VANITHA"]],
    ["trust-secretary", "Trust Secretary (Trust and Public School)", ["TRUST", "SCHOOL"]], ["trust-treasurer", "Trust Treasurer (Trust and Public School)", ["TRUST", "SCHOOL"]]];
  function adminForm(a) {
    $("#content").innerHTML = `<div class="panel"><h2>${a ? "Edit administrator" : "Register administrator"}</h2><form class="form" id="af">
      <div class="two"><div class="field"><label>Name</label><input type="text" name="name" required value="${esc(a ? a.name : "")}"></div><div class="field"><label>Registered mobile number</label><input type="tel" name="mobile" required value="${esc(a ? "+" + a.mobile : "")}"></div></div>
      <div class="field"><label for="apos">Position</label><select id="apos">${POSITIONS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("")}</select><div class="hint">Church Secretary, Treasurer, Joint Secretary and Joint Treasurer update all church material. Sunday School Headmaster, and the Youth Association and Vanitha Samajam Secretary and Treasurer, update their own organisation. Trust Secretary and Treasurer update the Trust and the Public School.</div></div>
      <fieldset><legend>Roles</legend><div class="checks">${Object.entries(ROLE_LABEL).map(([k, l]) => `<label class="check"><input type="checkbox" name="role" value="${k}" ${a && a.roles.includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div></fieldset>
      ${a ? `<label class="check"><input type="checkbox" name="active" ${a.active ? "checked" : ""}>Account active</label>` : `<div class="field"><label>Temporary PIN</label><input type="password" inputmode="numeric" name="pin" minlength="6" maxlength="8" required><div class="hint">Share it with the person directly. They must choose their own PIN at first sign-in.</div></div>`}
      <p id="amsg"></p><div class="bar"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" id="acancel">Cancel</button></div></form></div>`;
    $("#acancel").onclick = () => renderAdmins();
    $("#apos").onchange = (e) => { const p = POSITIONS.find(x => x[0] === e.target.value); if (!p || !p[0]) return; $$('input[name="role"]', $("#af")).forEach(c => c.checked = p[2].includes(c.value)); };
    $("#af").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, m = $("#amsg");
      const adm = { id: a ? a.id : undefined, name: f.name.value, mobile: f.mobile.value, roles: $$('input[name="role"]:checked', f).map(x => x.value), active: a ? f.active.checked : true };
      try { await call("adminSave", { admin: adm, temp_pin: a ? undefined : f.pin.value }); renderAdmins(); } catch (err) { m.className = "err"; m.textContent = err.message; }
    };
  }
  async function renderAudit() {
    const rows = await call("audit", { limit: 300 });
    $("#content").innerHTML = `<div class="panel"><h2>Activity history</h2><p class="lead">Every sign-in, change, upload and import, newest first.</p>
      ${rows.length ? `<div style="overflow-x:auto"><table class="audit"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Section</th><th>Details</th></tr></thead><tbody>${rows.map(r => `<tr><td>${new Date(r.ts).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td>${esc(r.admin)}</td><td>${esc(r.action)}</td><td>${esc(r.entity)}</td><td>${esc(r.summary || r.id)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No activity recorded yet.</p>`}</div>`;
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function renderBackup() {
    $("#content").innerHTML = `<div class="panel"><h2>Import, export and backup</h2><p class="lead">A full backup is also saved automatically every Monday to the church Google Drive “Backups” folder.</p>
      <div class="rows">
        <div class="rowi"><div><b>First-time setup: import the parish data</b><small>Loads the church details, contacts, organisations, programs and 2027 events supplied with the app.</small></div><div class="act"><button class="btn sm" id="seed">Import parish data</button><button class="btn sm" id="seedcal">Import bundled calendars (Dec 2026 + 2027)</button></div></div>
        <div class="rowi"><div><b>Download a full backup</b><small>All content and calendars as one JSON file (no PINs are included).</small></div><div class="act"><button class="btn sm" id="bk">Download backup</button></div></div>
        <div class="rowi"><div><b>Restore from a backup</b><small>Replaces all content with the backup. Administrators are not changed.</small></div><div class="act"><label class="btn sm danger">Choose backup file<input type="file" id="rs" accept=".json" hidden></label></div></div>
      </div><p id="bmsg"></p></div>`;
    const msg = (t, ok) => { const m = $("#bmsg"); m.className = ok ? "okmsg" : "err"; m.textContent = t; };
    $("#seed").onclick = async () => { if (!confirm("Import the bundled parish data? Existing items with the same IDs are overwritten.")) return; try { const seed = await PC.getJSON("data/parish.json"); const r = await call("importSeed", { seed }); msg(`Imported ${r.imported || 0} items.`, true); } catch (e) { msg(e.message); } };
    $("#seedcal").onclick = async () => { try { const idx = await PC.getJSON("data/calendar-index.json"), done = []; for (const y of idx.years) { const cal = await PC.getJSON(idx.files[y] || `data/calendar-${y}.json`); const r = await call("calendarImport", { calendar: cal, publish: true }); done.push(`${r.year}: ${r.days} days`); } msg(`Imported ${done.join("; ")}.`, true); } catch (e) { msg(e.message); } };
    $("#bk").onclick = async () => { try { const b = await call("exportBackup"); download(`parish-connect-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b, null, 1), "application/json"); msg("Backup downloaded.", true); } catch (e) { msg(e.message); } };
    $("#rs").onchange = async (e) => { const f = e.target.files[0]; if (!f || !confirm("Replace ALL current content with this backup?")) return; try { const r = await call("restoreBackup", { backup: JSON.parse(await f.text()) }); msg(`Restored ${r.restored} items.`, true); } catch (err) { msg(err.message); } };
  }

  /* ---------------- boot ---------------- */
  (async function boot() {
    if (A.token && LIVE) { try { A.me = await call("me"); return A.me.must_change_pin ? renderChangePin(true) : renderShell(); } catch (e) { /* falls through to login */ } }
    renderLogin();
  })();
})();
