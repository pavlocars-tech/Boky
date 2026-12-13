/*
 * Taxiads Sujet-Vorschau: zeichnet ein Taxi (Seitenansicht) mit Teil- oder
 * Vollfolierung als SVG. Reine Funktion, läuft im Browser und in Node (Tests).
 * Das ist eine Verkaufsvorschau, keine Druckvorlage: die echte Gestaltung macht Folienprofis.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TaxiadsSujet = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const AUTOFARBEN = {
    schwarz: { name: "Schwarz", lack: "#1c1d1f", glanz: "#3a3c40" },
    weiss: { name: "Weiß", lack: "#eceeef", glanz: "#ffffff" },
    silber: { name: "Silber", lack: "#b4b8bd", glanz: "#d9dcdf" },
  };

  const STANDARD = {
    werbeform: "teil",
    autofarbe: "schwarz",
    firma: "Ihre Firma",
    slogan: "Ihr Slogan in einer Zeile",
    telefon: "+43 1 234 56 78",
    web: "www.ihre-firma.at",
    farbe: "#ffc72c",
    akzent: "#141414",
    textfarbe: "",
    logo: "",
    panel: true,
  };

  // Karosserie (Limousine, Front rechts), viewBox 0 0 1000 400.
  const KAROSSERIE = "M70 300 L60 252 Q58 214 92 205 L265 186 L362 116 Q470 106 590 112 L722 180 L898 198 Q944 206 946 246 L940 300 L828 300 A68 68 0 0 0 692 300 L298 300 A68 68 0 0 0 162 300 Z";
  const FENSTER_HINTEN = "M300 182 L372 132 L472 129 L472 182 Z";
  const FENSTER_VORNE = "M488 182 L488 129 L578 128 L676 182 Z";

  const xml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));

  /* Helligkeit einer Hex-Farbe 0..1, für automatische Textfarbe. */
  function helligkeit(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return 0;
    const n = parseInt(m[1], 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  const kontrast = (hex) => (helligkeit(hex) > 0.6 ? "#141414" : "#ffffff");

  /* Schriftgröße, damit ein Text in eine Breite passt (grob, für Sans-Serif). */
  function passend(text, breite, max, faktor) {
    const len = Math.max(String(text || "").length, 1);
    return Math.max(9, Math.min(max, Math.floor(breite / (len * (faktor || 0.56)))));
  }

  function text(x, y, inhalt, size, farbe, extra) {
    if (!inhalt) return "";
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${farbe}" ${extra || ""}>${xml(inhalt)}</text>`;
  }

  function logoBild(logo, x, y, w, h) {
    if (!logo) return "";
    return `<image href="${xml(logo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  /* Gestaltung auf beiden Türen (Teilfolierung). */
  function teil(o, auto) {
    const flaeche = o.panel ? o.farbe : auto.lack;
    const tf = o.textfarbe || kontrast(flaeche);
    const x0 = 306, y0 = 198, w = 378, h = 94;
    const mitLogo = !!o.logo;
    const tx = mitLogo ? x0 + 104 : x0 + 14;
    const tw = x0 + w - 12 - tx;
    let s = "";
    if (o.panel) s += `<rect x="${x0 - 4}" y="${y0 - 4}" width="${w + 8}" height="${h + 6}" rx="10" fill="${xml(o.farbe)}"/>`;
    s += logoBild(o.logo, x0 + 8, y0 + 6, 86, 82);
    s += text(tx, y0 + 34, o.firma, passend(o.firma, tw, 30), tf, 'font-weight="800"');
    s += text(tx, y0 + 58, o.slogan, passend(o.slogan, tw, 16), tf);
    const kontakt = [o.telefon, o.web].filter(Boolean).join("  ·  ");
    s += text(tx, y0 + 82, kontakt, passend(kontakt, tw, 15, 0.58), tf, 'font-weight="600"');
    return s;
  }

  /* Ganzes Auto in der Kundenfarbe (Vollfolierung). */
  function voll(o) {
    const tf = o.textfarbe || kontrast(o.farbe);
    let s = `<rect x="0" y="0" width="1000" height="400" fill="${xml(o.farbe)}"/>`;
    // Akzentschwung unten über die ganze Länge
    s += `<path d="M40 300 L40 268 Q300 250 520 276 T980 252 L980 300 Z" fill="${xml(o.akzent)}"/>`;
    const mitLogo = !!o.logo;
    if (mitLogo) s += `<rect x="314" y="196" width="128" height="76" rx="10" fill="#ffffff"/>`;
    s += logoBild(o.logo, 320, 200, 116, 68);
    const tx = mitLogo ? 452 : 318;
    const tw = 684 - tx;
    s += text(tx, 228, o.firma, passend(o.firma, tw, 38), tf, 'font-weight="800"');
    s += text(tx, 254, o.slogan, passend(o.slogan, tw, 17), tf);
    const ak = o.textfarbe || kontrast(o.akzent);
    const kontakt = [o.telefon, o.web].filter(Boolean).join("  ·  ");
    s += text(490, 295, kontakt, passend(kontakt, 360, 15, 0.58), ak, 'font-weight="700" text-anchor="middle"');
    s += text(96, 236, o.web, passend(o.web, 160, 15, 0.58), tf, 'font-weight="700"');
    s += text(722, 222, o.firma, passend(o.firma, 150, 18), tf, 'font-weight="800"');
    return s;
  }

  /* Baut das komplette SVG. optionen siehe STANDARD. */
  function zeichne(optionen) {
    const o = Object.assign({}, STANDARD, optionen || {});
    const auto = AUTOFARBEN[o.autofarbe] || AUTOFARBEN.schwarz;
    const istVoll = o.werbeform === "voll";
    const folie = istVoll ? voll(o) : teil(o, auto);
    const rad = (cx) => `<circle cx="${cx}" cy="300" r="60" fill="#151515"/><circle cx="${cx}" cy="300" r="36" fill="#9a9ea3"/><circle cx="${cx}" cy="300" r="12" fill="#5d6166"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 400" width="1000" height="400" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" role="img" aria-label="${xml(o.firma)} auf einem Taxi, ${istVoll ? "Vollfolierung" : "Teilfolierung"}">
  <defs>
    <clipPath id="karosserie"><path d="${KAROSSERIE}"/></clipPath>
    <linearGradient id="glas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6673"/><stop offset="1" stop-color="#1d232a"/></linearGradient>
    <linearGradient id="glanz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
  </defs>
  <ellipse cx="500" cy="356" rx="440" ry="12" fill="#000" opacity=".18"/>
  <rect x="452" y="90" width="92" height="24" rx="5" fill="#ffc72c" stroke="#141414" stroke-width="2"/>
  <text x="498" y="108" font-size="16" font-weight="800" text-anchor="middle" fill="#141414" letter-spacing="2">TAXI</text>
  <path d="${KAROSSERIE}" fill="${auto.lack}"/>
  <g clip-path="url(#karosserie)">${folie}</g>
  <path d="${KAROSSERIE}" fill="url(#glanz)"/>
  <path d="${FENSTER_HINTEN}" fill="url(#glas)"/>
  <path d="${FENSTER_VORNE}" fill="url(#glas)"/>
  <g stroke="#000" stroke-opacity=".22" stroke-width="2" fill="none">
    <path d="${KAROSSERIE}"/>
    <path d="M480 186 L480 296"/><path d="M296 186 L298 292"/><path d="M688 186 L692 290"/>
  </g>
  <path d="M676 170 L704 168 L706 184 L682 186 Z" fill="${auto.lack}" stroke="#000" stroke-opacity=".35"/>
  <path d="M904 214 Q936 214 940 230 L906 232 Z" fill="#f5f1d6"/>
  <path d="M62 222 L82 218 L84 240 L64 242 Z" fill="#b3261e"/>
  ${rad(230)}${rad(760)}
</svg>`;
  }

  return { AUTOFARBEN, STANDARD, zeichne, kontrast, helligkeit, passend };
});
