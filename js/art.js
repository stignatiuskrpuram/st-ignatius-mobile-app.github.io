/* Original vector artwork for Parish Connect (drawn for this app; no third-party imagery). */
window.ART = (function () {
  const gold = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCE7A2"/><stop offset=".45" stop-color="#E2B248"/><stop offset="1" stop-color="#A9761E"/></linearGradient>`;

  /* Budded (Syriac-style) processional cross with a soft radiance */
  function cross(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 120 120" aria-hidden="true"><defs>${gold("cg")}<radialGradient id="cr" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF4C8" stop-opacity=".95"/><stop offset="1" stop-color="#FFF4C8" stop-opacity="0"/></radialGradient></defs>
      <circle cx="60" cy="52" r="52" fill="url(#cr)"/>
      <g fill="url(#cg)" stroke="#8A5E12" stroke-width="1.2" stroke-linejoin="round">
        <path d="M55 18h10v26h22v10H65v52H55V54H33V44h22z"/>
        <circle cx="60" cy="12" r="6.5"/><circle cx="52" cy="17" r="4"/><circle cx="68" cy="17" r="4"/>
        <circle cx="93" cy="49" r="6.5"/><circle cx="88" cy="41" r="4"/><circle cx="88" cy="57" r="4"/>
        <circle cx="27" cy="49" r="6.5"/><circle cx="32" cy="41" r="4"/><circle cx="32" cy="57" r="4"/>
        <path d="M46 108q14-8 28 0l-4 6H50z"/>
      </g>
      <circle cx="60" cy="49" r="4.2" fill="#B3263A" stroke="#7A1424"/></svg>`;
  }

  /* Laurel / wheat branch (mirror with CSS for the right side) */
  function laurel(cls) {
    let leaves = "";
    for (let i = 0; i < 7; i++) {
      const t = i / 6, x = 10 + t * 70, y = 60 - Math.sin(t * 1.3) * 34, a = -55 + t * 40;
      leaves += `<ellipse cx="${x.toFixed(1)}" cy="${(y - 6).toFixed(1)}" rx="9" ry="3.6" transform="rotate(${(a - 35).toFixed(0)} ${x.toFixed(1)} ${(y - 6).toFixed(1)})"/>`;
      leaves += `<ellipse cx="${(x + 3).toFixed(1)}" cy="${(y + 5).toFixed(1)}" rx="9" ry="3.6" transform="rotate(${(a + 30).toFixed(0)} ${(x + 3).toFixed(1)} ${(y + 5).toFixed(1)})"/>`;
    }
    return `<svg class="${cls || ""}" viewBox="0 0 96 72" aria-hidden="true"><defs>${gold("lg")}</defs><g fill="url(#lg)" stroke="#9C6B17" stroke-width=".6">
      <path d="M6 66 Q40 52 86 12" fill="none" stroke="url(#lg)" stroke-width="2.4" stroke-linecap="round"/>${leaves}</g></svg>`;
  }

  /* Thin gold rule with a centre diamond, used beside the location line */
  function rule(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 60 8" aria-hidden="true"><defs>${gold("rg")}</defs><path d="M0 4h52" stroke="url(#rg)" stroke-width="1.6"/><path d="M52 4l4-3.4 4 3.4-4 3.4z" fill="url(#rg)"/></svg>`;
  }

  /* Corner filigree for ribbons */
  function swirl(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 80 24" aria-hidden="true"><defs>${gold("sg")}</defs><g fill="none" stroke="url(#sg)" stroke-width="2.2" stroke-linecap="round">
      <path d="M78 12C60 12 52 2 40 6S28 22 18 16 10 6 16 6s4 8-2 8"/><path d="M78 12C62 13 56 20 46 19"/></g><circle cx="78" cy="12" r="2.4" fill="#E2B248"/></svg>`;
  }

  /* Cross on a hill at sunrise; the cloth follows the liturgical season */
  function sunriseCross(drape, cls) {
    const d = drape || "#7A2CA0";
    return `<svg class="${cls || ""}" viewBox="0 0 160 120" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><defs>
      <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3F3A7A"/><stop offset=".45" stop-color="#E7826B"/><stop offset=".75" stop-color="#FBD38D"/><stop offset="1" stop-color="#FFF1C9"/></linearGradient>
      <radialGradient id="sn" cx=".5" cy=".72" r=".5"><stop offset="0" stop-color="#FFF8D6"/><stop offset=".35" stop-color="#FFE29A" stop-opacity=".9"/><stop offset="1" stop-color="#FFE29A" stop-opacity="0"/></radialGradient>
      <linearGradient id="wd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5B3416"/><stop offset=".5" stop-color="#8A5527"/><stop offset="1" stop-color="#4C2A10"/></linearGradient></defs>
      <rect width="160" height="120" fill="url(#sk)"/><circle cx="80" cy="86" r="62" fill="url(#sn)"/>
      <g opacity=".35" stroke="#FFF3C4" stroke-width="1.2">${Array.from({ length: 14 }, (_, i) => { const a = Math.PI * (i / 13); return `<line x1="80" y1="86" x2="${(80 - Math.cos(a) * 120).toFixed(0)}" y2="${(86 - Math.sin(a) * 120).toFixed(0)}"/>`; }).join("")}</g>
      <path d="M0 98 Q40 82 80 92 T160 88 V120H0z" fill="#6F4E8C" opacity=".55"/><path d="M0 106 Q50 92 96 104 T160 100 V120H0z" fill="#3E2C55"/>
      <rect x="75" y="26" width="10" height="76" rx="1.5" fill="url(#wd)"/><rect x="58" y="42" width="44" height="9" rx="1.5" fill="url(#wd)"/>
      <path d="M62 47 Q80 60 98 47 L101 56 Q93 74 88 92 L84 88 Q86 70 80 60 Q74 70 76 88 L72 92 Q67 74 59 56z" fill="${d}"/>
      <path d="M62 47 Q80 60 98 47" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/></svg>`;
  }

  /* Open Bible with a ribbon */
  function bible(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 200 90" aria-hidden="true"><defs>
      <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#EAD9B0"/></linearGradient></defs>
      <path d="M8 70 Q56 50 100 66 Q144 50 192 70 L192 80 Q144 62 100 78 Q56 62 8 80z" fill="#7A4A1E"/>
      <path d="M12 64 Q56 40 100 58 L100 72 Q56 54 12 74z" fill="url(#pg)" stroke="#C9A96A"/><path d="M188 64 Q144 40 100 58 L100 72 Q144 54 188 74z" fill="url(#pg)" stroke="#C9A96A"/>
      <g stroke="#CDB98A" stroke-width=".8">${[0, 1, 2, 3, 4].map(i => `<path d="M${24 + i * 2} ${62 - i * 3} Q60 ${44 - i * 3} 92 ${56 - i * 2.4}" fill="none"/><path d="M${176 - i * 2} ${62 - i * 3} Q140 ${44 - i * 3} 108 ${56 - i * 2.4}" fill="none"/>`).join("")}</g>
      <path d="M100 58 L104 86 L100 82 L96 86z" fill="#A3192F"/></svg>`;
  }

  /* Landscape strip: soft hills, lilies, open Bible and the cross */
  function landscape(cls) {
    const lily = (x, s, flip) => `<g transform="translate(${x} 112) scale(${flip ? -s : s} ${s})"><path d="M0 0 Q2 -26 -6 -46" stroke="#4E8A3A" stroke-width="2.2" fill="none"/><path d="M-6 -46 q-14 -4 -16 -16 q10 4 16 10 q2 -14 10 -20 q2 12 -4 22 q12 -4 20 2 q-12 8 -26 2z" fill="#FFFFFF" stroke="#E7D8B6" stroke-width=".8"/><circle cx="-5" cy="-48" r="1.8" fill="#F2B544"/><path d="M0 -14 q12 -10 22 -6 q-10 8 -22 6z" fill="#6AA64C"/></g>`;
    return `<svg class="${cls || ""}" viewBox="0 0 1000 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
      <linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE3A3"/><stop offset="1" stop-color="#9CC46B"/></linearGradient>
      <linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9DDA0"/><stop offset="1" stop-color="#D9C27A"/></linearGradient>
      <radialGradient id="gl" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#FFF6CF"/><stop offset="1" stop-color="#FFF6CF" stop-opacity="0"/></radialGradient>${gold("lc")}</defs>
      <path d="M0 70 Q160 30 330 62 T660 52 T1000 58 V130H0z" fill="url(#h2)" opacity=".8"/>
      <path d="M0 92 Q200 60 420 86 T820 78 T1000 84 V130H0z" fill="url(#h1)"/>
      <ellipse cx="500" cy="60" rx="120" ry="60" fill="url(#gl)"/>
      <g fill="url(#lc)" stroke="#8A5E12" stroke-width="1"><rect x="494" y="8" width="12" height="70" rx="2"/><rect x="472" y="26" width="56" height="11" rx="2"/></g>
      <g transform="translate(400 50)">${bible()}</g>
      ${lily(70, 1, false)}${lily(118, .8, true)}${lily(905, 1, true)}${lily(950, .8, false)}
      <g fill="#7FB55A">${Array.from({ length: 26 }, (_, i) => `<path d="M${i * 40 + 6} 130 q4 -18 8 0z"/>`).join("")}</g></svg>`.replace('<svg class="" viewBox="0 0 200 90" aria-hidden="true">', '<svg width="200" height="90" viewBox="0 0 200 90">');
  }

  function pdf(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 48 58" aria-hidden="true"><path d="M4 2h28l12 12v40a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#fff" stroke="#C8312F" stroke-width="2.6" stroke-linejoin="round"/><path d="M32 2v12h12" fill="#FBE3E1" stroke="#C8312F" stroke-width="2.6" stroke-linejoin="round"/><text x="22" y="42" text-anchor="middle" font-family="Source Sans 3, Arial, sans-serif" font-weight="800" font-size="13" fill="#C8312F">PDF</text></svg>`;
  }

  /* School emblem: shield, open book and star (drawn for the app, not traced from the poster) */
  function schoolCrest(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 120 136" aria-hidden="true"><defs>
      <linearGradient id="scS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5B3BB5"/><stop offset="1" stop-color="#2A1A73"/></linearGradient>
      <linearGradient id="scG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A0"/><stop offset="1" stop-color="#E0A92E"/></linearGradient></defs>
      <path d="M60 4 108 18v42c0 34-22 58-48 70C34 118 12 94 12 60V18z" fill="url(#scG)"/>
      <path d="M60 11 101 23v37c0 29-18 50-41 61C37 110 19 89 19 60V23z" fill="url(#scS)"/>
      <path d="M33 44c9-4 19-4 27 2v32c-8-6-18-6-27-2z" fill="#fff"/><path d="M87 44c-9-4-19-4-27 2v32c8-6 18-6 27-2z" fill="#F3EEFF"/>
      <path d="M60 46v32" stroke="#C9A133" stroke-width="2"/>
      <path d="M38 52c6-2 12-2 18 1M38 59c6-2 12-2 18 1M38 66c6-2 12-2 18 1M64 53c6-3 12-3 18-1M64 60c6-3 12-3 18-1M64 67c6-3 12-3 18-1" stroke="#B9A9E6" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M60 86l3.2 7.6 8.2.6-6.3 5.2 2 8-7.1-4.4-7.1 4.4 2-8-6.3-5.2 8.2-.6z" fill="#FFE7A0"/>
      <path d="M44 30h32" stroke="#FFE7A0" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  }
  /* Smiling sun and pencils for the school page */
  function schoolSun(cls) {
    return `<svg class="${cls || ""}" viewBox="0 0 80 80" aria-hidden="true"><g stroke="#F6B81E" stroke-width="4" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, x1 = 40 + Math.cos(a) * 24, y1 = 40 + Math.sin(a) * 24, x2 = 40 + Math.cos(a) * 34, y2 = 40 + Math.sin(a) * 34; return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`; }).join("")}</g>
      <circle cx="40" cy="40" r="19" fill="#FFD23F" stroke="#F6B81E" stroke-width="2"/><circle cx="33" cy="37" r="2.2" fill="#6B3E00"/><circle cx="47" cy="37" r="2.2" fill="#6B3E00"/>
      <path d="M32 45c4 5 12 5 16 0" stroke="#6B3E00" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="29" cy="44" r="2.6" fill="#FF9AA2" opacity=".7"/><circle cx="51" cy="44" r="2.6" fill="#FF9AA2" opacity=".7"/></svg>`;
  }
  function pencils(cls) {
    const p = (x, c, r) => `<g transform="translate(${x} 70) rotate(${r})"><rect x="-6" y="-62" width="12" height="52" rx="2" fill="${c}"/><rect x="-6" y="-62" width="12" height="6" fill="#F2A7B5"/><path d="M-6 -10 0 6 6 -10z" fill="#F7D9A8"/><path d="M-2 -1 0 6 2 -1z" fill="#333"/></g>`;
    return `<svg class="${cls || ""}" viewBox="0 0 90 80" aria-hidden="true">${p(22, "#3DB2F0", -18)}${p(45, "#F05A7E", -4)}${p(68, "#56C46B", 12)}</svg>`;
  }
  return { cross, laurel, rule, swirl, sunriseCross, bible, landscape, pdf, schoolCrest, schoolSun, pencils };
})();
