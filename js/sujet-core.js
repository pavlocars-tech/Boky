/*
 * Taxiads Sujet-Vorschau: legt Logo, Texte und Farben auf ein echtes Taxi-Foto
 * (Seitenansicht, 1344 × 752) und liefert ein SVG. Läuft im Browser und in Node (Tests).
 * Verkaufsvorschau, keine Druckvorlage: die echte Gestaltung macht Folienprofis.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TaxiadsSujet = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const B = 1344, H = 752;

  // Geometrie je Foto, vermessen in Bildpixeln.
  const FOTOS = {
    schwarz: {
      name: "Schwarz",
      tuer: { x: 448, y: 426, w: 506, h: 128 }, // Fläche über beide Türen, unter den Griffen
    },
    weiss: {
      name: "Weiß",
      tuer: { x: 448, y: 410, w: 500, h: 128 },
      // Karosserie-Umriss für die Vollfolierung (ohne Scheiben, Räder, Lichter)
      karosserie: "M50 575 L48 460 L60 425 L95 400 L160 378 L240 360 L330 343 L395 325 L470 285 L560 245 L640 228 L720 218 L800 215 L880 220 L960 230 L985 222 L1012 218 L1015 238 L1060 258 L1150 290 L1250 305 L1262 330 L1275 380 L1283 440 L1285 490 L1280 530 L1255 545 L1150 560 L1150 575 L960 578 L400 580 L190 578 L60 580 Z",
      ausschnitte: [
        // Seitenscheiben und Heckscheibe
        "M383 368 L400 340 L450 300 L520 262 L600 242 L745 233 L860 237 L960 247 L1045 262 L1130 283 L1185 302 L1100 306 L1020 320 L900 333 L760 350 L620 356 L500 365 L440 375 Z",
        // Scheinwerfer
        "M60 430 L120 400 L238 372 L205 395 L110 425 L66 442 Z",
        // Rücklicht
        "M1148 330 L1252 314 L1252 350 L1240 432 L1236 362 L1160 346 Z",
      ],
      raeder: [[295, 536, 108], [1056, 536, 108]],
    },
  };

  const STANDARD = {
    werbeform: "teil",
    autofarbe: "schwarz",
    firma: "Ihre Firma",
    slogan: "Ihr Slogan in einer Zeile",
    telefon: "+43 1 234 56 78",
    web: "www.ihre-firma.at",
    farbe: "#23afff",
    akzent: "#1c244b",
    textfarbe: "",
    logo: "",
    panel: true,
  };

  const xml = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));

  /* Helligkeit einer Hex-Farbe 0..1, für automatische Textfarbe. */
  function helligkeit(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return 0;
    const n = parseInt(m[1], 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }
  const kontrast = (hex) => (helligkeit(hex) > 0.6 ? "#141414" : "#ffffff");

  /* Schriftgröße, damit ein Text in eine Breite passt (grob, für Sans-Serif). */
  function passend(text, breite, max, faktor) {
    const len = Math.max(String(text || "").length, 1);
    return Math.max(10, Math.min(max, Math.floor(breite / (len * (faktor || 0.56)))));
  }

  function text(x, y, inhalt, size, farbe, extra) {
    if (!inhalt) return "";
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${xml(farbe)}" ${extra || ""}>${xml(inhalt)}</text>`;
  }

  function logoBild(logo, x, y, w, h) {
    if (!logo) return "";
    return `<image href="${xml(logo)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  /* Teilfolierung: Sujet über beide Türen, mit Spiegelungen des Lacks darüber. */
  function teil(o, foto, bild) {
    const t = foto.tuer;
    const weiss = o.autofarbe === "weiss";
    const flaeche = o.panel ? o.farbe : (weiss ? "#f2f2f2" : "#151515");
    const tf = o.textfarbe || kontrast(flaeche);
    const mitLogo = !!o.logo;
    const tx = mitLogo ? t.x + 140 : t.x + 22;
    const tw = t.x + t.w - 18 - tx;
    let s = `<clipPath id="tuer"><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="12"/></clipPath>`;
    s += `<g clip-path="url(#tuer)">`;
    if (o.panel) s += `<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" fill="${xml(o.farbe)}"/>`;
    if (mitLogo) s += `<rect x="${t.x + 12}" y="${t.y + 12}" width="116" height="${t.h - 24}" rx="8" fill="#ffffff"/>`;
    s += logoBild(o.logo, t.x + 18, t.y + 18, 104, t.h - 36);
    s += text(tx, t.y + 48, o.firma, passend(o.firma, tw, 40), tf, 'font-weight="800"');
    s += text(tx, t.y + 80, o.slogan, passend(o.slogan, tw, 22), tf);
    const kontakt = [o.telefon, o.web].filter(Boolean).join("  ·  ");
    s += text(tx, t.y + 112, kontakt, passend(kontakt, tw, 20, 0.58), tf, 'font-weight="600"');
    // Türfuge und Lackspiegelung aus dem Foto darüberlegen
    if (bild) s += `<image href="${xml(bild)}" x="0" y="0" width="${B}" height="${H}" style="mix-blend-mode:${weiss ? "multiply" : "screen"}" opacity="${weiss ? 0.9 : 0.55}"/>`;
    s += `</g>`;
    return s;
  }

  /* Vollfolierung: ganzes Auto in der Kundenfarbe, Schatten aus dem Foto (weißes Auto). */
  function voll(o, foto, bild) {
    const tf = o.textfarbe || kontrast(o.farbe);
    const ak = o.textfarbe || kontrast(o.akzent);
    const mitLogo = !!o.logo;
    const ausschnitte = foto.ausschnitte.map((d) => `<path d="${d}" fill="#000"/>`).join("") +
      foto.raeder.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#000"/>`).join("");
    let s = `<filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter>
  <mask id="lack" maskUnits="userSpaceOnUse" x="0" y="0" width="${B}" height="${H}"><g filter="url(#weich)"><path d="${foto.karosserie}" fill="#fff"/>${ausschnitte}</g></mask>`;
    s += `<g mask="url(#lack)">`;
    s += `<rect x="0" y="0" width="${B}" height="${H}" fill="${xml(o.farbe)}"/>`;
    s += `<path d="M0 600 L0 520 Q330 470 700 512 T1344 470 L1344 600 Z" fill="${xml(o.akzent)}"/>`;
    if (mitLogo) s += `<rect x="452" y="404" width="168" height="98" rx="12" fill="#ffffff"/>`;
    s += logoBild(o.logo, 462, 412, 148, 82);
    const tx = mitLogo ? 640 : 460;
    const tw = 1010 - tx;
    s += text(tx, 446, o.firma, passend(o.firma, tw, 50), tf, 'font-weight="800"');
    s += text(tx, 482, o.slogan, passend(o.slogan, tw, 24), tf);
    const kontakt = [o.telefon, o.web].filter(Boolean).join("  ·  ");
    s += text(700, 552, kontakt, passend(kontakt, 420, 22, 0.58), ak, 'font-weight="700" text-anchor="middle"');
    s += text(225, 422, o.web, passend(o.web, 165, 19, 0.58), tf, 'font-weight="700"');
    s += text(1080, 420, o.firma, passend(o.firma, 175, 24), tf, 'font-weight="800"');
    // Licht und Schatten des weißen Autos über Farbe und Schrift
    if (bild) s += `<image href="${xml(bild)}" x="0" y="0" width="${B}" height="${H}" style="mix-blend-mode:multiply"/>`;
    s += `</g>`;
    return s;
  }

  /*
   * Baut das komplette SVG. bilder: { schwarz: url, weiss: url } (Data-URLs für den Export).
   * Vollfolierung nutzt immer das weiße Auto.
   */
  function zeichne(optionen, bilder) {
    const o = Object.assign({}, STANDARD, optionen || {});
    const istVoll = o.werbeform === "voll";
    o.autofarbe = istVoll ? "weiss" : (FOTOS[o.autofarbe] ? o.autofarbe : "schwarz");
    const foto = FOTOS[o.autofarbe];
    const bild = (bilder || {})[o.autofarbe] || "";
    const folie = istVoll ? voll(o, foto, bild) : teil(o, foto, bild);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${B} ${H}" width="${B}" height="${H}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" role="img" aria-label="${xml(o.firma)} auf einem Taxi, ${istVoll ? "Vollfolierung" : "Teilfolierung"}">
  ${bild ? `<image href="${xml(bild)}" x="0" y="0" width="${B}" height="${H}"/>` : ""}
  ${folie}
</svg>`;
  }

  return { FOTOS, STANDARD, zeichne, kontrast, helligkeit, passend, BREITE: B, HOEHE: H };
});
