const test = require("node:test");
const assert = require("node:assert");
const C = require("../js/core.js");
const fixture = require("./fixture.json");

test("Bezirk aus PLZ", () => {
  assert.strictEqual(C.bezirkAusPlz("1010"), "Innere Stadt");
  assert.strictEqual(C.bezirkAusPlz("1150"), "Rudolfsheim-Fünfhaus");
  assert.strictEqual(C.bezirkAusPlz("1230"), "Liesing");
  assert.strictEqual(C.bezirkAusPlz("1240"), null);
  assert.strictEqual(C.bezirkAusPlz("4020"), null);
});

test("Abfrage für Bezirke und ganz Wien", () => {
  const q = C.buildQuery(["immobilien", "gastro"], ["Leopoldstadt", "Landstraße"]);
  assert.match(q, /\^\(Leopoldstadt\|Landstraße\)\$/);
  assert.match(q, /foreach\.bezirke->\.b\(/);
  assert.match(q, /nwr\["office"~"\^\(estate_agent\)\$"\]\["name"\]\(area\.a\)/);
  assert.match(q, /nwr\["amenity"~"\^\(restaurant\|cafe\|fast_food\)\$"\]/);
  const alle = C.buildQuery(["auto"], C.BEZIRKE);
  assert.match(alle, /\["admin_level"="9"\]->\.bezirke;/);
  assert.throws(() => C.buildQuery([], ["Leopoldstadt"]));
});

test("Ergebnisse auswerten, bewerten, Duplikate entfernen", () => {
  const leads = C.parseErgebnisse(fixture, ["Leopoldstadt", "Landstraße"]);
  assert.deepStrictEqual(leads.map((l) => l.name), ["Prater Immobilien", "Club Nacht", "Burger King"]);
  const immo = leads[0];
  assert.strictEqual(immo.bezirk, "Leopoldstadt");
  assert.strictEqual(immo.website, "https://prater-immo.at");
  assert.strictEqual(immo.score, 82);
  assert.deepStrictEqual(immo.werbeform, ["Vollfolierung", "Teilfolierung"]);
  const club = leads[1];
  assert.strictEqual(club.bezirk, "Landstraße"); // ohne PLZ, aus dem Bezirk der Abfrage
  assert.ok(club.gruende.some((g) => g.includes("Spät geöffnet")));
  const bk = leads[2];
  assert.ok(bk.kette);
  assert.strictEqual(bk.lat, 48.21);
});

test("Anschreiben und CSV", () => {
  const [immo] = C.parseErgebnisse(fixture, []);
  const a = C.anschreiben(immo);
  assert.match(a.betreff, /Prater Immobilien/);
  assert.match(a.text, /Vollfolierung/);
  assert.match(a.text, /office@taxiads\.at/);
  assert.doesNotMatch(a.text, /\n\n\n/);
  assert.match(a.text, /ab 499 € pro Taxi und Monat/);
  assert.match(a.text, /ab 749 €/);
  assert.match(a.text, /ersten 5 Wiener Betriebe/);
  assert.doesNotMatch(a.text, /Screen/);
  const csv = C.toCsv([immo], { [immo.id]: { status: "Kontaktiert", notiz: 'sagt "später"; Jänner' } });
  assert.ok(csv.startsWith("﻿Score;Name"));
  assert.match(csv, /Kontaktiert;"sagt ""später""; Jänner"/);
});

test("Keine Branche empfiehlt Screens (pausiert)", () => {
  for (const b of C.BRANCHEN) {
    assert.ok(b.werbeform.length > 0, b.id);
    for (const w of b.werbeform) assert.ok(C.WERBEFORMEN[w], `${b.id}: ${w}`);
    assert.doesNotMatch(b.argument, /Screen/i, b.id);
  }
});

test("Anschreiben ohne Pilotangebot", () => {
  const [immo] = C.parseErgebnisse(fixture, []);
  C.ANGEBOT.pilotAktiv = false;
  try {
    const a = C.anschreiben(immo);
    assert.doesNotMatch(a.text, /Rabatt/);
    assert.match(a.text, /ab 499 €/);
  } finally {
    C.ANGEBOT.pilotAktiv = true;
  }
});

test("Dream 100: Kontaktplan, Fälligkeit, Wochenende und Pause", () => {
  const [immo] = C.parseErgebnisse(fixture, []);
  assert.strictEqual(C.KONTAKTPLAN.length, 8);
  assert.strictEqual(C.arbeitstag("2026-12-19"), "2026-12-21"); // Samstag -> Montag
  assert.strictEqual(C.arbeitstag("2026-12-27"), "2027-01-07"); // Weihnachtspause
  let e = C.dreamEintrag(immo, "2026-12-14");
  assert.strictEqual(e.lead.name, "Prater Immobilien");
  let s = C.naechsterSchritt(e, "Neu", "2026-12-14");
  assert.strictEqual(s.nr, 1);
  assert.strictEqual(s.art, "E-Mail");
  assert.ok(s.heuteFaellig);
  e = C.kontaktErfassen(e, "2026-12-14", "E-Mail");
  s = C.naechsterSchritt(e, "Kontaktiert", "2026-12-15");
  assert.strictEqual(s.nr, 2);
  assert.strictEqual(s.faellig, "2026-12-16"); // 2 Tage nach dem letzten Kontakt
  assert.ok(!s.ueberfaellig);
  assert.ok(C.naechsterSchritt(e, "Kontaktiert", "2026-12-17").ueberfaellig);
  e = C.kontaktErfassen(e, "2026-12-21", "Anruf");
  s = C.naechsterSchritt(e, "Interessiert", "2026-12-21");
  assert.strictEqual(s.nr, 3);
  assert.strictEqual(s.faellig, "2027-01-07"); // 28.12. liegt in der Pause
  // manuell gesetzter Termin gilt, bis der nächste Kontakt erledigt ist
  e.naechsterManuell = "2027-02-01";
  assert.strictEqual(C.naechsterSchritt(e, "Interessiert", "2026-12-21").faellig, "2027-02-01");
  e = C.kontaktErfassen(e, "2027-01-07", "E-Mail");
  assert.strictEqual(e.naechsterManuell, "");
  assert.strictEqual(e.kontakte.length, 3);
});

test("Dream 100: nach dem Plan, Kunde, kein Interesse, Übersicht, CSV", () => {
  const [immo] = C.parseErgebnisse(fixture, []);
  let e = C.dreamEintrag(immo, "2027-01-11");
  C.KONTAKTPLAN.forEach((p) => { e = C.kontaktErfassen(e, C.plusTage("2027-01-11", p.tag), p.art); });
  const s = C.naechsterSchritt(e, "Kontaktiert", "2027-03-08");
  assert.strictEqual(s.nr, null);
  assert.match(s.was, /Lebenszeichen/);
  assert.match(C.naechsterSchritt(e, "Kunde", "2027-03-08").was, /Empfehlungen|Firmen fragen/);
  assert.strictEqual(C.naechsterSchritt(e, "Kein Interesse", "2027-03-08"), null);
  const neu = C.dreamEintrag(immo, "2027-01-11");
  const dream = { [immo.id]: neu };
  const u = C.dreamUebersicht(dream, {}, "2027-01-12");
  assert.deepStrictEqual(u, { anzahl: 1, frei: 99, faellig: 0, ueberfaellig: 1 });
  const csv = C.toCsv([immo], {}, dream, "2027-01-12");
  assert.match(csv, /;Dream 100;Kontakte;Nächster Kontakt;Nächster Schritt/);
  assert.match(csv, /;ja;0;2027-01-11;E-Mail: /);
  assert.doesNotMatch(C.toCsv([immo], {}), /Dream 100/);
});

test("Mitarbeiter-Liste als Excel und Aufteilen", () => {
  const X = require("../js/xlsx.js");
  const leads = C.parseErgebnisse(fixture, []);
  const teile = C.aufteilen(leads, ["Anna", "Ben"]);
  assert.deepStrictEqual(teile.Anna.map((l) => l.name), ["Prater Immobilien", "Burger King"]);
  assert.deepStrictEqual(teile.Ben.map((l) => l.name), ["Club Nacht"]);
  assert.strictEqual(C.aufteilen(leads, ["Anna", "Ben"], 1).Anna.length, 1);
  assert.strictEqual(C.aufteilen(leads, ["Anna", "Ben"], 1).Ben.length, 1);
  const mappe = C.mitarbeiterMappe(leads, { [leads[0].id]: { status: "Interessiert", notiz: "Chef: Hr. Maier" } }, { mitarbeiter: "Anna", heute: "2026-12-14", bis: "2026-12-18" });
  const zeile = mappe.sheets[0].rows[0];
  assert.strictEqual(zeile[2], "Prater Immobilien");
  assert.strictEqual(zeile[10], "Anna");
  assert.strictEqual(zeile[11], "Interessiert");
  assert.strictEqual(zeile[14], "Chef: Hr. Maier");
  assert.strictEqual(zeile[16], leads[0].id);
  assert.match(mappe.sheets[1].rows[1][0], /bis 18\.12\.2026/);
  const bytes = X.build(mappe);
  assert.strictEqual(bytes[0], 0x50); // "PK"
  assert.strictEqual(bytes[1], 0x4b);
  assert.strictEqual(X.spalte(0), "A");
  assert.strictEqual(X.spalte(26), "AA");
});

test("Postfach-Abgleich: angeschrieben, Antwort, Kunde", () => {
  const daten = {
    stand: "2026-12-13", postfach: "office@example.at",
    kontakte: [
      { email: "office@kugel.at", firma: "Kugelhalle", datum: "2026-12-09", status: "offen" },
      { email: "Office@Fahrschule-X.at", firma: "Fahrschule X", datum: "2026-12-09", status: "geantwortet", antwortDatum: "2026-12-09", ergebnis: "kein Interesse" },
      { email: "info@design.at", firma: "Designmarkt", datum: "2026-12-10", status: "geantwortet", antwortDatum: "2026-12-12", ergebnis: "interessiert" },
      { email: "max@gmail.com", firma: "Max Bar", datum: "2026-12-10", status: "unzustellbar" },
    ],
    kunden: [{ name: "Maxim", namen: ["Maxim"], emails: ["verwaltung@maxim-wien.com"], domains: ["maxim-wien.com"], taxis: 5 }],
  };
  const idx = C.mailIndex(daten);
  const info = (l) => C.mailInfo(Object.assign({ name: "", email: "", website: "" }, l), idx);
  // gleiche Domain über die Website
  assert.equal(info({ name: "Kugel", website: "https://www.kugel.at/" }).kontakt.firma, "Kugelhalle");
  assert.equal(C.statusAusMail(info({ website: "kugel.at" })), "Kontaktiert");
  // Groß-/Kleinschreibung egal
  assert.equal(C.statusAusMail(info({ email: "office@fahrschule-x.at" })), "Kein Interesse");
  assert.equal(C.statusAusMail(info({ email: "kontakt@design.at" })), "Interessiert");
  // Freemail: nur die genaue Adresse zählt, nicht die Domain
  assert.equal(info({ email: "jemand@gmail.com" }).kontakt, null);
  assert.equal(info({ email: "max@gmail.com" }).kontakt.status, "unzustellbar");
  // Kunden über Name oder Domain
  assert.equal(C.statusAusMail(info({ name: "Club Maxim" })), "Kunde");
  assert.equal(C.statusAusMail(info({ website: "http://maxim-wien.com" })), "Kunde");
  assert.equal(info({ name: "Maximilian Bäckerei" }).kunde, null);
  assert.equal(C.statusAusMail(info({ name: "Irgendwer" })), "");
  // Texte und Zeilen für den Reiter
  assert.equal(C.mailText(idx.mail["office@kugel.at"]), "angeschrieben 9.12. · Antwort steht aus");
  assert.equal(C.mailText(idx.mail["info@design.at"]), "angeschrieben 10.12. · hat geantwortet 12.12.");
  const zeilen = C.mailLeads(idx);
  assert.equal(zeilen.length, 5);
  assert.equal(zeilen[4].id, "kunde:maxim");
  assert.equal(C.statusAusMail(C.mailInfo(zeilen[4], idx)), "Kunde");
  assert.equal(C.mailIndex(null).kontakte.length, 0);
});
