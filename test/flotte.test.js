const test = require("node:test");
const assert = require("node:assert");
const F = require("../js/flotte-core.js");

const K = [
  { id: "a", kunde: "Kunde A", taxis: [1, 2, 3, 4, 5], preis: 400, start: "2026-01-01", ende: "2026-12-31" },
  { id: "b", kunde: "Kunde B", taxis: [6, 7, 8, 9, 10], preis: 499, start: "2027-01-15", ende: "2027-06-30" },
  { id: "c", kunde: "Kunde C", taxis: [11, 12], preis: 749, start: "2025-01-01", ende: "2025-12-31" },
];

test("Taxi-Nummern lesen und schreiben", () => {
  assert.deepStrictEqual(F.parseTaxis("1-3, 5; 7–8").taxis, [1, 2, 3, 5, 7, 8]);
  assert.deepStrictEqual(F.parseTaxis("3 1 2 2").taxis, [1, 2, 3]);
  assert.deepStrictEqual(F.parseTaxis("0, 401, x, 5-3").fehler, ["0", "401", "x", "5-3"]);
  assert.strictEqual(F.formatTaxis([1, 2, 3, 5, 7, 8]), "1-3, 5, 7-8");
});

test("Status und Belegung am Stichtag", () => {
  assert.strictEqual(F.status(K[0], "2026-12-13"), "aktiv");
  assert.strictEqual(F.status(K[1], "2026-12-13"), "reserviert");
  assert.strictEqual(F.status(K[2], "2026-12-13"), "beendet");
  assert.strictEqual(F.status({}, "2026-12-13"), "aktiv"); // ohne Daten: laufend
  const b = F.belegung(K, "2026-12-13");
  assert.strictEqual(b.length, 400);
  assert.strictEqual(b[0].status, "aktiv");
  assert.strictEqual(b[5].status, "reserviert");
  assert.strictEqual(b[10].status, "frei");
});

test("Kennzahlen", () => {
  const z = F.kennzahlen(K, "2026-12-13");
  assert.strictEqual(z.aktiv, 5);
  assert.strictEqual(z.reserviert, 5);
  assert.strictEqual(z.frei, 390);
  assert.strictEqual(z.auslastung, 1.3);
  assert.strictEqual(z.umsatzMonat, 2000);
});

test("Konflikte und freie Taxis", () => {
  const mit = K.concat([{ id: "d", kunde: "D", taxis: [5, 6], preis: 499, start: "2026-12-01", ende: "2027-02-28" }]);
  const k = F.konflikte(mit);
  assert.strictEqual(k.length, 2);
  assert.deepStrictEqual(k.map((x) => x.taxis), [[5], [6]]);
  assert.deepStrictEqual(F.freieTaxis(K, "2027-02-01", "2027-03-31", 3), [1, 2, 3]);
  assert.deepStrictEqual(F.freieTaxis(K, "2026-12-01", "2027-03-31", 3), [11, 12, 13]);
});

test("Umsatz je Monat, anteilig", () => {
  const u = F.umsatzVorschau(K, "2026-12-13", 3);
  assert.deepStrictEqual(u.map((m) => m.monat), ["2026-12", "2027-01", "2027-02"]);
  assert.strictEqual(u[0].umsatz, 2000);
  // Jänner: B ab 15. → 17/31 von 5 × 499
  assert.strictEqual(u[1].umsatz, Math.round(5 * 499 * 17 / 31));
  assert.strictEqual(u[2].umsatz, 2495);
});

test("Auslaufende Verträge und Termine", () => {
  const a = F.auslaufend(K, "2026-12-13", 60);
  assert.strictEqual(a.length, 1);
  assert.strictEqual(a[0].tage, 18);
  const t = F.termine(K, "2026-12-13");
  assert.deepStrictEqual(t.map((x) => [x.datum, x.art, x.kampagne.id]), [
    ["2027-01-01", "Demontage", "a"],
    ["2027-01-13", "Folierung", "b"],
    ["2027-07-01", "Demontage", "b"],
  ]);
});

test("Lücken und CSV", () => {
  assert.deepStrictEqual(F.luecken({ kunde: "X", taxis: [1] }), ["Start", "Ende", "Preis"]);
  const csv = F.toCsv(K, "2026-12-13");
  assert.ok(csv.startsWith("﻿Kunde;"));
  assert.match(csv, /Kunde A;Teilfolierung;aktiv;5;1-5;2026-01-01;2026-12-31;400;;;2000;0;0;2000/);
});

test("Ausgaben brutto pro Taxi, Ertrag netto", () => {
  const ks = [{ id: "p", kunde: "Pangea", taxis: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], preis: 400, ausgabe: 200 }];
  assert.strictEqual(F.monatsAusgabe(ks[0]), 2000);
  const z = F.kennzahlen(ks, "2026-12-13");
  assert.strictEqual(z.umsatzMonat, 4000);
  assert.strictEqual(z.ausgabenMonat, 2000);
  assert.strictEqual(z.ausgabenNetto, 1666.67);
  assert.strictEqual(z.ertragMonat, 2333.33);
  const u = F.umsatzVorschau(ks, "2026-12-13", 1)[0];
  assert.deepStrictEqual([u.umsatz, u.ausgaben, u.ertrag], [4000, 2000, 2333]);
  assert.match(F.toCsv(ks, "2026-12-13"), /;400;;;4000;200;2000;2333\.33;/);
});

