/* St. Ignatius JSO Church – Digital Parish Connect (public app, v1.2)
   Home: one-screen dashboard following the parish-approved design.
   Calendar: Liturgical Calendar (printed calendar sheets) and Church Programme (parish services and events) kept separate. */
(function () {
  const I = window.ICONS, A = window.ART, $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = { pub: null, source: null, cal: {}, lang: PC.LS.get("pc.lang") || "en", today: PC.todayISO(), stack: [],
    cv: { kind: "lit", mode: "week", y: null, m: null, week: null, q: "", searching: false } };

  /* ---------------- helpers ---------------- */
  const tel = (p) => "tel:" + String(p).replace(/[^\d+]/g, "");
  const wa = (p) => "https://wa.me/" + String(p).replace(/\D/g, "");
  /* Language: "en" English only · "ml" Malayalam only · "both" English with Malayalam beneath */
  if (!["en", "ml", "both"].includes(S.lang)) S.lang = "en";
  const ML = () => S.lang === "ml";
  const pick = (o) => o ? (ML() ? o.ml || o.en : o.en || o.ml) : "";
  const other = (o) => o ? (ML() ? o.en : o.ml) : "";
  const second = (o) => S.lang === "both" && o && o.ml && o.ml !== o.en ? o.ml : "";
  const L = (en, ml) => ML() ? ml : en;
  const refTxt = (r) => ML() ? r.ref_ml || r.ref : r.ref;
  const fmtL = (s, o) => ML() ? new Intl.DateTimeFormat("ml-IN", Object.assign({ timeZone: "UTC" }, o)).format(PC.parse(s)) : PC.fmt(s, o);
  function langSeg() {
    return `<div class="langseg" role="group" aria-label="Calendar language">${[["en", "English"], ["ml", "മലയാളം"], ["both", "Both · രണ്ടും"]].map(([k, l]) => `<button data-setlang="${k}" aria-pressed="${S.lang === k}" class="${k === "en" ? "" : "ml"}">${l}</button>`).join("")}</div>`;
  }
  const mlc = (alt) => (S.lang === "ml") !== !!alt ? "ml" : "";
  const sm = (s) => PC.fmt(s, { day: "numeric", month: "short" });
  function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2400); }
  /* Copy that also works in file viewers (no secure context): falls back to a hidden text box */
  async function copy(text) {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); toast("Copied"); return; } } catch (_) { }
    const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand("copy"); } catch (_) { } t.remove();
    ok ? toast("Copied") : prompt("Copy:", text);
  }
  function vcard(c) {
    const v = ["BEGIN:VCARD", "VERSION:3.0", `FN:${c.name}`, `N:${c.name};;;;`, `TITLE:${c.designation}`, `ORG:${S.pub.church.name}`, `TEL;TYPE=CELL:${String(c.phone).replace(/\s/g, "")}`, "END:VCARD"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([v], { type: "text/vcard" }));
    a.download = c.name.replace(/[^\w]+/g, "_") + ".vcf"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  const initial = (n) => n.replace(/^((Rev|Fr|Mr|Ms|Mrs|Dr)\.\s*)+/g, "").charAt(0);

  /* ---------------- data access ---------------- */
  async function year(y) { if (!(y in S.cal)) S.cal[y] = await PC.loadCalendarYear(y); return S.cal[y]; }
  async function day(s) { const c = await year(+s.slice(0, 4)); return c ? dayMap(c)[s] || null : null; }
  const dayMap = (c) => c ? (c._map || (c._map = Object.fromEntries(c.days.map(d => [d.date, d])))) : {};
  const covers = (c, s) => !!c && (!c.coverage || (s >= c.coverage.from && s <= c.coverage.to));
  const eventsOn = (s) => (S.pub.events || []).filter(e => e.status !== "archived" && e.start && s >= e.start && s <= (e.end || e.start));
  const svcFor = (a, b) => PC.occurrences(S.pub.services || [], S.pub.overrides || [], a, b);
  const primaryTitle = (d) => d ? d.titles.find(x => x.role === "primary") || d.titles[0] || null : null;
  const contactsOf = (g) => (S.pub.contacts || []).filter(c => c.group === g && c.published !== false).sort((a, b) => a.order - b.order);
  const mondayOf = (s) => PC.addDays(s, -((PC.dow(s) + 6) % 7));
  function annState() {
    const now = new Date().toISOString();
    const all = (S.pub.announcements || []).filter(a => a.status !== "draft" && a.status !== "deleted" && (!a.publish_at || a.publish_at <= now));
    const active = all.filter(a => a.status !== "archived" && (!a.expires_at || a.expires_at > now))
      .sort((a, b) => (b.pinned - a.pinned) || String(b.date || b.publish_at).localeCompare(String(a.date || a.publish_at)));
    const prev = all.filter(a => !active.includes(a)).sort((a, b) => String(b.date || b.publish_at).localeCompare(String(a.date || a.publish_at)));
    return { active, prev };
  }
  const drapeFor = (d) => { // liturgical colour of the cloth on the Today artwork
    if (!d) return "#8B1E2D";
    const f = d.fasting ? d.fasting.en : "";
    if (/Passion|Hasha/.test(f) || /Good Friday/.test((primaryTitle(d) || {}).en || "")) return "#5B0F1C";
    if (f) return "#6B2C91";
    if (d.importance === "major") return "#F4F1E6";
    return "#8B1E2D";
  };

  /* ================= HOME (single-screen dashboard) ================= */
  async function renderHome() {
    const t = S.today, d = await day(t), cal = await year(+t.slice(0, 4));
    return `<div class="home">
      ${heroHTML()}
      <section class="qc" aria-labelledby="qc-h"><h2 id="qc-h" class="tabtitle">Quick Connect</h2>${tilesHTML()}</section>
      <section class="orgband" aria-labelledby="org-h"><h2 id="org-h" class="orgbanner">${A.swirl("sw l")}<span>${I("people")}Our Organisations</span>${A.swirl("sw r")}</h2>${orgRowHTML()}</section>
      <div class="duo">${await todayHTML(S.homeDay || t, await day(S.homeDay || t), await year(+(S.homeDay || t).slice(0, 4)))}${annHomeHTML()}</div>
      <div class="duo">${servicesHomeHTML()}${datesHomeHTML(t)}</div>
      ${homeFootHTML()}<div class="scenery">${A.landscape()}</div>
      ${S.source !== "live" ? `<p class="previewnote">${S.source === "cache" ? "Offline – showing the last saved information" : "Preview – bundled data, not yet connected to the parish database"}</p>` : ""}
    </div>`;
  }
  function heroHTML() {
    const c = S.pub.church, n = annState().active.length;
    return `<header class="hero">
      <div class="hero-sky"></div>
      <img class="hero-saint" src="${esc(c.patron_image_hero || "assets/img/patron-hero.jpg")}" alt="Patron saint of the parish">
      <img class="hero-church" src="${esc(c.church_image || "assets/img/church-hero.jpg")}" alt="${esc(c.name)}">
      <div class="hero-tools"><a class="roundbtn" href="#/announcements" aria-label="Announcements${n ? ", " + n + " current" : ""}">${I("bell")}${n ? `<i class="badge">${n}</i>` : ""}</a><button class="roundbtn lang" data-lang aria-label="Show Malayalam">മല</button></div>
      <div class="hero-text">${A.cross("hero-cross")}
        <h1>${esc(c.name.replace(/ Church$/, ""))}<br>Church</h1>
        <p class="hero-loc">${A.rule("rl")}<span>${esc(c.location)}</span>${A.rule("rr")}</p>
        <p class="hero-ribbon">${A.laurel("lau l")}<span>Digital Parish Connect</span>${A.laurel("lau r")}</p></div>
    </header>`;
  }
  function tilesHTML() {
    const c = S.pub.church;
    const q = [["user", "Connect with Vicar", "#/contacts", "t-maroon"], ["people", "Church Office Bearers", "#/contacts", "t-navy"],
      ["phone", "Call Church", tel(c.phone), "t-red"], ["whatsapp", "WhatsApp Church", wa(c.whatsapp), "t-green"],
      ["people", "Join WhatsApp Group", c.whatsapp_group, "t-purple"], ["calendar", "Church Calendar", "#/calendar", "t-gold"],
      ["rupee", "Church Payments", "#/pay", "t-violet"], ["megaphone", "Announce&shy;ments", "#/announcements", "t-ink"]];
    return `<nav class="tiles" aria-label="Quick Connect">${q.map(([i, l, h, k]) => `<a class="tile ${k}" href="${esc(h)}" ${/^https?:/.test(h) ? 'target="_blank" rel="noopener"' : ""}>${I(i)}<span>${l}</span></a>`).join("")}</nav>`;
  }
  function homeFootHTML() {
    const c = S.pub.church;
    return `<nav class="homefoot" aria-label="Website and email">${c.website ? `<a href="${esc(c.website)}" target="_blank" rel="noopener">${I("globe")}<span>Visit Website</span></a>` : ""}${c.email ? `<a href="mailto:${esc(c.email)}">${I("mail")}<span>Email Church</span></a>` : ""}${c.map_url || c.geo ? `<a href="#/location">${I("map")}<span>Directions</span></a>` : ""}</nav>`;
  }
  function orgRowHTML() {
    const ic = { "sunday-school": "book", youth: "people", vanitha: "user", trust: "trust", school: "school" };
    const label = { "sunday-school": "Sunday School", youth: "Youth Association", vanitha: "Vanitha Samajam", trust: "Church Trust", school: "St. Ignatius Public School" };
    return `<nav class="orgrow" aria-label="Organisations">${Object.keys(label).filter(id => (S.pub.organisations || []).some(o => o.id === id)).map(id => { const o = S.pub.organisations.find(x => x.id === id); return `<a href="#/org/${id}" class="o-${id}">${id === "school" && o.logo ? `<img class="org-logo" src="${esc(o.logo)}" alt="">` : I(ic[id])}<span>${label[id]}</span></a>`; }).join("")}</nav>`;
  }
  async function todayHTML(t, d, cal) {
    const pt = primaryTitle(d), ev = eventsOn(t), isToday = t === S.today;
    // Sunday (today) shows "Today in the Church"; every other day "Liturgical Calendar" / "സഭാ കലണ്ടർ"
    const head = isToday && PC.dow(t) === 0 ? L("Today in the Church", "ഇന്ന് സഭയിൽ") : L("Liturgical Calendar", "സഭാ കലണ്ടർ");
    let title, desc = "", reads = "";
    if (!covers(cal, t)) {
      const nx = await nextPublished(t);
      title = "Calendar not yet published"; desc = nx ? `The liturgical calendar resumes on ${PC.fmt(nx, { day: "numeric", month: "long", year: "numeric" })}.` : "It will appear here once the parish publishes it.";
    } else {
      title = pt ? pick(pt) : fmtL(t, { weekday: "long" });
      desc = d && d.commemorations ? pick(d.commemorations) : ev.length ? ev.map(e => e.title).join(" · ") : L("No feast or commemoration is printed for this day.", "ഈ ദിവസത്തേക്ക് പെരുന്നാളോ ഓർമ്മയോ രേഖപ്പെടുത്തിയിട്ടില്ല.");
      if (!d) { reads = `<div class="t-reads"><p class="t-none ${ML() ? "ml" : ""}">${L("No entry in the printed calendar.", "അച്ചടിച്ച കലണ്ടറിൽ രേഖപ്പെടുത്തിയിട്ടില്ല.")}</p></div>`; } else {
      const g = d.readings.gospel, gos = g.qurbana[0] || g.evening[0] || g.morning[0] || g.special[0];
      const row = (k, r) => r ? `<div><dt>${k}</dt><dd><a href="${PC.bibleUrl(r, S.pub.config)}" target="_blank" rel="noopener" class="${mlc()}">${esc(refTxt(r))}</a></dd></div>` : "";
      const rows = row(L("OT", "പഴയനിയമം"), d.readings.old_testament[0]) + row(L("Epistle", "ലേഖനം"), d.readings.apostolic[0]) + row(L("Gospel", "ഏവൻഗേലിയോൻ"), gos);
      const rh = (isToday ? L("Today's Readings", "ഇന്നത്തെ വായനകൾ") : L("Readings", "വായനകൾ")) + (g.qurbana[0] ? L(" (Holy Qurbana)", " (വി. കുർബ്ബാന)") : "");
      reads = rows ? `<div class="t-reads ${ML() ? "mlh" : ""}"><h3>${I("book")}${rh}</h3><dl>${rows}</dl></div>` : `<div class="t-reads"><h3>${I("book")}${rh}</h3><p class="t-none">${L("No readings are prescribed for this day.", "ഈ ദിവസത്തേക്ക് വായനകൾ നിശ്ചയിച്ചിട്ടില്ല.")}</p></div>`;
    } }
    const tags = d && covers(cal, t) ? [d.fasting ? `<span class="tg fast">${esc(pick(d.fasting).split(" (")[0])}</span>` : "", ...d.public_holidays.map(h => `<span class="tg hol">${esc(pick(h))}</span>`)].join("") : "";
    const t2 = pt ? second(pt) : "";
    return `<section class="card today" aria-labelledby="td-h" data-hdate="${t}"><header class="ch c-blue two">${I("calendar")}<h2 id="td-h" class="${ML() ? "ml" : ""}">${head}</h2>
        <span class="ch-date"><button class="hnav" data-hday="-1" aria-label="${L("Previous day", "മുൻ ദിവസം")}">‹</button><span class="${ML() ? "ml" : ""}">${fmtL(t, isToday ? { weekday: "short", day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" })}</span><button class="hnav" data-hday="1" aria-label="${L("Next day", "അടുത്ത ദിവസം")}">›</button>${isToday ? "" : `<button class="hnav today-chip ${ML() ? "ml" : ""}" data-hday="0">${L("Today", "ഇന്ന്")}</button>`}</span></header>
      <div class="cbody"><div class="t-top"><div class="t-art">${A.sunriseCross(drapeFor(d))}</div><div class="t-txt"><p class="t-title ${mlc()}">${esc(title)}</p>${t2 ? `<p class="t-title2 ml">${esc(t2)}</p>` : ""}${tags ? `<p class="t-tags">${tags}</p>` : ""}<p class="t-desc ${d && d.commemorations ? mlc() : ""}">${esc(desc)}</p></div></div>
      ${reads}<a class="pill ${ML() ? "ml" : ""}" href="#/day/${t}">${L("View Details", "വിശദാംശങ്ങൾ")} ›</a></div></section>`;
  }
  async function nextPublished(t) {
    for (const y of [+t.slice(0, 4), +t.slice(0, 4) + 1]) { const c = await year(y); const f = c && c.days.find(x => x.date > t); if (f) return f.date; }
    return null;
  }
  const annHref = (a) => a ? "#/announcement/" + encodeURIComponent(a.id) : "#/announcements";
  const annBody = (a) => a.body_html ? PC.cleanHTML(a.body_html) : "";
  function renderAnnouncement(id) {
    const a = (S.pub.announcements || []).find(x => String(x.id) === id);
    if (!a) return `<div class="empty-state">This announcement is no longer available. <a href="#/announcements">See all announcements</a></div>`;
    const body = annBody(a), dl = a.pdf_url ? PC.pdfDownloadUrl(a.pdf_url, a.download_url) : "";
    let h = `<article class="annview"><header class="av-head"><p class="a-meta">${a.date ? PC.fmt(a.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}${a.org && a.org !== "church" ? " · " + esc(orgName(a.org)) : ""}</p><h1>${esc(a.title)}</h1>${a.description ? `<p class="av-lead">${esc(a.description)}</p>` : ""}</header>`;
    if (body) h += `<div class="av-body">${body}</div>`;
    if (a.pdf_url) h += `<section class="av-pdf"><div class="av-pdfbar">${A.pdf("a-pdf")}<b>Announcement PDF</b><a class="pill solid" href="${esc(dl)}" target="_blank" rel="noopener" download>${I("download")}Download PDF</a><a class="pill" href="${esc(a.pdf_url)}" target="_blank" rel="noopener">Open full screen</a></div>
      <iframe class="av-frame" src="${esc(PC.pdfViewUrl(a.pdf_url))}" title="${esc(a.title)} (PDF)" loading="lazy"></iframe>
      <p class="hint">If the PDF does not appear above, use “Download PDF” or “Open full screen”.</p></section>`;
    if (!body && !a.pdf_url) h += `<p class="muted">No further details were published with this announcement.</p>`;
    return h + `</article>`;
  }
  function annHomeHTML() {
    const { active } = annState(), a = active.filter(x => !x.org || x.org === "church" || x.pinned)[0];
    return `<section class="card ann" aria-labelledby="an-h"><header class="ch c-maroon">${I("megaphone")}<h2 id="an-h">Latest Announcement</h2></header>
      <div class="cbody"><div class="an-top">${a && a.body_html ? "" : A.pdf("a-pdf")}<div><p class="a-title">${a ? esc(a.title) : "Sunday Announcement"}</p>
      ${a && a.body_html ? `<a class="a-scroll" href="${annHref(a)}" aria-label="Read the full announcement"><div class="a-scroll-in">${PC.cleanHTML(a.body_html)}</div></a>` : `<p class="a-desc">${a ? esc(a.description || (a.date ? PC.fmt(a.date, { day: "numeric", month: "long", year: "numeric" }) : "")) : "This week's notices will appear here once the parish office publishes them."}</p>`}</div></div>
      ${a && a.body_html ? "" : `<div class="a-art">${A.bible()}</div>`}
      <a class="pill solid" href="${a && (a.body_html || a.pdf_url) ? annHref(a) : "#/announcements"}">${a && (a.body_html || a.pdf_url) ? "Read Announcement" : "All Announcements"} ›</a></div></section>`;
  }
  /* Long announcement text scrolls slowly inside the home card (paused while touched; still for reduced-motion users) */
  /* Sunday School page: live sections pulled (through the parish backend) from the Sunday School student-management system */
  async function loadSSFeed() {
    const box = $("#ssfeed"); if (!box || !PC.api) return;
    let f = null; try { const r = await PC.api({ action: "ssfeed" }); f = r && r.ok !== false ? (r.data !== undefined ? r.data : r) : null; } catch (_) { f = null; }
    if (!f || !$("#ssfeed")) return;
    const up = (l) => (l || []).filter(x => !x.date || x.date >= S.today);
    let h = "";
    if (f.timing) h += `<section class="sec"><h2 class="sec-h">Class timing</h2><p class="blk">${esc(f.timing)}${f.headmaster ? `<br><span class="muted small">Headmaster: ${esc(f.headmaster)}</span>` : ""}</p></section>`;
    if ((f.notices || []).length) h += `<section class="sec"><h2 class="sec-h">Notices</h2>${f.notices.map(n => `<div class="blk"><b>${esc(n.title)}</b>${n.date ? `<p class="a-meta">${PC.fmt(n.date, { day: "numeric", month: "long", year: "numeric" })}</p>` : ""}${n.text ? `<p style="white-space:pre-line">${esc(n.text)}</p>` : ""}</div>`).join("")}</section>`;
    if (up(f.exams).length) h += `<section class="sec"><h2 class="sec-h">Examinations</h2><ul class="simple">${up(f.exams).map(x => `<li><b>${esc(x.title)}${x.classes ? ` <small class="muted">· ${esc(x.classes)}</small>` : ""}</b><span>${x.date ? PC.fmt(x.date, { day: "numeric", month: "short" }) : ""}</span></li>`).join("")}</ul></section>`;
    if (up(f.calendar).length) h += `<section class="sec"><h2 class="sec-h">Academic calendar</h2><ul class="simple">${up(f.calendar).slice(0, 12).map(x => `<li><b>${esc(x.title)}</b><span>${x.date ? PC.fmt(x.date, { weekday: "short", day: "numeric", month: "short" }) : ""}</span></li>`).join("")}</ul></section>`;
    if ((f.classes || []).length) h += `<section class="sec"><h2 class="sec-h">Classes and teachers</h2><ul class="simple">${f.classes.map(c => `<li><b>${esc(c.name)}</b><span>${esc(c.teacher || "")}${c.students != null ? ` · ${c.students} students` : ""}</span></li>`).join("")}</ul></section>`;
    if ((f.resources || []).length) h += `<section class="sec"><h2 class="sec-h">Student resources</h2><ul class="simple">${f.resources.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a></li>`).join("")}</ul></section>`;
    if (h && f.updated_at) h += `<p class="srcnote">Updated from the Sunday School system${isNaN(new Date(f.updated_at)) ? "" : " on " + new Date(f.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.</p>`;
    box.innerHTML = h;
  }
  function startAnnScroll() {
    const box = $(".a-scroll"); if (!box) return; const inner = box.firstElementChild;
    box.classList.remove("rolling"); inner.style.removeProperty("--dist");
    const over = inner.scrollHeight - box.clientHeight;
    if (over > 6 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      inner.style.setProperty("--dist", -over + "px"); inner.style.setProperty("--dur", Math.max(8, over / 14) + "s"); box.classList.add("rolling");
    } else if (over > 6) box.classList.add("fade");
  }
  function ruleText(s) {
    if (s.note) return s.note; const r = s.rule || {};
    const d = { SU: "Sunday", MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday" }[r.byday];
    if (r.freq === "weekly") return "Every " + d;
    if (r.nth) return ["", "First", "Second", "Third", "Fourth", "Fifth"][r.nth] + " " + d + " of the month";
    if (r.after_day) return `First ${d} after the ${r.after_day}th`;
    return "";
  }
  function shortRule(s) {
    const r = s.rule || {}, d = { SU: "Sunday", MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday" }[r.byday];
    if (r.after_day) return `First ${d} after the ${r.after_day}th`;
    if (r.nth) return `${["", "1st", "2nd", "3rd", "4th", "5th"][r.nth]} ${d}`;
    return "Every " + d;
  }
  function servicesHomeHTML() {
    const all = (S.pub.services || []).filter(s => s.status !== "archived");
    const list = all.some(s => s.featured) ? all.filter(s => s.featured) : all;
    return `<section class="card svc" aria-labelledby="sv-h"><header class="ch c-teal">${I("church")}<h2 id="sv-h">Regular Church Services</h2><a class="hbtn" href="#/activities" aria-label="All parish activities">All ›</a></header>
      <ul class="svlist">${grouped(list).slice(0, 3).map(g => g.group
        ? `<li class="grp">${I("church")}<b>${esc(g.group)}<small class="parts">${g.items.map(x => `<span>${esc(x.title)} <em>${esc(svcTime(x))}</em></span>`).join("")}</small></b><span></span></li>`
        : (s => `<li>${I("clock")}${s.start ? `<b>${esc(s.short_title || s.title)}</b><span>${PC.fmtTime(s.start)}</span>` : `<b>${esc(s.short_title || s.title)}<small class="rule">${esc(s.time_text || s.note || shortRule(s))}</small></b><span></span>`}</li>`)(g.one)).join("")}</ul></section>`;
  }
  const svcTime = (s) => s.start ? PC.fmtTime(s.start) + (s.end ? " – " + PC.fmtTime(s.end) : "") : s.time_text || "";
  /* Current time in India, as HH:MM */
  const nowOverride = PC.CFG.allowDateOverride && /^\d{2}:\d{2}$/.test(new URLSearchParams(location.search).get("now") || "") ? new URLSearchParams(location.search).get("now") : null;   // testing: ?now=HH:MM
  const nowIST = () => nowOverride || new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  /* Is today's occurrence still "today"? Sunday programmes count as today until 12 noon IST, as the parish asked; other days until the programme ends. */
  function stillToday(svc, date) {
    if (date !== S.today) return false;
    const cut = PC.dow(date) === 0 ? "12:00" : (svc.end || (svc.start ? String(+svc.start.slice(0, 2) + 1).padStart(2, "0") + svc.start.slice(2) : "23:59"));
    return nowIST() < cut;
  }
  /* Group services that share a heading (e.g. Morning Prayer + Holy Qurbana under "Sunday Service") */
  function grouped(list) {
    const out = [], seen = {};
    for (const s of list) { if (!s.group) { out.push({ one: s }); continue; } if (!seen[s.group]) { seen[s.group] = { group: s.group, items: [] }; out.push(seen[s.group]); } seen[s.group].items.push(s); }
    out.forEach(g => g.items && g.items.sort((a, b) => (a.start || a.sort || "99").localeCompare(b.start || b.sort || "99")));
    return out;
  }
  const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], DAYNAME = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function nextOccurrence(svc) {
    const t = S.today, x = svcFor(t, PC.addDays(t, 62)).find(o => o.svc.id === svc.id && !o.cancelled && (o.date > t || stillToday(svc, o.date)));
    return x ? x.date : null;
  }
  const nextLabel = (d) => d === S.today ? "Today" : PC.fmt(d, { weekday: "short", day: "numeric", month: "short" });
  function actRow(s) {
    const o = s.org ? (S.pub.organisations || []).find(x => x.id === s.org) : null, nx = nextOccurrence(s);
    const when = svcTime(s);
    return `<li class="act-row ${s.org ? "o-" + s.org : ""}"><span class="act-ic">${I(s.online ? "video" : s.org ? (s.org === "sunday-school" ? "book" : "people") : "church")}</span>
      <div class="act-txt"><b>${esc(s.title)}</b><small>${esc(s.rule && s.rule.freq === "weekly" ? "Every " + DAYNAME[DAYS.indexOf(s.rule.byday)] : shortRule(s))}${s.online ? " · Online" : s.location ? " · " + esc(s.location) : ""}</small>
      ${nx ? `<small class="act-next ${nx === S.today ? "is-today" : ""}">${nx === S.today ? "Today" : "Next: " + nextLabel(nx)}</small>` : ""}${o ? `<a class="act-org" href="#/org/${o.id}">${esc(o.short || o.name)} ›</a>` : ""}</div>
      <span class="act-time ${s.start ? "" : "txt"}">${when || `<em>Time to be announced</em>`}</span></li>`;
  }
  function actGroup(g) {
    const nx = g.items.map(nextOccurrence).filter(Boolean).sort()[0];
    return `<li class="act-row act-grp"><span class="act-ic">${I("church")}</span><div class="act-txt"><b>${esc(g.group)}</b>
      <ul class="act-parts">${g.items.map(x => `<li><span>${esc(x.title)}</span><em>${esc(svcTime(x) || "Time to be announced")}</em></li>`).join("")}</ul>
      ${nx ? `<small class="act-next ${nx === S.today ? "is-today" : ""}">${nx === S.today ? "Today" : "Next: " + nextLabel(nx)}</small>` : ""}</div><span></span></li>`;
  }
  function renderActivities() {
    const all = (S.pub.services || []).filter(s => s.status !== "archived" && s.status !== "draft");
    const byStart = (a, b) => (a.start || a.sort || "99").localeCompare(b.start || b.sort || "99");
    const weekly = DAYS.map((d, i) => [DAYNAME[i], all.filter(s => s.rule && s.rule.freq === "weekly" && s.rule.byday === d).sort(byStart)]).filter(([, l]) => l.length);
    const monthly = all.filter(s => !s.rule || s.rule.freq !== "weekly");
    let h = `<section class="act-hero"><h1>Parish Activities</h1><p>Regular services, prayers, classes and organisation meetings of St. Ignatius JSO Church.</p></section>`;
    for (const [day, list] of weekly) h += `<section class="sec"><h2 class="sec-h">Every ${day}</h2><ul class="act-list">${grouped(list).map(g => g.group ? actGroup(g) : actRow(g.one)).join("")}</ul></section>`;
    if (monthly.length) h += `<section class="sec"><h2 class="sec-h">Every month</h2><ul class="act-list">${monthly.map(actRow).join("")}</ul></section>`;
    h += `<p class="hint">Changes for a particular week (a cancelled or moved programme) are shown on the <a href="#/calendar/church">Church Programme calendar</a>. The parish office updates this list in the admin portal.</p>`;
    return h;
  }
  function datesHomeHTML(t) {
    const ev = (S.pub.events || []).filter(e => e.status !== "archived" && e.start && (e.end || e.start) >= t).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4);
    const badge = (e) => { const a = e.start, b = e.end || e.start, ma = PC.fmt(a, { month: "short" }).toUpperCase(), mb = PC.fmt(b, { month: "short" }).toUpperCase();
      return `<span class="db"><b>${+a.slice(8)}${b !== a ? "–" + +b.slice(8) : ""}</b><small>${ma === mb ? ma : ma + "–" + mb}</small></span>`; };
    return `<section class="card dates" aria-labelledby="dt-h"><header class="ch c-navy">${I("calendar")}<h2 id="dt-h">Important Dates</h2><a class="hbtn" href="#/calendar/church" aria-label="View all important dates">All ›</a></header>
      <ul class="dlist">${ev.length ? ev.map(e => `<li><a href="#/day/${e.start < t ? t : e.start}">${badge(e)}<span>${esc(e.title)}</span></a></li>`).join("") : `<li class="none">No dates announced yet.</li>`}</ul></section>`;
  }

  /* ================= CONTACTS (Connect with Vicar / Office Bearers) ================= */
  const iconActs = (c) => `<div class="iacts"><a href="${tel(c.phone)}" class="ia call" aria-label="Call ${esc(c.name)}">${I("phone")}</a><a href="${wa(c.whatsapp || c.phone)}" class="ia wa" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(c.name)}">${I("whatsapp")}</a><button class="ia save" data-vcard="${esc(c.id)}" aria-label="Save ${esc(c.name)} to phone contacts">${I("card")}</button></div>`;
  const personCard = (c) => `<article class="pcard"><div class="avatar">${c.photo ? `<img src="${esc(c.photo)}" alt="">` : esc(initial(c.name))}</div><div class="pc-txt"><b>${esc(c.name)}</b><span>${esc(c.designation)}</span><a class="num" href="${tel(c.phone)}">${esc(c.phone)}</a></div>${iconActs(c)}</article>`;
  const peopleHTML = (list) => list.length ? `<div class="pgrid">${list.map(personCard).join("")}</div>` : `<div class="empty-state">Contact details will be added soon.</div>`;
  function renderContacts() {
    const church = contactsOf("church"), v = church.find(c => /vicar/i.test(c.designation)) || church[0], c = S.pub.church;
    return `<section class="vicar">${v ? `<div class="avatar xl">${v.photo ? `<img src="${esc(v.photo)}" alt="">` : esc(initial(v.name))}</div><div><p class="v-role">${esc(v.designation)}, ${esc(c.name)}</p><h1>${esc(v.name)}</h1><a class="num" href="${tel(v.phone)}">${esc(v.phone)}</a>${iconActs(v)}</div>` : ""}</section>
      <section class="sec"><h2 class="sec-h">Church Office Bearers</h2>${peopleHTML(church.filter(x => x !== v))}</section>
      <section class="sec"><h2 class="sec-h">Organisations</h2>${peopleHTML(["sunday-school", "youth", "vanitha"].flatMap(contactsOf))}</section>
      <section class="sec"><h2 class="sec-h">Church Trust</h2>${peopleHTML(contactsOf("trust"))}</section>
      <section class="sec"><h2 class="sec-h">Church Office</h2><div class="office">
        <a href="${tel(c.phone)}" aria-label="Call the church">${I("phone")}</a><a href="${wa(c.whatsapp)}" target="_blank" rel="noopener" aria-label="WhatsApp the church" class="wa">${I("whatsapp")}</a>
        <a href="${esc(c.whatsapp_group)}" target="_blank" rel="noopener" aria-label="Join the church WhatsApp group">${I("people")}</a><a href="mailto:${esc(c.email)}" aria-label="Email the church">${I("mail")}</a>
        <a href="${esc(c.website)}" target="_blank" rel="noopener" aria-label="Official website">${I("globe")}</a>${c.map_url ? `<a href="${esc(c.map_url)}" target="_blank" rel="noopener" aria-label="Directions">${I("map")}</a>` : ""}</div>
        <p class="office-txt">${esc(c.phone)} · ${esc(c.email)}</p></section>`;
  }

  /* ================= CALENDAR ================= */
  async function renderCalendar(kindParam) {
    const V = S.cv, t = S.today;
    if (kindParam) { V.kind = kindParam; if (V.kind === "church" && V.mode === "year") V.mode = "overview"; if (V.kind === "lit" && V.mode === "overview") V.mode = "week"; }
    if (!V.y) { V.y = +t.slice(0, 4); V.m = +t.slice(5, 7); }
    if (!V.week) V.week = mondayOf(t);
    const lit = V.kind === "lit";
    const modes = lit ? [["week", L("Weekly", "ആഴ്ച")], ["month", L("Monthly", "മാസം")], ["year", L("Yearly", "വർഷം")]] : [["week", "Weekly"], ["month", "Monthly"], ["overview", "Overview"]];
    let h = `<div class="kind" role="tablist" aria-label="Calendar">
        <a role="tab" href="#/calendar/lit" aria-selected="${lit}" class="${lit ? "on" : ""}">${I("book")}<span><b class="${ML() ? "ml" : ""}">${L("Liturgical Calendar", "സഭാ കലണ്ടർ")}</b><small class="${ML() ? "ml" : ""}">${L("Feasts · saints · fasts · readings", "പെരുന്നാൾ · ഓർമ്മ · നോമ്പ് · വായന")}</small></span></a>
        <a role="tab" href="#/calendar/church" aria-selected="${!lit}" class="${!lit ? "on" : ""}">${I("church")}<span><b class="${ML() ? "ml" : ""}">${L("Church Programme", "പള്ളി പരിപാടികൾ")}</b><small class="${ML() ? "ml" : ""}">${L("Services · meetings · parish events", "ശുശ്രൂഷകൾ · യോഗങ്ങൾ · പരിപാടികൾ")}</small></span></a></div>
      ${lit ? langSeg() : ""}
      <div class="ctools"><div class="seg" role="group" aria-label="View">${modes.map(([k, l]) => `<button data-cmode="${k}" aria-pressed="${V.mode === k && !V.q}" class="${lit && ML() ? "ml" : ""}">${l}</button>`).join("")}</div>
      ${lit ? `<button class="roundbtn sm" data-search aria-label="Search the liturgical calendar">${I("search")}</button>` : ""}</div>
      ${lit && (V.searching || V.q) ? `<label class="search">${I("search")}<span class="sr">Search</span><input id="calq" type="search" placeholder="Feast, saint, Bible reference or date" value="${esc(V.q)}" autocomplete="off"></label>` : ""}
      <div id="calbody">${await calBody()}</div>`;
    return h;
  }
  async function calBody() {
    const V = S.cv, lit = V.kind === "lit";
    if (lit && V.q) return searchHTML(V.q);
    if (V.mode === "week") return pagerHTML();
    if (V.mode === "year") return yearHTML(await year(V.y), V.y);
    if (V.mode === "overview") return overviewHTML();
    const c = await year(V.y);
    if (!lit) return monthHead(c) + churchMonthHTML();
    const covered = c && c.days.some(d => d.month === V.m);
    if (!covered) return monthHead(c) + `<div class="empty-state"><b>The liturgical calendar for ${PC.MONTHS[V.m - 1]} ${V.y} has not been published.</b><br>${c && c.coverage && !c.coverage.complete_year ? `The ${V.y} sheet covers ${sm(c.coverage.from)} – ${sm(c.coverage.to)}.` : ""}</div>`;
    const mi = c.months.find(x => x.month === V.m) || {};
    return monthHead(c) + monthGrid(c) + `<div class="legend"><span><i class="lg-sun"></i>Sunday / holiday</span><span><i class="lg-feast"></i>Feast</span><span><i class="lg-fast"></i>Fasting</span><span><i class="lg-th"></i>Thaniya day</span><span>Small number: Malayalam date</span></div>`
      + (mi.notes || []).map(n => `<p class="sheetnote">${esc(n)}</p>`).join("") + (mi.verification_notes || []).map(n => `<p class="flagnote">${esc(n)}</p>`).join("");
  }
  function monthHead(c) {
    const V = S.cv, mi = c && c.months ? c.months.find(x => x.month === V.m) : null;
    return `<div class="mhead"><button class="roundbtn sm" data-mnav="-1" aria-label="Previous month">${I("chevL")}</button><div><b>${PC.MONTHS[V.m - 1]} ${V.y}</b>${mi && S.cv.kind === "lit" ? `<small>${esc(mi.malayalam_era.en)} · ${esc(mi.syriac.en)}</small>` : ""}</div><button class="roundbtn sm" data-mnav="1" aria-label="Next month">${I("chevR")}</button><button class="btn sm" data-mnav="0">Today</button></div>`;
  }
  function monthGrid(c) {
    const V = S.cv, map = dayMap(c), first = `${V.y}-${String(V.m).padStart(2, "0")}-01`, n = PC.daysInMonth(V.y, V.m);
    let g = `<div class="grid">` + ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x, i) => `<div class="dow ${i ? "" : "sun"}">${x}</div>`).join("") + `<div class="cell out"></div>`.repeat(PC.dow(first));
    for (let dd = 1; dd <= n; dd++) {
      const s = first.slice(0, 8) + String(dd).padStart(2, "0"), d = map[s], pt = primaryTitle(d), k = ["cell"];
      if (PC.dow(s) === 0 || (d && d.public_holidays.length)) k.push("sun"); if (d && d.fasting) k.push("fast"); if (d && d.importance === "major") k.push("major"); if (s === S.today) k.push("today");
      const mk = (d && (d.importance === "major" || d.importance === "high") ? '<i class="lg-feast"></i>' : "") + (d && d.thaniya_day ? '<i class="lg-th"></i>' : "");
      g += `<button class="${k.join(" ")}" data-day="${s}" aria-label="${esc(PC.fmt(s, { weekday: "long", day: "numeric", month: "long" }) + (pt ? ": " + pt.en : ""))}"><span class="n">${dd}</span>${d ? `<span class="mln">${d.malayalam_date.day}</span>` : ""}<span class="tt ${mlc()}">${esc(pt ? pick(pt) : d && d.commemorations ? pick(d.commemorations).split(/[;,]/)[0] : "")}</span><span class="mk">${mk}</span></button>`;
    }
    return g + `</div>`;
  }
  function yearHTML(c, y) {
    const map = dayMap(c);
    return `<div class="mhead"><button class="roundbtn sm" data-ynav="-1" aria-label="Previous year">${I("chevL")}</button><div><b>${y}</b>${c && c.coverage && !c.coverage.complete_year ? `<small>Published: ${sm(c.coverage.from)} – ${sm(c.coverage.to)}</small>` : ""}</div><button class="roundbtn sm" data-ynav="1" aria-label="Next year">${I("chevR")}</button></div><div class="year">` +
      PC.MONTHS.map((mn, i) => {
        const m = i + 1, first = `${y}-${String(m).padStart(2, "0")}-01`; let g = "SMTWTFS".split("").map((x, j) => `<span class="${j ? "" : "s"}">${x}</span>`).join("") + "<span></span>".repeat(PC.dow(first));
        for (let dd = 1; dd <= PC.daysInMonth(y, m); dd++) { const s = first.slice(0, 8) + String(dd).padStart(2, "0"), d = map[s], k = []; if (PC.dow(s) === 0) k.push("s"); if (d && d.fasting) k.push("f"); if (d && d.importance === "major") k.push("x"); if (s === S.today) k.push("t"); g += `<span class="${k.join(" ")}">${dd}</span>`; }
        return `<button class="mini" data-gomonth="${y}-${m}"><h3>${mn}</h3><div class="g">${g}</div></button>`;
      }).join("") + `</div>`;
  }

  /* -------- Weekly pager: swipe or tap the arrows to move a week at a time -------- */
  async function pagerHTML() {
    const V = S.cv, w = V.week, pages = [];
    for (const off of [-7, 0, 7]) pages.push(`<section class="page" aria-label="Week of ${sm(PC.addDays(w, off))}">${await weekPage(PC.addDays(w, off))}</section>`);
    const sun = PC.addDays(w, 6);
    return `<div class="phead"><button class="roundbtn sm" data-wk="-7" aria-label="Previous week">${I("chevL")}</button>
      <div><b>${sm(w)} – ${PC.fmt(sun, { day: "numeric", month: "short", year: "numeric" })}</b><small>${V.kind === "lit" ? "Liturgical calendar · week" : "Church programme · week"}${w === mondayOf(S.today) ? " · this week" : ""}</small></div>
      <button class="roundbtn sm" data-wk="7" aria-label="Next week">${I("chevR")}</button>${w !== mondayOf(S.today) ? `<button class="btn sm" data-wk="0">This week</button>` : ""}</div>
      <div class="pager" id="pager">${pages.join("")}</div><p class="hint">Swipe left or right to change the week. Tap a day for full details.</p>`;
  }
  async function weekPage(mon) {
    const rows = [], lit = S.cv.kind === "lit", occ = lit ? [] : svcFor(mon, PC.addDays(mon, 6));
    for (let i = 0; i < 7; i++) {
      const s = PC.addDays(mon, i), d = lit ? await day(s) : null;
      const head = `<span class="wb ${PC.dow(s) === 0 ? "sun" : ""}"><small class="${lit && ML() ? "ml" : ""}">${lit ? fmtL(s, { weekday: "short" }) : PC.fmt(s, { weekday: "short" })}</small><b>${+s.slice(8)}</b><small>${PC.fmt(s, { month: "short" })}</small></span>`;
      let body = "";
      if (lit) {
        const pt = primaryTitle(d);
        if (!d) body = `<p class="w-none">${(await year(+s.slice(0, 4))) && covers(await year(+s.slice(0, 4)), s) ? "No entry in the printed calendar." : "The liturgical calendar for this date has not been published."}</p>`;
        else {
          body += pt ? `<p class="w-title ${mlc()}">${esc(pick(pt))}</p>${second(pt) ? `<p class="w-alt ml">${esc(second(pt))}</p>` : ""}` : "";
          const tags = [d.fasting ? `<span class="tg fast">${esc(pick(d.fasting).split(" (")[0])}</span>` : "", ...d.public_holidays.map(h => `<span class="tg hol">${esc(pick(h))}</span>`), d.thaniya_day ? `<span class="tg th">● Thaniya</span>` : ""].join("");
          if (tags) body += `<p class="w-tags">${tags}</p>`;
          if (d.commemorations) body += `<p class="w-comm ${mlc()}">${esc(pick(d.commemorations))}</p>${second(d.commemorations) ? `<p class="w-comm ml">${esc(second(d.commemorations))}</p>` : ""}`;
          const g = d.readings.gospel, refs = [[L("Evening", "സന്ധ്യ"), g.evening], [L("Morning", "പ്രഭാതം"), g.morning], [L("Qurbana", "കുർബ്ബാന"), g.qurbana], [L("Special", "പ്രത്യേകം"), g.special], [L("OT", "പഴയനിയമം"), d.readings.old_testament], [L("Epistle", "ലേഖനം"), d.readings.apostolic]].filter(x => x[1].length);
          if (refs.length) body += `<p class="w-reads">${I("book")}${refs.map(([k, LL]) => `<span><em class="${ML() ? "ml" : ""}">${esc(k)}</em> <span class="${mlc()}">${esc(LL.map(r => refTxt(r)).join(", "))}</span></span>`).join("")}</p>`;
          if (!body) body = `<p class="w-none">No feast, commemoration or reading is printed for this day.</p>`;
        }
      } else {
        const items = [...eventsOn(s).map(e => `<li class="ev"><b>${e.kind === "parish" ? "Parish" : "Feast"}</b><span>${esc(e.title)}</span></li>`),
          ...occ.filter(o => o.date === s).map(o => `<li class="${o.cancelled ? "cx" : ""}"><b>${o.start ? PC.fmtTime(o.start) : o.svc.time_text ? `<i class="tt">${esc(o.svc.time_text)}</i>` : "—"}</b><span>${esc(o.svc.title)}${o.svc.online ? ' <em class="tg on">Online</em>' : ""}${o.cancelled ? " (cancelled)" : ""}${o.rescheduled ? " (moved)" : ""}${o.note ? `<small>${esc(o.note)}</small>` : ""}</span></li>`)];
        body = items.length ? `<ul class="w-prog">${items.join("")}</ul>` : `<p class="w-none">No programmes scheduled.</p>`;
      }
      rows.push(`<button class="wrow ${s === S.today ? "today" : ""}" data-day="${s}">${head}<span class="wbody">${body}</span></button>`);
    }
    return rows.join("");
  }
  function settlePager() {
    const p = $("#pager"); if (!p) return;
    p.scrollLeft = p.clientWidth; // centre page = selected week
    let timer;
    const done = async () => {
      const idx = Math.round(p.scrollLeft / p.clientWidth);
      if (idx === 1) return;
      S.cv.week = PC.addDays(S.cv.week, idx === 0 ? -7 : 7);
      await refreshCalBody();
    };
    p.addEventListener("scroll", () => { clearTimeout(timer); timer = setTimeout(done, 140); }, { passive: true });
  }
  async function refreshCalBody() { const b = $("#calbody"); if (!b) return; b.innerHTML = await calBody(); settlePager(); }

  /* -------- Church programme: month list and year overview (from the parish calendar poster) -------- */
  function churchMonthHTML() {
    const V = S.cv, first = `${V.y}-${String(V.m).padStart(2, "0")}-01`, last = first.slice(0, 8) + String(PC.daysInMonth(V.y, V.m)).padStart(2, "0");
    const occ = svcFor(first, last); let out = "";
    for (let s = first; s <= last; s = PC.addDays(s, 1)) {
      const items = [...eventsOn(s).map(e => `<li class="ev"><b>${e.kind === "parish" ? "Parish" : "Feast"}</b><span>${esc(e.title)}</span></li>`), ...occ.filter(o => o.date === s).map(o => `<li class="${o.cancelled ? "cx" : ""}"><b>${o.start ? PC.fmtTime(o.start) : o.svc.time_text ? `<i class="tt">${esc(o.svc.time_text)}</i>` : "—"}</b><span>${esc(o.svc.title)}${o.svc.online ? ' <em class="tg on">Online</em>' : ""}${o.cancelled ? " (cancelled)" : ""}</span></li>`)];
      if (items.length) out += `<button class="wrow ${s === S.today ? "today" : ""}" data-day="${s}"><span class="wb ${PC.dow(s) === 0 ? "sun" : ""}"><small>${PC.fmt(s, { weekday: "short" })}</small><b>${+s.slice(8)}</b><small>${PC.fmt(s, { month: "short" })}</small></span><span class="wbody"><ul class="w-prog">${items.join("")}</ul></span></button>`;
    }
    const tbc = (S.pub.events || []).filter(e => !e.start && e.month === first.slice(0, 7));
    return `<div class="mlist">${out || '<div class="empty-state">No programmes scheduled this month.</div>'}</div>` + tbc.map(e => `<p class="sheetnote"><b>${esc(e.title)}</b> – ${esc(e.note || "date to be confirmed")}</p>`).join("");
  }
  function overviewHTML() {
    const t = S.today, svcs = (S.pub.services || []).filter(s => s.status !== "archived"), ev = (S.pub.events || []).filter(e => e.status !== "archived");
    const when = (e) => e.start ? (e.end && e.end !== e.start ? `${sm(e.start)} – ${sm(e.end)}` : PC.fmt(e.start, { day: "numeric", month: "long" })) : (e.note || "Date to be confirmed");
    const evList = (L) => L.sort((a, b) => (a.start || a.month || "").localeCompare(b.start || b.month || "")).map(e => `<li class="${e.start && (e.end || e.start) < t ? "past" : ""}"><b>${esc(e.title)}</b><span>${esc(when(e))}</span></li>`).join("");
    return `<div class="ov">
      <section class="ovc"><h3 class="ovh c-maroon">Regular Services</h3><ul>${svcs.filter(s => !s.org).map(s => `<li><b>${esc(s.title)}</b><span>${esc(ruleText(s))}${s.time_text && !s.start ? ", " + esc(s.time_text.toLowerCase()) : ""}${s.start ? ", " + PC.fmtTime(s.start) + (s.end ? " – " + PC.fmtTime(s.end) : "") : ""}</span></li>`).join("")}</ul></section>
      <section class="ovc"><h3 class="ovh c-navy">Parish Feasts &amp; Key Events</h3><ul>${evList(ev.filter(e => e.kind === "parish"))}</ul></section>
      <section class="ovc"><h3 class="ovh c-teal">Liturgical Highlights</h3><ul>${evList(ev.filter(e => e.kind !== "parish"))}</ul></section>
      <section class="ovc"><h3 class="ovh c-gold">Organisations</h3><ul>${svcs.filter(s => s.org).map(s => `<li><b>${esc(s.title.replace(/ meeting$/, ""))}</b><span>${esc(ruleText(s))}${s.time_text && !s.start ? ", " + esc(s.time_text.toLowerCase()) : ""}${s.start ? ", " + PC.fmtTime(s.start) + (s.end ? " – " + PC.fmtTime(s.end) : "") : ""}</span></li>`).join("")}</ul></section>
      <p class="hint">The church programme is kept up to date by the parish office. Past events are shown faded.</p></div>`;
  }
  async function searchHTML(q) {
    const needle = q.trim().toLowerCase(), res = [];
    const idx = S.pub.calendar_years ? { years: S.pub.calendar_years } : await PC.getJSON("data/calendar-index.json").catch(() => ({ years: Object.keys(S.cal).map(Number) }));
    for (const y of idx.years) {
      const c = await year(y); if (!c) continue;
      for (const d of c.days) {
        const g = d.readings.gospel, refs = [].concat(g.evening, g.morning, g.qurbana, g.special, d.readings.old_testament, d.readings.apostolic).map(r => r.ref + " " + r.ref_ml).join(" ");
        const hay = [d.date, PC.fmt(d.date, { day: "numeric", month: "long", year: "numeric" }), d.titles.map(t => t.en + " " + t.ml).join(" "), d.commemorations ? d.commemorations.en + " " + d.commemorations.ml : "", d.fasting ? d.fasting.en + d.fasting.ml : "", refs].join(" ").toLowerCase();
        if (hay.includes(needle)) res.push(d);
      }
    }
    if (!res.length) return `<div class="empty-state">Nothing matches “${esc(q)}”. Try a saint, a feast such as “Denaha”, a reference such as “John 3” or a date such as “25 March”.</div>`;
    return `<p class="hint">${res.length} ${res.length === 1 ? "day" : "days"} match “${esc(q)}”</p><div class="mlist">` + res.slice(0, 120).map(d => { const pt = primaryTitle(d);
      return `<button class="wrow" data-day="${d.date}"><span class="wb"><small>${PC.fmt(d.date, { weekday: "short" })}</small><b>${d.day}</b><small>${PC.MONTHS[d.month - 1].slice(0, 3)} ${String(d.year).slice(2)}</small></span><span class="wbody">${pt ? `<p class="w-title ${mlc()}">${esc(pick(pt))}</p>` : ""}${d.commemorations ? `<p class="w-comm ${mlc()}">${esc(pick(d.commemorations))}</p>` : ""}</span></button>`; }).join("") + `</div>`;
  }

  /* ================= Day detail sheet ================= */
  function readRow(r, k, icon) {
    return `<div class="read"><span class="ic">${I(icon)}</span><div><div class="k">${esc(k)}</div><div class="v"><span class="${mlc()}">${esc(refTxt(r))}</span>${S.lang === "both" && r.ref_ml ? `<span class="s ml">${esc(r.ref_ml)}</span>` : ""}</div></div><a class="go ${ML() ? "ml" : ""}" href="${PC.bibleUrl(r, S.pub.config)}" target="_blank" rel="noopener">${L("Read", "വായിക്കുക")}</a></div>`;
  }
  function readingsHTML(d) {
    const g = d.readings.gospel; let h = "";
    const K = [["evening", "Evening Prayer", "സന്ധ്യ", "moon"], ["morning", "Morning Prayer", "പ്രഭാതം", "sun"], ["qurbana", "Holy Qurbana", "വി. കുർബ്ബാന", "chalice"], ["special", "Special service", "പ്രത്യേക ശുശ്രൂഷ", "star"]];
    const gos = K.filter(([k]) => g[k].length);
    const bl = (en, ml) => S.lang === "both" ? `${en} · <span class="ml">${ml}</span>` : ML() ? `<span class="ml">${ml}</span>` : en;
    if (gos.length) h += `<h4>${bl("Gospel", "ഏവൻഗേലിയോൻ")}</h4>` + gos.map(([k, en, ml, ic]) => g[k].map(r => readRow(r, S.lang === "both" ? en + " · " + ml : L(en, ml), ic)).join("")).join("");
    if (d.readings.old_testament.length) h += `<h4>${bl("Old Testament", "പഴയനിയമം")}</h4>` + d.readings.old_testament.map(r => readRow(r, L("Prophetic reading", "പ്രവാചക വായന"), "scroll")).join("");
    if (d.readings.apostolic.length) h += `<h4>${bl("Apostolic readings", "ശ്ലീഹാ വായനകൾ")}</h4>` + d.readings.apostolic.map(r => readRow(r, L("Epistle", "ലേഖനം"), "book")).join("");
    for (const sv of d.readings.additional_services) h += `<h4 class="${mlc()}">${esc(pick(sv.label))}</h4>` + sv.old_testament.map(r => readRow(r, L("Old Testament", "പഴയനിയമം"), "scroll")).join("") + sv.apostolic.map(r => readRow(r, L("Epistle", "ലേഖനം"), "book")).join("");
    return h || `<p class="muted">${L("No readings are prescribed for this day.", "ഈ ദിവസത്തേക്ക് വായനകൾ നിശ്ചയിച്ചിട്ടില്ല.")}</p>`;
  }
  async function dayDetailHTML(s) {
    const d = await day(s), ev = eventsOn(s), occ = svcFor(s, s), LG = S.legend;
    let h = `<div class="sh-top"><button class="roundbtn sm" data-close aria-label="Back">${I("back")}</button><div><b class="${ML() ? "ml" : ""}">${fmtL(s, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b>${d ? (S.lang !== "ml" ? `<small>${esc(d.malayalam_date.display_en)} · ${esc(d.syriac_month.en)}</small>` : "") + (S.lang !== "en" ? `<small class="ml">${esc(d.weekday.ml)}, ${esc(d.malayalam_date.display_ml)}</small>` : "") : ""}</div>
      <button class="roundbtn sm" data-daystep="-1" aria-label="Previous day">${I("chevL")}</button><button class="roundbtn sm" data-daystep="1" aria-label="Next day">${I("chevR")}</button></div>${langSeg()}`;
    h += `<h3 class="split ${ML() ? "ml" : ""}">${I("book")}${L("Liturgical Calendar", "സഭാ കലണ്ടർ")}</h3>`;
    if (!d) h += `<div class="blk"><p class="muted">The liturgical calendar for this date has not been published.</p></div>`;
    else {
      if (d.titles.length) h += `<div class="blk">${d.titles.map(t => `<p class="d-title ${mlc()}">${esc(pick(t))}</p>${second(t) ? `<p class="d-alt ml">${esc(second(t))}</p>` : ""}`).join("")}</div>`;
      const tags = [d.fasting ? `<span class="tg fast">${esc(pick(d.fasting))}</span>` : "", ...d.public_holidays.map(x => `<span class="tg hol">${esc(pick(x))}</span>`), d.thaniya_day ? `<span class="tg th">● Thaniya day</span>` : ""].join("");
      if (tags) h += `<div class="blk"><p class="w-tags">${tags}</p>${d.thaniya_day && LG ? `<p class="small muted">${esc(pick(LG.thaniya))}</p>` : ""}</div>`;
      if (d.commemorations) h += `<div class="blk"><h4 class="${ML() ? "ml" : ""}">${L("Feasts and commemorations", "പെരുന്നാളുകളും ഓർമ്മകളും")}</h4><p class="${mlc()}">${esc(pick(d.commemorations))}</p>${second(d.commemorations) ? `<p class="ml small muted">${esc(second(d.commemorations))}</p>` : ""}</div>`;
      h += `<div class="blk reads">${readingsHTML(d)}</div>`;
      if (d.verification.notes.length) h += `<p class="flagnote"><b>Awaiting parish verification.</b> ${d.verification.notes.map(esc).join(" ")}</p>`;
    }
    h += `<h3 class="split ${ML() ? "ml" : ""}">${I("church")}${L("Church Programme", "പള്ളി പരിപാടികൾ")}</h3><div class="blk">${ev.length || occ.length ? `<ul class="w-prog">${ev.map(e => `<li class="ev"><b>${e.kind === "parish" ? "Parish" : "Feast"}</b><span>${esc(e.title)}</span></li>`).join("")}${occ.map(o => `<li class="${o.cancelled ? "cx" : ""}"><b>${o.start ? PC.fmtTime(o.start) : o.svc.time_text ? `<i class="tt">${esc(o.svc.time_text)}</i>` : "—"}</b><span>${esc(o.svc.title)}${o.svc.online ? ' <em class="tg on">Online</em>' : ""}${o.cancelled ? " (cancelled)" : ""}${o.note ? `<small>${esc(o.note)}</small>` : ""}</span></li>`).join("")}</ul>` : `<p class="muted">No programmes scheduled.</p>`}</div>`;
    if (d) h += `<p class="srcnote">Source: ${esc(d.source.document)}, page ${d.source.page}.</p>`;
    return h;
  }
  async function openDay(s, replace) {
    let scrim = $(".scrim"), sheet = $(".sheet");
    if (!sheet) {
      scrim = document.createElement("div"); scrim.className = "scrim"; scrim.dataset.close = "";
      sheet = document.createElement("div"); sheet.className = "sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Day details");
      document.body.append(scrim, sheet);
    }
    sheet.dataset.date = s; sheet.innerHTML = `<div class="grab"></div><div class="sheet-in">${await dayDetailHTML(s)}</div>`; sheet.scrollTop = 0;
    requestAnimationFrame(() => { scrim.classList.add("on"); sheet.classList.add("on"); });
    if (!replace) setTimeout(() => { const b = sheet.querySelector("[data-close]"); b && b.focus(); }, 60);
  }
  function closeDay() {
    const sheet = $(".sheet"), scrim = $(".scrim"); if (!sheet) return;
    sheet.classList.remove("on"); scrim.classList.remove("on"); setTimeout(() => { sheet.remove(); scrim.remove(); }, 260);
    if (location.hash.startsWith("#/day/")) history.replaceState(null, "", S.back || "#/");
  }

  /* ================= Organisations, announcements, payments, more ================= */
  const orgName = (id) => { const o = (S.pub.organisations || []).find(x => x.id === id); return o ? o.short || o.name : id; };
  function renderOrgs() {
    const ic = { "sunday-school": "book", youth: "people", vanitha: "user", trust: "trust", school: "school" };
    return `<div class="orglist">${(S.pub.organisations || []).map(o => `<a class="orgcard o-${o.id}" href="#/org/${o.id}"><i>${I(ic[o.id] || "people")}</i><span><b>${esc(o.name)}</b><small>${esc(o.meeting || "")}</small></span>${I("chevR", "chev")}</a>`).join("")}</div>`;
  }
  function renderSchool(o) {
    const id = o.id, ann = annState().active.filter(a => a.org === id), people = contactsOf(id);
    const secs = (o.sections || []).filter(s => s.body && s.published !== false), photos = (o.photos || []).filter(p => p.published !== false), docs = (o.documents || []).filter(d => d.published !== false);
    const chipC = ["c1", "c2", "c3", "c4", "c5", "c6"], hiIc = ["book", "bulb", "board", "shield", "star", "people"];
    const map = o.map_url || (o.address ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(o.address) : "");
    let h = `<section class="sch-hero"><div class="sch-sky" aria-hidden="true"></div>${A.schoolSun("sch-sun")}
      <div class="sch-brand">${o.logo ? `<img class="sch-logo" src="${esc(o.logo)}" alt="${esc(o.name)} logo">` : A.schoolCrest("sch-crest")}<div><h1>${esc(o.name)}</h1>${o.tagline ? `<p class="sch-tag">${esc(o.tagline)}</p>` : ""}</div></div>
      ${o.headline ? `<p class="sch-headline">${esc(o.headline)}</p>` : ""}</section>`;
    if (o.admissions_open && (o.classes || []).length) h += `<section class="sch-adm" aria-label="Admissions"><p class="sch-ribbon">${esc(o.admissions_title || "Admission Open")}</p>
      <p class="sch-for">for</p><ul class="sch-classes">${o.classes.map((c, i) => `<li class="${chipC[i % chipC.length]}">${esc(c)}</li>`).join("")}</ul>
      ${o.phone ? `<a class="sch-cta" href="${tel(o.phone)}">${I("phone")}<span>Call for admission<b>${esc(o.phone)}</b></span></a>` : ""}</section>`;
    if ((o.highlights || []).length) h += `<section class="sec"><h2 class="sec-h">Why choose us</h2><ul class="sch-hi">${o.highlights.map((x, i) => `<li class="h${i % 6}"><span>${I(hiIc[i % hiIc.length])}</span><b>${esc(x)}</b></li>`).join("")}</ul></section>`;
    if (o.closing) h += `<p class="sch-closing">${esc(o.closing)}</p>`;
    if (o.phone || o.address || o.email) h += `<section class="sec"><h2 class="sec-h">Contact the school</h2><div class="sch-contact">
      ${o.address ? `<p class="sch-addr">${I("map")}<span>${esc(o.address)}</span></p>` : ""}${o.timings ? `<p class="sch-addr">${I("clock")}<span>${esc(o.timings)}</span></p>` : ""}
      <div class="office">${o.phone ? `<a href="${tel(o.phone)}" aria-label="Call the school">${I("phone")}</a>` : ""}${o.whatsapp ? `<a class="wa" href="${wa(o.whatsapp)}" target="_blank" rel="noopener" aria-label="WhatsApp the school">${I("whatsapp")}</a>` : ""}${o.email ? `<a href="mailto:${esc(o.email)}" aria-label="Email the school">${I("mail")}</a>` : ""}${map ? `<a href="${esc(map)}" target="_blank" rel="noopener" aria-label="Directions to the school">${I("map")}</a>` : ""}</div></div></section>`;
    if (people.length) h += `<section class="sec"><h2 class="sec-h">Contacts</h2>${peopleHTML(people)}</section>`;
    if (ann.length) h += `<section class="sec"><h2 class="sec-h">Announcements</h2>${ann.map(annCard).join("")}</section>`;
    for (const s of secs) h += `<section class="sec"><h2 class="sec-h">${esc(s.title)}</h2><div class="blk" style="white-space:pre-line">${esc(s.body)}</div></section>`;
    if (docs.length) h += `<section class="sec"><h2 class="sec-h">Documents</h2><ul class="simple">${docs.map(d => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)}</a><span>${esc(d.date || "")}</span></li>`).join("")}</ul></section>`;
    if (photos.length) h += `<section class="sec"><h2 class="sec-h">Photographs</h2><div class="photos">${photos.map(p => `<img src="${esc(p.url)}" alt="${esc(p.caption || "")}">`).join("")}</div></section>`;
    return h + `<div class="sch-foot">${A.pencils("sch-pencils")}</div>`;
  }
  function renderOrg(id) {
    const o = (S.pub.organisations || []).find(x => x.id === id);
    if (!o) return `<div class="empty-state">This page could not be found.</div>`;
    if (id === "school" && (o.tagline || o.classes || o.highlights)) return renderSchool(o);
    if (id === "sunday-school") S.wantSSFeed = true;
    const t = S.today, occ = svcFor(t, PC.addDays(t, 120)).filter(x => x.svc.org === id && !x.cancelled).slice(0, 4);
    const ann = annState().active.filter(a => a.org === id), people = contactsOf(id);
    const secs = (o.sections || []).filter(s => s.body && s.published !== false), links = (o.links || []).filter(l => l.published !== false);
    const docs = (o.documents || []).filter(d => d.published !== false), photos = (o.photos || []).filter(p => p.published !== false);
    let h = `<section class="orghero o-${id}"><h1>${esc(o.name)}</h1>${o.intro ? `<p>${esc(o.intro)}</p>` : ""}${o.meeting ? `<p class="meet">${I("calendar")}${esc(o.meeting)}</p>` : ""}</section>`;
    if (people.length) h += `<section class="sec"><h2 class="sec-h">Contacts</h2>${peopleHTML(people)}</section>`;
    if (occ.length) h += `<section class="sec"><h2 class="sec-h">Coming up</h2><ul class="simple">${occ.map(x => `<li><b>${PC.fmt(x.date, { weekday: "short", day: "numeric", month: "short" })}</b><span>${esc(x.svc.title)}${x.start ? ", " + PC.fmtTime(x.start) : x.svc.time_text ? ", " + esc(x.svc.time_text.toLowerCase()) : ""}</span></li>`).join("")}</ul></section>`;
    if (ann.length) h += `<section class="sec"><h2 class="sec-h">Announcements</h2>${ann.map(annCard).join("")}</section>`;
    for (const s of secs) h += `<section class="sec"><h2 class="sec-h">${esc(s.title)}</h2><div class="blk" style="white-space:pre-line">${esc(s.body)}</div></section>`;
    if (links.length) h += `<section class="sec"><h2 class="sec-h">Links</h2><div class="links">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener" class="lk-${l.kind}">${I(["instagram", "youtube", "whatsapp", "map"].includes(l.kind) ? l.kind : "web")}<span>${esc(l.label)}</span></a>`).join("")}</div></section>`;
    if (docs.length) h += `<section class="sec"><h2 class="sec-h">Documents</h2><ul class="simple">${docs.map(d => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)}</a><span>${esc(d.date || "")}</span></li>`).join("")}</ul></section>`;
    if (photos.length) h += `<section class="sec"><h2 class="sec-h">Photographs</h2><div class="photos">${photos.map(p => `<img src="${esc(p.url)}" alt="${esc(p.caption || "")}">`).join("")}</div></section>`;
    if (id === "sunday-school") h += `<div id="ssfeed" aria-live="polite"></div>`;
    if (!people.length && !occ.length && !secs.length && !links.length && !ann.length && id !== "sunday-school") h += `<div class="empty-state">Information about ${esc(o.short || o.name)} will be published here soon.</div>`;
    return h;
  }
  function annCard(a) {
    return `<article class="annc">${A.pdf("a-pdf")}<div><p class="a-title">${a.pinned ? "📌 " : ""}${esc(a.title)}</p><p class="a-meta">${a.date ? PC.fmt(a.date, { day: "numeric", month: "long", year: "numeric" }) : ""}${a.org && a.org !== "church" ? " · " + esc(orgName(a.org)) : ""}</p>${a.description ? `<p class="a-desc">${esc(a.description)}</p>` : ""}
      ${a.body_html || a.pdf_url ? `<p class="a-acts"><a class="pill solid" href="${annHref(a)}">Read ›</a>${a.pdf_url ? `<a class="pill" href="${esc(PC.pdfDownloadUrl(a.pdf_url, a.download_url))}" target="_blank" rel="noopener" download>Download PDF</a>` : ""}</p>` : ""}</div></article>`;
  }
  function renderAnnouncements() {
    const { active, prev } = annState();
    return `<section class="sec">${active.length ? active.map(annCard).join("") : `<div class="empty-state">There are no current announcements. The Sunday announcement appears here once the parish office publishes it.</div>`}</section>
      ${prev.length ? `<section class="sec"><h2 class="sec-h">Previous announcements</h2>${prev.map(annCard).join("")}</section>` : ""}`;
  }
  function renderPay() {
    const p = S.pub.payment, sel = S.purpose || "", b = p.bank_account_number ? { account_name: p.bank_account_name, account_number: p.bank_account_number, account_type: p.bank_account_type, ifsc: p.bank_ifsc, bank_name: p.bank_name } : null;
    const uri = p.upi_id_verified && p.upi_uri ? p.upi_uri + (sel ? "&tn=" + encodeURIComponent(sel) : "") : "";
    const row = (k, v, mono) => `<div class="bk-row"><span>${k}</span><b class="${mono ? "mono" : ""}">${esc(v)}</b><button class="cp" data-copy="${esc(v)}" aria-label="Copy ${k}">${I("copy")}</button></div>`;
    const all = b ? `Account name: ${b.account_name}\nA/C: ${b.account_number}\nType: ${b.account_type}\nIFSC: ${b.ifsc}\nBank: ${b.bank_name}` : "";
    return `<section class="pay-hero"><h1>Church Payments</h1><p>Give to St. Ignatius JSO Church by UPI or bank transfer.</p></section>
      <div class="pay">
      <section class="paycard upi-card"><header class="ch c-blue">${I("rupee")}<h2>Pay by UPI</h2></header><div class="cbody">
        ${uri ? `<a class="upi-num" href="${esc(uri)}" aria-label="Pay ${esc(p.payee_name)} with a UPI app"><small>UPI number · tap to pay</small><b>${esc(p.upi_mobile)}</b></a>` : `<p class="upi">${esc(p.upi_mobile)}</p>`}
        <p class="small muted">Payee: ${esc(p.payee_name)}${p.upi_id ? ` · UPI ID ${esc(p.upi_id)}` : ""}</p>
        <div class="qr-acts">${uri ? `<a class="btn primary" href="${esc(uri)}">${I("rupee")}Pay with a UPI app</a>` : ""}<button class="btn" data-copy="${esc(p.upi_mobile.replace(/\s/g, ""))}">${I("copy")}Copy number</button></div>
        <div class="qr"><img src="${esc(p.qr_display || p.qr_original)}" alt="UPI payment QR code for ${esc(p.payee_name)}" data-zoom>
        <div class="qr-acts"><button class="btn sm" data-zoom>${I("eye")}Enlarge</button><a class="btn sm" href="${esc(p.qr_original)}" download="St-Ignatius-Church-UPI-QR.png">${I("download")}Download QR</a></div></div>
      </div></section>
      ${b ? `<section class="paycard bank-card"><header class="ch c-maroon">${I("trust")}<h2>Bank transfer</h2></header><div class="cbody">
        ${row("Account name", b.account_name)}${row("Account number", b.account_number, true)}${row("Account type", b.account_type)}${row("IFSC", b.ifsc, true)}${row("Bank", b.bank_name)}
        <button class="btn block" data-copy="${esc(all)}">${I("copy")}Copy all bank details</button></div></section>` : ""}
      <section class="paycard"><header class="ch c-teal">${I("star")}<h2>Purpose (optional)</h2></header><div class="cbody"><div class="purposes">${(p.purposes || []).map(x => `<button data-purpose="${esc(x)}" aria-pressed="${sel === x}">${esc(x)}</button>`).join("")}</div>${sel ? `<p class="small">“${esc(sel)}” will be added as the note when you tap the UPI number. For bank transfers, write it in the remarks.</p>` : ""}</div></section>
      <section class="paycard"><header class="ch c-navy">${I("info")}<h2>How to pay</h2></header><div class="cbody"><ol class="steps">${(p.instructions || []).map(x => `<li>${esc(x)}</li>`).join("")}</ol><p class="note">Your UPI app or bank confirms the payment. This app does not record payments or issue receipts.</p></div></section>
      </div>`;
  }
  function renderLocation() {
    const c = S.pub.church, g = c.geo || {}, ll = g.lat ? g.lat + "," + g.lng : "";
    const dir = ll ? "https://www.google.com/maps/dir/?api=1&destination=" + ll : c.map_url;
    return `<section class="loc-card"><div class="loc-map">${ll ? `<iframe title="Map showing St. Ignatius JSO Church" src="https://maps.google.com/maps?q=${ll}&z=17&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>` : ""}</div>
      <div class="cbody"><h1>${esc(c.name)}</h1><p class="muted">${esc(c.location || "K R Puram, Bengaluru")}</p>
      <div class="loc-acts"><a class="btn primary" href="${esc(dir)}" target="_blank" rel="noopener">${I("map")}Get directions</a><a class="btn" href="${esc(c.map_url)}" target="_blank" rel="noopener">${I("globe")}Open in Google Maps</a><button class="btn" data-copy="${esc(c.map_url)}">${I("copy")}Copy location link</button></div>
      ${c.phone ? `<p class="small muted" style="margin-top:10px">Need help finding us? <a href="${tel(c.phone)}">Call ${esc(c.phone)}</a></p>` : ""}</div></section>`;
  }
  function renderMore() {
    const c = S.pub.church;
    const row = (href, icon, label, sub, ext, cls) => `<a class="mrow ${cls || ""}" href="${esc(href)}" ${ext ? 'target="_blank" rel="noopener"' : ""}><i>${I(icon)}</i><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ""}</span>${I("chevR", "chev")}</a>`;
    return `<div class="mlist2">${row("#/contacts", "people", "Office bearers and contacts", "Vicar, office bearers, organisations, Trust")}${row("#/org/trust", "trust", "Church Trust")}${row("#/org/school", "school", "St. Ignatius Public School")}
      ${row("#/pay", "rupee", "Church payments", "UPI and bank account details")}${row("#/location", "map", "Church location", "Map and directions")}${row(c.website, "globe", "Official website", esc(c.website.replace(/^https?:\/\//, "").replace(/\/$/, "")), true)}${row("#/about", "info", "About the calendar", "Source, symbols and verification")}
      <button class="mrow" data-install><i>${I("install")}</i><span><b>Add to home screen</b><small>Open the app like any other app</small></span></button>
      ${row("admin.html", "lock", "Admin login", "For authorised parish administrators", false, "faint")}</div>`;
  }
  async function renderAbout() {
    const c = (await year(2027)) || (await year(+S.today.slice(0, 4))), L = c && c.legend;
    return `<div class="blk"><h4>Two calendars</h4><p>The <b>Liturgical Calendar</b> is transcribed from the printed church calendar sheets – the date grid and the side panels with Bible readings, feasts and commemorations. The <b>Church Programme</b> holds St. Ignatius' own services, organisation meetings and parish events, and is kept up to date by the parish office.</p></div>
      ${L ? `<div class="blk"><h4>Reading symbols in the printed calendar</h4>${["evening", "morning", "special", "qurbana"].map(k => `<p><b>${esc(L[k].en)}</b><br><span class="ml muted">${esc(L[k].ml)}</span></p>`).join("")}</div><div class="blk"><h4>Thaniya days</h4><p>${esc(L.thaniya.en)}</p></div>` : ""}
      <div class="blk"><h4>Verification</h4><p>Entries awaiting confirmation by the parish are marked on the day itself.</p></div>`;
  }

  /* ================= Shell: router, back navigation, events ================= */
  const ROUTES = [
    [/^#\/?$/, renderHome, "home", ""],
    [/^#\/calendar(?:\/(lit|church))?$/, (m) => renderCalendar(m[1]), "calendar", "Church Calendar"],
    [/^#\/orgs$/, renderOrgs, "orgs", "Organisations"], [/^#\/org\/([\w-]+)$/, (m) => renderOrg(m[1]), "orgs", (m) => orgName(m[1])],
    [/^#\/activities$/, renderActivities, "cal", "Parish Activities"], [/^#\/location$/, renderLocation, "more", "Church Location"], [/^#\/announcements$/, renderAnnouncements, "ann", "Announcements"], [/^#\/announcement\/(.+)$/, (m) => renderAnnouncement(decodeURIComponent(m[1])), "ann", "Announcement"], [/^#\/more$/, renderMore, "more", "More"],
    [/^#\/contacts$/, renderContacts, "home", "Office Bearers"], [/^#\/pay$/, renderPay, "more", "Church Payments"], [/^#\/about$/, renderAbout, "more", "About the Calendar"]
  ];
  async function route() {
    const h = location.hash || "#/", dm = h.match(/^#\/day\/(\d{4}-\d{2}-\d{2})$/);
    if (dm) { if (!$("main").dataset.rendered) await renderRoute(S.back || "#/"); return openDay(dm[1]); }
    if ($(".sheet")) closeDay();
    if (S.stack[S.stack.length - 2] === h) S.stack.pop(); else if (S.stack[S.stack.length - 1] !== h) S.stack.push(h);
    S.back = h; await renderRoute(h);
  }
  async function renderRoute(h) {
    for (const [re, fn, tab, title] of ROUTES) {
      const m = h.match(re); if (!m) continue;
      const home = tab === "home" && !h.startsWith("#/contacts");
      document.body.classList.toggle("is-home", home);
      $("#tbTitle").textContent = typeof title === "function" ? title(m) : title;
      const main = $("main"); main.innerHTML = await fn(m); main.dataset.rendered = "1";
      document.querySelectorAll(".tab").forEach(t => t.dataset.tab === tab ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
      if (!S.keepScroll) window.scrollTo(0, 0); S.keepScroll = false;
      setLangBtn(); setBell(); settlePager(); bindSwipe(); startAnnScroll(); loadSSFeed();
      return;
    }
    location.hash = "#/";
  }
  function goBack() { if (S.stack.length > 1) { S.stack.pop(); location.hash = S.stack[S.stack.length - 1]; S.stack.pop(); } else location.hash = "#/"; }
  /* Phone, WhatsApp, UPI and map links.
     Phones normally hand these to the dialer / WhatsApp / UPI app / Maps. Some places cannot do that – a computer, or a file
     viewer or in-app preview on the phone ("link cannot be opened"). Then a panel shows the number or ID with Copy, so people
     are never left with a dead button. */
  const EXT = (h) => /^tel:/.test(h) ? "call" : /^upi:/.test(h) ? "upi" : /(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)/.test(h) ? "wa" : /(maps\.app\.goo\.gl|google\.[a-z.]+\/maps)/.test(h) ? "map" : null;
  const embedded = () => { try { return window.top !== window; } catch (_) { return true; } };
  const touch = () => matchMedia("(pointer: coarse)").matches;
  // A file opened from WhatsApp, Files or e-mail (file:// or content://) cannot hand links to other apps – only the live web address can.
  const liveSite = /^https?:$/.test(location.protocol);
  function extSheet(kind, href, note) {
    const old = $(".callsheet"); if (old) old.remove();
    let value = "", title = "", acts = "";
    if (kind === "call") { value = href.replace(/^tel:/, "").replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2"); title = "Call"; acts = `<a class="ia call" href="${esc(href)}" aria-label="Call now">${I("phone")}</a><a class="ia wa" href="${wa(value)}" target="_blank" rel="noopener" aria-label="WhatsApp">${I("whatsapp")}</a>`; }
    else if (kind === "wa") { const m = href.match(/(?:wa\.me\/|phone=)(\d+)/); value = m ? "+" + m[1].replace(/^91(\d{5})(\d{5})$/, "91 $1 $2") : href; title = m ? "WhatsApp" : "WhatsApp group"; acts = `<a class="ia wa" href="${esc(href)}" target="_blank" rel="noopener" aria-label="Open WhatsApp">${I("whatsapp")}</a>`; }
    else if (kind === "upi") { const p = S.pub.payment; value = p.upi_mobile || (href.match(/pa=([^&]+)/) || [])[1] || ""; title = "Pay by UPI"; acts = `<a class="ia call" href="${esc(href)}" aria-label="Open UPI app">${I("rupee")}</a>`; }
    else { value = "St. Ignatius JSO Church, K R Puram"; title = "Church location"; acts = `<a class="ia call" href="${esc(href)}" target="_blank" rel="noopener" aria-label="Open in Google Maps">${I("map")}</a><a class="ia wa" href="#/location" data-csx aria-label="Show the map in the app">${I("church")}</a>`; }
    if (!liveSite) acts = "";   // a preview file cannot open apps at all – offer Copy only
    const copyVal = kind === "upi" ? (S.pub.payment.upi_id || value) : kind === "wa" && !/^\+/.test(value) ? href : value;
    const d = document.createElement("div"); d.className = "callsheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", title);
    d.innerHTML = `<div class="cs-card"><p class="cs-title">${esc(title)}</p><p class="cs-num">${esc(value.length > 40 ? title : value)}</p>${kind === "upi" ? `<p class="cs-sub">UPI ID: ${esc(S.pub.payment.upi_id || "")}</p>` : ""}
      <div class="cs-acts">${acts}${liveSite ? `<button class="ia save" data-csc aria-label="Copy">${I("copy")}</button>` : `<button class="btn gold" data-csc>${I("copy")}Copy</button>`}</div>
      <p class="cs-help">${note || (!liveSite || embedded() ? "This preview file cannot open the phone, WhatsApp or UPI apps. Tap Copy and paste it in your phone’s app. On the live app website these buttons open the apps directly." : "If nothing opened, copy it and use it in your phone’s app.")}</p><button class="btn block" data-csx>Close</button></div>`;
    document.body.appendChild(d); (d.querySelector(".ia") || d).focus();
    d.addEventListener("click", async (e) => { if (e.target === d || e.target.closest("[data-csx]")) { d.remove(); return; } if (e.target.closest("[data-csc]")) copy(copyVal); });
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]"); if (!a || a.closest(".callsheet")) return;
    const href = a.getAttribute("href"), kind = EXT(href); if (!kind) return;
    // places that certainly cannot hand off: embedded previews, and phone/UPI links on a computer
    if (!liveSite || embedded() || ((kind === "call" || kind === "upi") && !touch())) { e.preventDefault(); extSheet(kind, href); return; }
    // otherwise let the phone open it, and offer the panel if nothing happened within 2 seconds
    let left = false; const mark = () => { left = true; };
    document.addEventListener("visibilitychange", mark, { once: true }); window.addEventListener("pagehide", mark, { once: true });
    setTimeout(() => { if (!left && !document.hidden) extSheet(kind, href); }, 2000);
  }, true);
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-day],[data-close],[data-daystep],[data-cmode],[data-search],[data-wk],[data-mnav],[data-ynav],[data-gomonth],[data-vcard],[data-copy],[data-purpose],[data-zoom],[data-install],[data-lang],[data-back],[data-setlang],[data-hday]");
    if (!t) return;
    const V = S.cv;
    if (t.dataset.day) location.hash = "#/day/" + t.dataset.day;
    else if ("close" in t.dataset) closeDay();
    else if ("back" in t.dataset) goBack();
    else if (t.dataset.daystep) { const s = PC.addDays($(".sheet").dataset.date, +t.dataset.daystep); history.replaceState(null, "", "#/day/" + s); openDay(s, true); }
    else if (t.dataset.cmode) { V.mode = t.dataset.cmode; V.q = ""; V.searching = false; S.keepScroll = true; rerender(); }
    else if ("search" in t.dataset) { V.searching = !V.searching; if (!V.searching) V.q = ""; S.keepScroll = true; await rerender(); const q = $("#calq"); q && q.focus(); }
    else if (t.dataset.wk) { V.week = t.dataset.wk === "0" ? mondayOf(S.today) : PC.addDays(V.week, +t.dataset.wk); await refreshCalBody(); }
    else if (t.dataset.mnav) { if (t.dataset.mnav === "0") { V.y = +S.today.slice(0, 4); V.m = +S.today.slice(5, 7); } else { V.m += +t.dataset.mnav; if (V.m < 1) { V.m = 12; V.y--; } if (V.m > 12) { V.m = 1; V.y++; } } await refreshCalBody(); }
    else if (t.dataset.ynav) { V.y += +t.dataset.ynav; await refreshCalBody(); }
    else if (t.dataset.gomonth) { const [y, m] = t.dataset.gomonth.split("-"); V.y = +y; V.m = +m; V.mode = "month"; S.keepScroll = true; rerender(); }
    else if (t.dataset.vcard) vcard(S.pub.contacts.find(c => c.id === t.dataset.vcard));
    else if (t.dataset.copy) copy(t.dataset.copy);
    else if (t.dataset.purpose) { S.purpose = S.purpose === t.dataset.purpose ? "" : t.dataset.purpose; S.keepScroll = true; rerender(); }
    else if ("zoom" in t.dataset) { const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = `<img src="${esc(S.pub.payment.qr_original)}" alt="UPI QR code"><button class="roundbtn" aria-label="Close">${I("close")}</button>`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
    else if ("install" in t.dataset) { if (S.installEvt) { S.installEvt.prompt(); S.installEvt = null; } else toast(/iphone|ipad/i.test(navigator.userAgent) ? "In Safari, tap Share, then “Add to Home Screen”." : "Open your browser menu and choose “Add to Home screen”."); }
    else if ("lang" in t.dataset || t.dataset.setlang) { await setLang(t.dataset.setlang || { en: "ml", ml: "both", both: "en" }[S.lang]); }
    else if (t.dataset.hday) { await homeStep(+t.dataset.hday); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "calq") { clearTimeout(S.qt); S.qt = setTimeout(async () => { S.cv.q = e.target.value; await refreshCalBody(); }, 250); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDay(); });
  function callSheet_unused(num) {
    const shown = num.replace(/^tel:/, "").replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
    const d = document.createElement("div"); d.className = "callsheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Call");
    d.innerHTML = `<div class="cs-card"><p class="cs-num">${esc(shown)}</p><div class="cs-acts"><a class="ia call" href="${esc(num)}" target="_top" aria-label="Call now">${I("phone")}</a><a class="ia wa" href="${wa(shown)}" target="_blank" rel="noopener" aria-label="WhatsApp">${I("whatsapp")}</a><button class="ia save" data-csc aria-label="Copy number">${I("copy")}</button></div><button class="btn block" data-csx>Close</button></div>`;
    document.body.appendChild(d); d.querySelector(".ia.call").focus();
    d.addEventListener("click", async (e) => { if (e.target === d || e.target.closest("[data-csx]")) d.remove(); else if (e.target.closest("[data-csc]")) { try { await navigator.clipboard.writeText(shown); toast("Number copied"); } catch (_) { toast(shown); } } });
  }
  async function setLang(l) {
    S.lang = l; PC.LS.set("pc.lang", l); S.keepScroll = true;
    const sheetDate = $(".sheet") && $(".sheet").dataset.date;
    await rerender(); setLangBtn(); if (sheetDate) openDay(sheetDate, true);
  }
  async function homeStep(n) {   // move the home calendar card one day back or forward (0 = back to today)
    const cur = S.homeDay || S.today; S.homeDay = n === 0 ? S.today : PC.addDays(cur, n);
    const card = $(".card.today"); if (!card) return;
    const tmp = document.createElement("div"); tmp.innerHTML = await todayHTML(S.homeDay, await day(S.homeDay), await year(+S.homeDay.slice(0, 4)));
    card.replaceWith(tmp.firstElementChild); bindSwipe();
    const f = $(`.card.today [data-hday="${n}"]`) || $('.card.today [data-hday="1"]'); f && f.focus({ preventScroll: true });
  }
  function bindSwipe() {   // swipe left or right on the home calendar card to change the day
    const c = $(".card.today"); if (!c || c.dataset.sw) return; c.dataset.sw = 1; let x0 = null, y0 = 0;
    c.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    c.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) homeStep(dx < 0 ? 1 : -1); }, { passive: true });
  }
  async function rerender() { await renderRoute(S.back || location.hash || "#/"); }
  function setLangBtn() {
    document.body.dataset.uilang = S.lang;
    const lab = { en: "EN", ml: "മല", both: "EN|മ" }, name = { en: "English", ml: "Malayalam", both: "English and Malayalam" }, nxt = { en: "ml", ml: "both", both: "en" };
    document.querySelectorAll("button[data-lang]").forEach(b => { b.textContent = lab[S.lang]; b.classList.toggle("both", S.lang === "both"); b.setAttribute("aria-label", `Language: ${name[S.lang]}. Tap for ${name[nxt[S.lang]]}`); });
  }
  function setBell() { const n = annState().active.length; document.querySelectorAll(".tb-bell .badge").forEach(b => { b.textContent = n; b.hidden = !n; }); }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); S.installEvt = e; });
  window.addEventListener("hashchange", () => { const cs = document.querySelector(".callsheet"); if (cs) cs.remove(); route(); });

  async function boot() {
    try { const r = await PC.loadPublic(); S.pub = r.data; S.source = r.source; }
    catch (e) { $("main").innerHTML = `<div class="empty-state">The parish information could not be loaded. Check your internet connection and try again.<br><br><button class="btn" onclick="location.reload()">Try again</button></div>`; return; }
    const cfg = S.pub.config || {};
    if (cfg.mode === "redirect" && cfg.redirect_url) { location.replace(cfg.redirect_url); return; }
    const c = (await year(+S.today.slice(0, 4))) || (await year(+S.today.slice(0, 4) + 1)) || (await year(2027));
    S.legend = c ? c.legend : null;
    await route();
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  boot();
})();
