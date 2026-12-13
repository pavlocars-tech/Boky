const test = require("node:test");
const assert = require("node:assert");
const A = require("../js/angebot-core.js");

test("Paketwahl nach Anzahl und Laufzeit", () => {
  assert.strictEqual(A.waehlePaket(3, 6, false, "teil").id, "graetzl");
  assert.strictEqual(A.waehlePaket(10, 12, false, "teil").id, "praesenz");
  assert.strictEqual(A.waehlePaket(25, 12, false, "teil").id, "flotte");
  // 15 Taxis, aber nur 6 Monate: kein Rabatt, Tipp auf 12 Monate
  const w = A.waehlePaket(15, 6, false, "teil");
  assert.strictEqual(w.id, "graetzl");
  assert.ok(w.hinweise.some((h) => h.includes("Wien-Präsenz")));
  assert.ok(A.waehlePaket(2, 6, false, "teil").fehler.length);
  assert.ok(A.waehlePaket(3, 3, false, "teil").fehler.length);
  assert.ok(A.waehlePaket(4, 1, true, "teil").fehler.length);
  assert.deepStrictEqual(A.waehlePaket(5, 1, true, "teil").fehler, []);
});

test("Rechenbeispiele aus der Preisliste", () => {
  const g = A.berechne({ werbeform: "teil", taxis: 3, monate: 6, demontage: false });
  assert.strictEqual(g.miete, 8982);
  assert.strictEqual(g.mieteProMonat, 1497);
  const p = A.berechne({ werbeform: "teil", taxis: 10, monate: 12 });
  assert.strictEqual(p.paket.name, "Wien-Präsenz");
  assert.strictEqual(p.miete, 53880);
  const f = A.berechne({ werbeform: "voll", taxis: 25, monate: 12 });
  assert.strictEqual(f.mieteProMonat, 14975);
  const e = A.berechne({ werbeform: "teil", taxis: 5, monate: 1, event: true });
  assert.strictEqual(e.miete, 2995);
  assert.strictEqual(e.ersparnis, 0);
});

test("Produktion, USt und Brutto", () => {
  const r = A.berechne({ werbeform: "teil", taxis: 3, monate: 6, ausfuehrung: 0, demontage: true, gestaltung: 300 });
  // 3 × 500 Folierung + 3 × 150 Demontage + 300 Gestaltung
  assert.strictEqual(r.produktion, 2250);
  assert.strictEqual(r.netto, 8982 + 2250);
  assert.strictEqual(r.ust, 2246.4);
  assert.strictEqual(r.brutto, 13478.4);
  const eigen = A.berechne({ werbeform: "voll", taxis: 3, monate: 6, folierungProTaxi: 1400, demontage: false });
  assert.strictEqual(eigen.produktion, 4200);
});

test("Pilotkunde: 20 % im ersten Jahr, nicht kumuliert, nicht bei Events", () => {
  const r = A.berechne({ werbeform: "teil", taxis: 3, monate: 18, pilot: true });
  assert.strictEqual(r.zeilen[0].einzel, 399);
  assert.strictEqual(r.zeilen[0].menge, 36);
  assert.strictEqual(r.zeilen[1].einzel, 499); // ab Monat 13 Paketpreis
  assert.strictEqual(r.miete, 36 * 399 + 18 * 499);
  const flotte = A.berechne({ werbeform: "voll", taxis: 30, monate: 12, pilot: true });
  assert.strictEqual(flotte.preisProTaxi, 599);
  const ev = A.berechne({ werbeform: "teil", taxis: 5, monate: 1, event: true, pilot: true });
  assert.ok(ev.fehler.some((f) => f.includes("Event")));
  assert.strictEqual(ev.preisProTaxi, 599);
});

test("Vorlauf mindestens 3 Wochen", () => {
  const knapp = A.berechne({ taxis: 5, monate: 1, event: true, heute: "2026-12-13", start: "2026-12-28" });
  assert.ok(knapp.fehler.some((f) => f.includes("Vorlauf")));
  const ok = A.berechne({ taxis: 5, monate: 1, event: true, heute: "2026-12-13", start: "2027-01-22" });
  assert.ok(!ok.fehler.some((f) => f.includes("Vorlauf")));
});

test("Reichweite und Preis pro 1.000 Kontakte", () => {
  const r = A.berechne({ werbeform: "teil", taxis: 3, monate: 6 });
  assert.strictEqual(r.reichweite.km, 180000);
  assert.strictEqual(r.reichweite.kontakte, 5400000);
  assert.strictEqual(r.reichweite.tkp, 1.66);
});

test("Angebotstext für die E-Mail", () => {
  const r = A.berechne({ werbeform: "teil", taxis: 10, monate: 12 });
  const t = A.angebotText(r, { firma: "Prater Immobilien", ansprechpartner: "Frau Maier" }, null, { nummer: "TA-2026-001", gueltigBis: "27.12.2026", aufteilen: true });
  assert.match(t.betreff, /TA-2026-001: Prater Immobilien/);
  assert.match(t.text, /^Guten Tag Frau Maier,/);
  assert.match(t.text, /Paket Wien-Präsenz/);
  assert.match(t.text, /pro Monat/);
  assert.match(t.text, /gilt bis 27\.12\.2026/);
  assert.ok(!/\n\n\n/.test(t.text));
});