test("Preisstufe: Maxim 200 € bis 05.03.2027, danach 400 €", () => {
  const k = { id: "m", kunde: "Maxim", taxis: [1, 2, 3, 4, 5], preis: 200, preis2: 400, preis2Ab: "2027-03-06", start: "2026-09-05", ende: "2028-03-05" };
  assert.equal(F.kennzahlen([k], "2026-12-13").umsatzMonat, 1000);
  assert.equal(F.kennzahlen([k], "2027-03-06").umsatzMonat, 2000);
  const v = F.umsatzVorschau([k], "2027-02-01", 3);
  assert.equal(v[0].umsatz, 1000); // Februar
  assert.equal(v[1].umsatz, Math.round((5 * 200 * 5 + 5 * 400 * 26) / 31)); // März: 5 Tage alt, 26 Tage neu
  assert.equal(v[2].umsatz, 2000); // April
  assert.equal(F.monatsBetrag({ taxis: [1], preis: 300 }, "2027-01-01"), 300); // ohne Stufe
});

test("Gewinn und Verlust im Kalenderjahr", () => {
  const maxim = { id: "m", taxis: [1, 2, 3, 4, 5], preis: 200, preis2: 400, preis2Ab: "2027-03-06", start: "2026-09-05", ende: "2028-03-05" };
  const g26 = F.jahresErgebnis(maxim, "2026");
  // September anteilig (26 von 30 Tagen), Oktober bis Dezember voll: 1000 € pro Monat
  assert.equal(g26.miete, Math.round((1000 * 26 / 30 + 3000) * 100) / 100);
  assert.equal(g26.ergebnis, g26.miete);
  const g27 = F.jahresErgebnis(maxim, "2027");
  assert.equal(g27.miete, Math.round((2000 + (1000 * 5 + 2000 * 26) / 31 + 9 * 2000) * 100) / 100);
  // Verlust, wenn die Ausgaben höher sind als die Miete
  const v = F.jahresErgebnis({ taxis: [1], preis: 100, ausgabe: 240, start: "2026-01-01", ende: "2026-12-31" }, "2026");
  assert.equal(v.ergebnis, 1200 - 2400);
  assert.equal(F.jahresErgebnis({ taxis: [1], preis: 100, storniert: true }, "2026").ergebnis, 0);
});

test("Rechnungen pro Kampagne und Jahr", () => {
  const rs = [
    { nr: "A1", datum: "2026-05-27", kampagne: "m", netto: 2500, status: "bezahlt" },
    { nr: "A2", datum: "2026-11-09", kampagne: "m", netto: 1000, status: "offen" },
    { nr: "A3", datum: "2025-12-01", kampagne: "m", netto: 999 },
    { nr: "A4", datum: "2026-06-01", kampagne: "x", netto: 300 },
    { nr: "A5", datum: "2026-06-01", kampagne: "m", netto: 777, storniert: true },
  ];
  assert.deepEqual(F.rechnungenSumme(rs, "m", 2026), { anzahl: 2, netto: 3500, brutto: 4200, offenBrutto: 1200 });
  assert.equal(F.rechnungenSumme(rs, "", "2026").netto, 3800);
});

test("Kassabuch: Einnahmen, Ausgaben und laufender Stand", () => {
  const rs = [{ nr: "R1", datum: "2026-05-01", netto: 3000 }, { nr: "R2", datum: "2026-07-01", netto: 1000 }, { nr: "R0", datum: "2025-12-01", netto: 50 }];
  const as = [
    { lieferant: "ETAS", datum: "2026-06-01", brutto: 1200, ust: 20 },
    { lieferant: "Max", datum: "", brutto: 9000, ust: 0 },
    { lieferant: "Alt", datum: "2025-01-01", brutto: 120 },
  ];
  const k = F.buchungen(rs, as, 2026);
  assert.equal(k.einnahmen, 4000);
  assert.equal(k.ausgaben, 1000); // Max ohne Datum und Jahr zählt in keinem Jahr
  assert.equal(k.stand, 3000);
  assert.deepEqual(k.liste.map((b) => b.stand), [3000, 2000, 3000]);
  assert.deepEqual(F.gesamtStand([], rs, as), { einnahmen: 4050, kosten: 10100, halter: 0, ergebnis: -6050 });
  assert.equal(F.ausgabeNetto({ brutto: 110, ust: 10 }), 100);
});

test("Projekt: Einnahmen, Kosten und Fahrzeughalter über alle Jahre", () => {
  const ks = [{ id: "t", projekt: "Mirage", taxis: [1, 2], preis: 300, ausgabe: 240, start: "2026-01-01", ende: "2026-12-31" }, { id: "x", taxis: [3], preis: 100 }];
  const rs = [{ kampagne: "t", datum: "2026-05-01", netto: 600 }, { kampagne: "x", datum: "2026-05-01", netto: 100 }];
  const as = [{ projekt: "Mirage", datum: "2025-04-28", brutto: 120 }, { projekt: "Mirage", jahr: 2026, brutto: 240 }, { datum: "2026-01-01", brutto: 1200 }];
  assert.deepEqual(F.projektStand(ks, rs, as, "Mirage"), { einnahmen: 600, kosten: 300, halter: 4800, ergebnis: -4500 });
  // Ausgabe mit Jahr, aber ohne Datum: nur in diesem Jahr
  assert.equal(F.buchungen([], as, 2026).ausgaben, 1200);
  assert.equal(F.buchungen([], as, 2025).ausgaben, 100);
});

test("Ausgabe netto erfasst", () => {
  assert.equal(F.ausgabeNetto({ netto: 3024, ust: 20 }), 3024);
  assert.equal(F.buchungen([], [{ jahr: 2026, netto: 950.4 }], 2026).ausgaben, 950.4);
});
