/*
 * Taxiads Flotten- und Belegungsplaner: Kernlogik.
 * Welche Taxis sind frei, reserviert oder fahren mit Werbung, welche Verträge laufen aus,
 * welche Termine stehen bei Folienprofis an und wie viel Umsatz kommt pro Monat.
 * Läuft im Browser (window.TaxiadsFlotte) und in Node (require) für Tests.
 * Datumswerte immer als "YYYY-MM-DD" (lokales Datum, ohne Uhrzeit).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TaxiadsFlotte = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ANZAHL_TAXIS = 400;

  /* "1-5, 8, 10–12" → [1,2,3,4,5,8,10,11,12]; ungültige Teile landen in fehler. */
  function parseTaxis(text, max) {
    const grenze = max || ANZAHL_TAXIS;
    const set = new Set();
    const fehler = [];
    String(text || "").split(/[,;\s]+/).filter(Boolean).forEach((teil) => {
      const m = /^(\d+)(?:[-–](\d+))?$/.exec(teil);
      if (!m) { fehler.push(teil); return; }
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      if (a < 1 || b > grenze || b < a) { fehler.push(teil); return; }
      for (let i = a; i <= b; i++) set.add(i);
    });
    return { taxis: [...set].sort((x, y) => x - y), fehler };
  }

  /* [1,2,3,5,7,8] → "1-3, 5, 7-8" */
  function formatTaxis(liste) {
    const s = [...new Set(liste || [])].sort((a, b) => a - b);
    const teile = [];
    for (let i = 0; i < s.length; i++) {
      let j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      teile.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
      i = j;
    }
    return teile.join(", ");
  }

  function tage(von, bis) {
    return Math.round((Date.parse(bis + "T12:00:00Z") - Date.parse(von + "T12:00:00Z")) / 86400000);
  }
  function plusTage(datum, n) {
    const d = new Date(datum + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function monatsErster(datum, plusMonate) {
    const [y, m] = datum.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + (plusMonate || 0), 1, 12));
    return d.toISOString().slice(0, 10);
  }
  function monatsLetzter(datum) {
    return plusTage(monatsErster(datum, 1), -1);
  }

  /* Status einer Kampagne an einem Stichtag. Ohne Start gilt sie als laufend, ohne Ende als unbefristet. */
  function status(k, stichtag) {
    if (k.storniert) return "storniert";
    if (k.start && k.start > stichtag) return "reserviert";
    if (k.ende && k.ende < stichtag) return "beendet";
    return "aktiv";
  }

  /* Überschneiden sich zwei Zeiträume? Fehlende Grenzen = offen. */
  function ueberschneidet(a, b) {
    const aStart = a.start || "0000-01-01", aEnde = a.ende || "9999-12-31";
    const bStart = b.start || "0000-01-01", bEnde = b.ende || "9999-12-31";
    return aStart <= bEnde && bStart <= aEnde;
  }

  /* Belegung aller Taxis am Stichtag: aktiv geht vor reserviert (nächste Reservierung zählt). */
  function belegung(kampagnen, stichtag, anzahl) {
    const n = anzahl || ANZAHL_TAXIS;
    const plaetze = Array.from({ length: n }, (_, i) => ({ nr: i + 1, status: "frei", kampagne: null, naechste: null }));
    (kampagnen || []).forEach((k) => {
      const st = status(k, stichtag);
      if (st === "beendet" || st === "storniert") return;
      (k.taxis || []).forEach((nr) => {
        const p = plaetze[nr - 1];
        if (!p) return;
        if (st === "aktiv") { p.status = "aktiv"; p.kampagne = k; }
        else if (!p.naechste || k.start < p.naechste.start) {
          p.naechste = k;
          if (p.status === "frei") { p.status = "reserviert"; p.kampagne = k; }
        }
      });
    });
    return plaetze;
  }

  /* Taxis, die in zwei Kampagnen mit überschneidender Laufzeit stecken. */
  function konflikte(kampagnen) {
    const ks = (kampagnen || []).filter((k) => !k.storniert);
    const liste = [];
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        if (!ueberschneidet(ks[i], ks[j])) continue;
        const b = new Set(ks[j].taxis || []);
        const doppelt = (ks[i].taxis || []).filter((t) => b.has(t));
        if (doppelt.length) liste.push({ a: ks[i], b: ks[j], taxis: doppelt });
      }
    }
    return liste;
  }

  /* Freie Taxis für einen neuen Zeitraum vorschlagen (niedrigste Nummern zuerst). */
  function freieTaxis(kampagnen, start, ende, anzahl, ohneId, max) {
    const belegt = new Set();
    (kampagnen || []).forEach((k) => {
      if (k.storniert || k.id === ohneId) return;
      if (ueberschneidet(k, { start, ende })) (k.taxis || []).forEach((t) => belegt.add(t));
    });
    const frei = [];
    for (let nr = 1; nr <= (max || ANZAHL_TAXIS) && frei.length < anzahl; nr++) if (!belegt.has(nr)) frei.push(nr);
    return frei;
  }

  const UST = 0.2;
  // Preisstufe: ab `preis2Ab` gilt `preis2` (z. B. 200 € im ersten halben Jahr, danach 400 €).
  const hatStufe = (k) => !!(k.preis2Ab && k.preis2 != null && k.preis2 !== "");
  const preisAm = (k, datum) => (hatStufe(k) && datum && datum >= k.preis2Ab ? Number(k.preis2) || 0 : Number(k.preis) || 0);
  const monatsBetrag = (k, datum) => (k.taxis || []).length * preisAm(k, datum);
  // Ausgaben pro Taxi und Monat werden brutto erfasst (z. B. Zahlung an den Fahrzeughalter).
  const monatsAusgabe = (k) => (k.taxis || []).length * (Number(k.ausgabe) || 0);
  const netto = (brutto) => brutto / (1 + UST);
  const runde2 = (n) => Math.round(n * 100) / 100;

  /* Kennzahlen am Stichtag. */
  function kennzahlen(kampagnen, stichtag, anzahl) {
    const n = anzahl || ANZAHL_TAXIS;
    const p = belegung(kampagnen, stichtag, n);
    const aktiv = p.filter((x) => x.status === "aktiv").length;
    const reserviert = p.filter((x) => x.status === "reserviert").length;
    const laufend = (kampagnen || []).filter((k) => status(k, stichtag) === "aktiv");
    const umsatz = laufend.reduce((s, k) => s + monatsBetrag(k, stichtag), 0);
    const ausgaben = laufend.reduce((s, k) => s + monatsAusgabe(k), 0);
    return {
      gesamt: n, aktiv, reserviert, frei: n - aktiv - reserviert,
      auslastung: Math.round((aktiv / n) * 1000) / 10,
      umsatzMonat: umsatz,
      ausgabenMonat: ausgaben, // brutto
      ausgabenNetto: runde2(netto(ausgaben)),
      ertragMonat: runde2(umsatz - netto(ausgaben)), // Miete netto minus Ausgaben netto
      umsatzVoll: n * 499, // Vergleich: alle Taxis zum Listenpreis Teilfolierung
    };
  }

  /* Miete netto, Ausgaben brutto und Taxi-Monate einer Kampagne im Zeitraum von..bis (ein Kalendermonat), anteilig nach Tagen. */
  function imMonat(k, von, bis) {
    const leer = { miete: 0, ausgaben: 0, taxis: 0 };
    if (k.storniert || !ueberschneidet(k, { start: von, ende: bis })) return leer;
    const tageImMonat = tage(von, bis) + 1;
    const a = k.start && k.start > von ? k.start : von;
    const e = k.ende && k.ende < bis ? k.ende : bis;
    const anteil = (tage(a, e) + 1) / tageImMonat;
    let miete;
    if (hatStufe(k) && k.preis2Ab > a && k.preis2Ab <= e) {
      // Preiswechsel mitten im Monat: Tage vor und ab dem Wechsel getrennt rechnen
      miete = (monatsBetrag(k, a) * tage(a, k.preis2Ab) + monatsBetrag(k, k.preis2Ab) * (tage(k.preis2Ab, e) + 1)) / tageImMonat;
    } else miete = monatsBetrag(k, a) * anteil;
    return { miete, ausgaben: monatsAusgabe(k) * anteil, taxis: (k.taxis || []).length * anteil };
  }

  /* Umsatz je Monat (Miete), ab dem Monat des Stichtags. Ein Vertrag zählt anteilig nach Tagen. */
  function umsatzVorschau(kampagnen, stichtag, monate) {
    const out = [];
    for (let i = 0; i < (monate || 12); i++) {
      const von = monatsErster(stichtag, i);
      const bis = monatsLetzter(von);
      let summe = 0;
      let kosten = 0;
      let taxis = 0;
      (kampagnen || []).forEach((k) => {
        const w = imMonat(k, von, bis);
        summe += w.miete;
        kosten += w.ausgaben;
        taxis += w.taxis;
      });
      out.push({ monat: von.slice(0, 7), umsatz: Math.round(summe), ausgaben: Math.round(kosten), ertrag: Math.round(summe - netto(kosten)), taxis: Math.round(taxis) });
    }
    return out;
  }

  /* Gewinn und Verlust einer Kampagne im Kalenderjahr: Miete netto minus Ausgaben netto (Jänner bis Dezember). */
  function jahresErgebnis(k, jahr) {
    let miete = 0;
    let ausgaben = 0;
    for (let i = 0; i < 12; i++) {
      const von = monatsErster(jahr + "-01-01", i);
      const w = imMonat(k, von, monatsLetzter(von));
      miete += w.miete;
      ausgaben += w.ausgaben;
    }
    return { jahr: Number(jahr), miete: runde2(miete), ausgaben: runde2(ausgaben), ausgabenNetto: runde2(netto(ausgaben)), ergebnis: runde2(miete - netto(ausgaben)) };
  }

  /* Verträge, die in den nächsten `tageVoraus` Tagen enden: Kunde wegen Verlängerung anrufen. */
  function auslaufend(kampagnen, stichtag, tageVoraus) {
    const grenze = plusTage(stichtag, tageVoraus == null ? 60 : tageVoraus);
    return (kampagnen || [])
      .filter((k) => !k.storniert && k.ende && k.ende >= stichtag && k.ende <= grenze)
      .map((k) => ({ kampagne: k, tage: tage(stichtag, k.ende) }))
      .sort((a, b) => a.tage - b.tage);
  }

  /* Termine bei Folienprofis: Folierung vor Start, Demontage nach Ende (oder eigene Termine). */
  function termine(kampagnen, stichtag, tageVoraus) {
    const grenze = tageVoraus == null ? null : plusTage(stichtag, tageVoraus);
    const liste = [];
    (kampagnen || []).forEach((k) => {
      if (k.storniert) return;
      const n = (k.taxis || []).length;
      const fol = k.folierung || (k.start ? plusTage(k.start, -2) : "");
      const dem = k.demontage || (k.ende ? plusTage(k.ende, 1) : "");
      if (fol) liste.push({ datum: fol, art: "Folierung", kampagne: k, taxis: n, geplant: !!k.folierung });
      if (dem) liste.push({ datum: dem, art: "Demontage", kampagne: k, taxis: n, geplant: !!k.demontage });
    });
    return liste
      .filter((t) => t.datum >= stichtag && (!grenze || t.datum <= grenze))
      .sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  }

  /* Fehlende Angaben, die man nachtragen sollte. */
  function luecken(k) {
    const l = [];
    if (!k.kunde) l.push("Kunde");
    if (!(k.taxis || []).length) l.push("Taxis");
    if (!k.start) l.push("Start");
    if (!k.ende) l.push("Ende");
    if (!Number(k.preis)) l.push("Preis");
    return l;
  }

  /* Verrechnete Rechnungen einer Kampagne (oder aller, wenn kampagneId leer) in einem Kalenderjahr, nach Rechnungsdatum. */
  function rechnungenSumme(rechnungen, kampagneId, jahr) {
    const liste = (rechnungen || []).filter((r) => !r.storniert && (!kampagneId || r.kampagne === kampagneId) && String(r.datum || "").slice(0, 4) === String(jahr));
    const netto = liste.reduce((s, r) => s + (Number(r.netto) || 0), 0);
    const offen = liste.filter((r) => r.status === "offen").reduce((s, r) => s + (Number(r.netto) || 0) * (1 + UST), 0);
    return { anzahl: liste.length, netto: runde2(netto), brutto: runde2(netto * (1 + UST)), offenBrutto: runde2(offen) };
  }

  /* Eingangsrechnung (Ausgabe): Betrag netto (Feld netto) oder brutto mit USt-Satz in Prozent (z. B. 20, 10, 0). */
  const ausgabeNetto = (a) => (a.netto != null && a.netto !== "" ? runde2(Number(a.netto) || 0) : ausgabeAusBrutto(a));
  const ausgabeAusBrutto = (a) => runde2((Number(a.brutto) || 0) / (1 + (Number(a.ust ?? 20) || 0) / 100));

  /* Kassabuch eines Jahres: Einnahmen (verschickte Rechnungen, netto) und Ausgaben (Eingangsrechnungen, netto),
     nach Datum sortiert, mit laufendem Stand. Ausgaben ohne Datum zählen nur, wenn ihr Jahr bekannt ist (Feld jahr), und stehen am Anfang. */
  function buchungen(rechnungen, ausgaben, jahr) {
    const j = String(jahr);
    const ein = (rechnungen || []).filter((r) => !r.storniert && String(r.datum || "").slice(0, 4) === j)
      .map((r) => ({ art: "einnahme", datum: r.datum, netto: Number(r.netto) || 0, quelle: r }));
    const aus = (ausgaben || []).filter((a) => (a.datum ? String(a.datum).slice(0, 4) === j : String(a.jahr || "") === j))
      .map((a) => ({ art: "ausgabe", datum: a.datum || "", netto: runde2(ausgabeNetto(a)), quelle: a }));
    const liste = ein.concat(aus).sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.art === b.art ? 0 : a.art === "einnahme" ? -1 : 1));
    let stand = 0;
    liste.forEach((b) => { stand = runde2(stand + (b.art === "einnahme" ? b.netto : -b.netto)); b.stand = stand; });
    const einnahmen = runde2(ein.reduce((s, b) => s + b.netto, 0));
    const ausgabenSumme = runde2(aus.reduce((s, b) => s + b.netto, 0));
    return { liste, einnahmen, ausgaben: ausgabenSumme, stand: runde2(einnahmen - ausgabenSumme) };
  }

  /* Gesamtstand über alle Jahre: alle Rechnungen, alle Ausgaben (auch ohne Datum), alle Fahrzeughalter laut Kampagnen. */
  function gesamtStand(kampagnen, rechnungen, ausgaben) {
    const einnahmen = (rechnungen || []).filter((r) => !r.storniert).reduce((s, r) => s + (Number(r.netto) || 0), 0);
    const kosten = (ausgaben || []).reduce((s, a) => s + ausgabeNetto(a), 0);
    const halter = halterGesamt(kampagnen || []);
    return { einnahmen: runde2(einnahmen), kosten: runde2(kosten), halter: runde2(halter), ergebnis: runde2(einnahmen - kosten - halter) };
  }
  function halterGesamt(ks) {
    let halter = 0;
    ks.forEach((k) => {
      if (!k.start) return;
      const bis = Number((k.ende || k.start).slice(0, 4));
      for (let j = Number(k.start.slice(0, 4)); j <= bis; j++) halter += jahresErgebnis(k, String(j)).ausgabenNetto;
    });
    return halter;
  }

  /* Ergebnis eines Projekts über alle Jahre: Einnahmen der zugehörigen Kampagnen (Rechnungen), Kosten (Ausgaben mit
     diesem Projekt) und Zahlungen an Fahrzeughalter laut Kampagnen, alles netto. */
  function projektStand(kampagnen, rechnungen, ausgaben, projekt) {
    const ks = (kampagnen || []).filter((k) => k.projekt === projekt);
    const ids = new Set(ks.map((k) => k.id));
    const einnahmen = (rechnungen || []).filter((r) => !r.storniert && ids.has(r.kampagne)).reduce((s, r) => s + (Number(r.netto) || 0), 0);
    const kosten = (ausgaben || []).filter((a) => a.projekt === projekt).reduce((s, a) => s + ausgabeNetto(a), 0);
    const halter = halterGesamt(ks);
    return { einnahmen: runde2(einnahmen), kosten: runde2(kosten), halter: runde2(halter), ergebnis: runde2(einnahmen - kosten - halter) };
  }

  function csvZelle(v) {
    const s = v == null ? "" : String(v);
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /* CSV für Excel: eine Zeile pro Kampagne. */
  function toCsv(kampagnen, stichtag) {
    const kopf = ["Kunde", "Werbeform", "Status", "Anzahl Taxis", "Taxi-Nummern", "Start", "Ende", "Preis/Taxi/Monat netto", "Preis ab Stufe netto", "Preisstufe ab", "Monatsbetrag netto (Stichtag)", "Ausgaben/Taxi/Monat brutto", "Ausgaben/Monat brutto", "Ertrag/Monat netto", "Gewinn/Verlust " + stichtag.slice(0, 4) + " netto", "Folierung", "Demontage", "Notiz"];
    const rows = (kampagnen || []).map((k) => [k.kunde, k.werbeform === "voll" ? "Vollfolierung" : "Teilfolierung", status(k, stichtag), (k.taxis || []).length, formatTaxis(k.taxis), k.start, k.ende, k.preis, hatStufe(k) ? k.preis2 : "", hatStufe(k) ? k.preis2Ab : "", monatsBetrag(k, stichtag), Number(k.ausgabe) || 0, monatsAusgabe(k), runde2(monatsBetrag(k, stichtag) - netto(monatsAusgabe(k))), jahresErgebnis(k, stichtag.slice(0, 4)).ergebnis, k.folierung, k.demontage, k.notiz]);
    return "﻿" + [kopf, ...rows].map((r) => r.map(csvZelle).join(";")).join("\r\n");
  }

  return {
    ANZAHL_TAXIS, parseTaxis, formatTaxis, status, ueberschneidet, belegung, konflikte, freieTaxis,
    kennzahlen, umsatzVorschau, auslaufend, termine, jahresErgebnis, rechnungenSumme, ausgabeNetto, buchungen, projektStand, gesamtStand, luecken, preisAm, hatStufe, monatsBetrag, monatsAusgabe, netto, toCsv, tage, plusTage, UST,
  };
});
