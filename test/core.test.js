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
  const csv = C.toCsv([immo], { [immo.id]: { status: "Kontaktiert", notiz: 'sagt "später"; Jänner' } });
  assert.ok(csv.startsWith("﻿Score;Name"));
  assert.match(csv, /Kontaktiert;"sagt ""später""; Jänner"/);
});
