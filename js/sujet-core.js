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
      tuer: { x: 445, y: 425, w: 485, h: 120 }, // Fläche über beide Türen, unter den Griffen
    },
    weiss: {
      name: "Weiß",
      tuer: { x: 445, y: 410, w: 470, h: 120 },
      // Karosserie-Umriss für die Vollfolierung (ohne Scheiben, Räder, Lichter)
      karosserie: "M55 555 L52 500 L55 440 L70 410 L90 400 L160 385 L300 370 L420 355 L460 345 L530 290 L600 262 L700 248 L800 243 L880 248 L960 258 L1020 275 L1080 305 L1130 330 L1200 345 L1250 355 L1265 375 L1290 420 L1298 470 L1298 510 L1280 535 L1200 550 L1130 558 L930 565 L360 568 L160 572 L60 562 Z",
      ausschnitte: [
        // Seitenscheiben mit B-Säule
        "M470 355 L530 305 L600 270 L700 257 L760 255 L860 258 L940 268 L1005 300 L1020 345 L900 346 L760 349 L600 351 L520 356 Z",
        // Scheinwerfer
        "M74 420 L110 409 L166 409 L150 426 L100 446 L76 456 Z",
        // Rücklicht
        "M1184 381 L1270 377 L1278 411 L1240 413 L1190 396 Z",
        // Lufteinlass vorne unten
        "M72 504 L110 504 L114 544 L74 544 Z",
        // Diffusor hinten unten
        "M1150 548 L1298 502 L1298 518 L1205 552 Z",
      ],
      raeder: [[258, 530, 106], [1030, 530, 106]],
      // Positionen der Gestaltung bei Vollfolierung
      voll: { logo: [450, 404, 168, 98], text: [640, 452, 486, 1000], kontakt: [690, 534, 420], vorne: [180, 410, 200], hinten: [1035, 385, 140] },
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
    const v = foto.voll;
    const [lx, ly, lw, lh] = v.logo;
    if (mitLogo) s += `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="12" fill="#ffffff"/>`;
    s += logoBild(o.logo, lx + 10, ly + 8, lw - 20, lh - 16);
    const tx = mitLogo ? v.text[0] : lx + 10;
    const tw = v.text[3] - tx;
    s += text(tx, v.text[1], o.firma, passend(o.firma, tw, 50), tf, 'font-weight="800"');
    s += text(tx, v.text[2], o.slogan, passend(o.slogan, tw, 24), tf);
    const kontakt = [o.telefon, o.web].filter(Boolean).join("  ·  ");
    s += text(v.kontakt[0], v.kontakt[1], kontakt, passend(kontakt, v.kontakt[2], 22, 0.58), ak, 'font-weight="700" text-anchor="middle"');
    s += text(v.vorne[0], v.vorne[1], o.web, passend(o.web, v.vorne[2], 19, 0.58), tf, 'font-weight="700"');
    s += text(v.hinten[0], v.hinten[1], o.firma, passend(o.firma, v.hinten[2], 20), tf, 'font-weight="800"');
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
