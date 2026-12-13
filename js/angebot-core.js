/*
 * Taxiads Angebotsrechner: Kernlogik (Pakete, Preise, Regeln, Summen).
 * Läuft im Browser (window.TaxiadsAngebot) und in Node (require) für Tests.
 * Grundlage: vertrieb/pakete-und-preise.md. Preise netto, zzgl. 20 % USt.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./core.js"));
  else root.TaxiadsAngebot = factory(root.TaxiadsCore);
})(typeof self !== "undefined" ? self : this, function (Core) {
  "use strict";

  const LISTE = Core.ANGEBOT.preise; // { teil: 499, voll: 749 }
  const UST = 20;

  // Pakete: Preise pro Taxi und Monat, wie in der Preisliste (gerundet auf ganze Euro).
  const PAKETE = {
    graetzl: { name: "Grätzl", taxisMin: 3, monateMin: 6, rabatt: 0, preise: { teil: LISTE.teil, voll: LISTE.voll } },
    praesenz: { name: "Wien-Präsenz", taxisMin: 10, monateMin: 12, rabatt: 10, preise: { teil: 449, voll: 674 } },
    flotte: { name: "Flotte", taxisMin: 25, monateMin: 12, rabatt: 20, preise: { teil: 399, voll: 599 } },
    event: { name: "Event", taxisMin: 5, monateMin: 1, rabatt: -20, preise: { teil: 599, voll: 899 } },
  };

  // Einmalige Produktionskosten von Folienprofis pro Taxi, netto: [einfach, mittel, aufwendig].
  // einfach = nur Plott, mittel = Druck, aufwendig = Druck + Plott / große Fläche.
  const PRODUKTION = {
    folierung: { teil: [500, 750, 1000], voll: [1200, 1600, 2000] },
    demontage: { teil: [150, 200, 250], voll: [200, 350, 500] },
  };
  const AUSFUEHRUNG = ["Einfach (nur Plott)", "Mittel (Druck)", "Aufwendig (Druck + Plott)"];

  // Reichweite pro Taxi und Monat (Taxiads-Werte, wie im Anschreiben).
  const REICHWEITE = { km: 10000, kontakte: 300000 };

  const WERBEFORM_NAME = { teil: "Teilfolierung", voll: "Vollfolierung" };

  const euro = (n) => n.toLocaleString("de-AT", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €";
  const euro2 = (n) => n.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const runde = (n) => Math.round(n * 100) / 100;

  function pilotPreis(werbeform) {
    return Math.round(LISTE[werbeform] * (1 - Core.ANGEBOT.pilotRabatt / 100));
  }

  /* Welches Paket passt zu Anzahl, Laufzeit und Art? Mit Fehlern und Verkaufstipps. */
  function waehlePaket(taxis, monate, event, werbeform) {
    const fehler = [];
    const hinweise = [];
    if (event) {
      if (taxis < PAKETE.event.taxisMin) fehler.push(`Event-Paket erst ab ${PAKETE.event.taxisMin} Taxis.`);
      if (monate >= 6) hinweise.push("Ab 6 Monaten Laufzeit gilt statt Event der normale Paketpreis: Event-Häkchen entfernen.");
      return { id: "event", fehler, hinweise };
    }
    if (taxis < PAKETE.graetzl.taxisMin) fehler.push(`Mindestens ${PAKETE.graetzl.taxisMin} Taxis.`);
    if (monate < PAKETE.graetzl.monateMin) fehler.push(`Mindestlaufzeit ${PAKETE.graetzl.monateMin} Monate. Kürzer nur als Event-Kampagne (ab 5 Taxis).`);
    let id = "graetzl";
    if (taxis >= PAKETE.flotte.taxisMin && monate >= 12) id = "flotte";
    else if (taxis >= PAKETE.praesenz.taxisMin && monate >= 12) id = "praesenz";

    if (taxis >= PAKETE.praesenz.taxisMin && monate < 12) {
      const ziel = taxis >= PAKETE.flotte.taxisMin ? PAKETE.flotte : PAKETE.praesenz;
      hinweise.push(`Mit 12 Monaten Laufzeit wäre es das Paket ${ziel.name}: ${euro(ziel.preise[werbeform])} statt ${euro(PAKETE[id].preise[werbeform])} pro Taxi.`);
    } else if (id === "graetzl" && taxis >= 7) {
      hinweise.push(`Ab 10 Taxis und 12 Monaten: Paket Wien-Präsenz mit ${euro(PAKETE.praesenz.preise[werbeform])} pro Taxi.`);
    } else if (id === "praesenz" && taxis >= 20) {
      hinweise.push(`Ab 25 Taxis: Paket Flotte mit ${euro(PAKETE.flotte.preise[werbeform])} pro Taxi.`);
    }
    return { id, fehler, hinweise };
  }

  /* Tage zwischen zwei Daten (YYYY-MM-DD), ganzzahlig. */
  function tageZwischen(von, bis) {
    return Math.round((Date.parse(bis) - Date.parse(von)) / 86400000);
  }

  /*
   * Rechnet ein Angebot.
   * eingabe: { werbeform: "teil"|"voll", taxis, monate, event, pilot,
   *            ausfuehrung: 0|1|2, folierungProTaxi?, demontage: bool, demontageProTaxi?,
   *            gestaltung (pauschal €), aufteilen: bool, start: "YYYY-MM-DD", heute: "YYYY-MM-DD" }
   */
  function berechne(eingabe) {
    const e = Object.assign({ werbeform: "teil", taxis: 3, monate: 6, event: false, pilot: false, ausfuehrung: 1, demontage: true, gestaltung: 0, aufteilen: false }, eingabe);
    const wf = e.werbeform === "voll" ? "voll" : "teil";
    const taxis = Math.max(0, Math.floor(Number(e.taxis) || 0));
    const monate = Math.max(0, Math.floor(Number(e.monate) || 0));
    const wahl = waehlePaket(taxis, monate, !!e.event, wf);
    const fehler = wahl.fehler.slice();
    const hinweise = wahl.hinweise.slice();
    const paket = PAKETE[wahl.id];
    const paketPreis = paket.preise[wf];

    // Pilotkunde: 20 % auf den Listenpreis im ersten Jahr, nicht zusätzlich zu Paketrabatten
    // (es gilt der bessere Preis) und nie bei Events.
    let pilot = false;
    if (e.pilot) {
      if (!Core.ANGEBOT.pilotAktiv) fehler.push("Das Pilotkunden-Angebot ist nicht mehr aktiv.");
      else if (e.event) fehler.push("Pilotrabatt gilt nicht für Event-Kampagnen.");
      else pilot = true;
    }
    const preisJahr1 = pilot ? Math.min(paketPreis, pilotPreis(wf)) : paketPreis;
    if (pilot && preisJahr1 === paketPreis) hinweise.push("Der Paketpreis ist schon so günstig wie der Pilotpreis: Pilotrabatt bringt hier nichts extra.");
    if (pilot) hinweise.push(`Pilotkunde: Gegenleistung sind Name, Logo und Fotos für Website/Social Media und ein Zitat nach 3 Monaten. Start bis spätestens ${Core.ANGEBOT.pilotBis}.`);

    if (e.start && e.heute) {
      const vorlauf = tageZwischen(e.heute, e.start);
      if (vorlauf < 21) fehler.push(`Nur ${Math.max(vorlauf, 0)} Tage Vorlauf bis zum Start. Für Folierung und Montage mindestens 3 Wochen einplanen.`);
    }
    if (e.event) hinweise.push("Event: Folierung, Montage und Demontage immer extra verrechnen, keinen Rabatt in der Hochsaison (Ballsaison, Advent).");
    if (e.event && monate === 1) hinweise.push("Bei 1 Monat kostet die Folierung oft mehr als die Miete: einfache Produktion (nur Plott) oder 2 Monate anbieten.");

    const zeilen = [];
    const monateJahr1 = pilot ? Math.min(monate, 12) : monate;
    const monateRest = monate - monateJahr1;
    const wfName = WERBEFORM_NAME[wf];
    if (monateJahr1 > 0) {
      zeilen.push({
        text: `Miete ${wfName}, Paket ${paket.name}${pilot ? " (Pilotkunde, Monat 1–" + monateJahr1 + ")" : ""}`,
        menge: taxis * monateJahr1, einheit: "Taxi-Monate", einzel: preisJahr1, art: "miete",
      });
    }
    if (monateRest > 0) {
      zeilen.push({ text: `Miete ${wfName}, Paket ${paket.name} (ab Monat 13)`, menge: taxis * monateRest, einheit: "Taxi-Monate", einzel: paketPreis, art: "miete" });
    }
    const stufe = [0, 1, 2].includes(Number(e.ausfuehrung)) ? Number(e.ausfuehrung) : 1;
    const folierung = e.folierungProTaxi != null && e.folierungProTaxi !== "" ? Number(e.folierungProTaxi) : PRODUKTION.folierung[wf][stufe];
    zeilen.push({ text: `${wfName} inkl. Montage (Folienprofis), Ausführung ${AUSFUEHRUNG[stufe]}`, menge: taxis, einheit: "Taxis", einzel: folierung, art: "produktion" });
    if (e.demontage) {
      const dem = e.demontageProTaxi != null && e.demontageProTaxi !== "" ? Number(e.demontageProTaxi) : PRODUKTION.demontage[wf][stufe];
      zeilen.push({ text: "Demontage nach Laufzeitende", menge: taxis, einheit: "Taxis", einzel: dem, art: "produktion" });
    }
    const gestaltung = Number(e.gestaltung) || 0;
    if (gestaltung > 0) zeilen.push({ text: "Gestaltung des Sujets (pauschal)", menge: 1, einheit: "pauschal", einzel: gestaltung, art: "produktion" });
    zeilen.forEach((z) => { z.summe = runde(z.menge * z.einzel); });

    const summe = (art) => runde(zeilen.filter((z) => !art || z.art === art).reduce((s, z) => s + z.summe, 0));
    const miete = summe("miete");
    const produktion = summe("produktion");
    const netto = summe();
    const ust = runde(netto * UST / 100);
    const listenMiete = taxis * monate * LISTE[wf];
    const ersparnis = runde(Math.max(0, listenMiete - miete));

    if (e.aufteilen && monate < 12) hinweise.push("Produktion auf die Monate aufteilen erst ab 12 Monaten Laufzeit empfohlen.");
    const kontakte = taxis * monate * REICHWEITE.kontakte;
    return {
      paket: { id: wahl.id, name: paket.name, rabatt: paket.rabatt },
      werbeform: wf, werbeformName: wfName, taxis, monate, pilot,
      preisProTaxi: preisJahr1, listenpreis: LISTE[wf],
      zeilen, miete, produktion, netto, ust, brutto: runde(netto + ust), ersparnis,
      mieteProMonat: monate ? runde(miete / monate) : 0,
      allesProMonat: monate ? runde(netto / monate) : 0,
      reichweite: { km: taxis * monate * REICHWEITE.km, kontakte, tkp: kontakte ? runde(miete / (kontakte / 1000)) : 0 },
      fehler, hinweise,
    };
  }

  /* Text für eine E-Mail an den Kunden. */
  function angebotText(r, kunde, absender, extra) {
    const a = Object.assign({}, Core.STANDARD_ABSENDER, absender || {});
    const k = kunde || {};
    const x = extra || {};
    const anrede = k.ansprechpartner ? `Guten Tag ${k.ansprechpartner},` : "Sehr geehrte Damen und Herren,";
    const firma = k.firma || "Ihr Unternehmen";
    const zeilen = r.zeilen.map((z) => `- ${z.text}: ${z.menge.toLocaleString("de-AT")} ${z.einheit} × ${euro(z.einzel)} = ${euro2(z.summe)}`);
    const text = [
      anrede,
      "",
      `vielen Dank für das Gespräch. Wie besprochen hier unser Angebot für ${firma}${x.nummer ? " (Angebot " + x.nummer + ")" : ""}:`,
      "",
      `${r.taxis} Taxis mit ${r.werbeformName}, ${r.monate} ${r.monate === 1 ? "Monat" : "Monate"} Laufzeit${x.start ? ", Start ab " + x.start : ""}.`,
      "",
      ...zeilen,
      "",
      `Summe netto: ${euro2(r.netto)}`,
      `zzgl. 20 % USt: ${euro2(r.ust)}`,
      `Gesamt brutto: ${euro2(r.brutto)}`,
      x.aufteilen && r.monate >= 12 ? `Alles inklusive umgelegt: ${euro2(r.allesProMonat)} netto pro Monat.` : "",
      "",
      `Damit fährt Ihre Werbung rund ${r.reichweite.km.toLocaleString("de-AT")} km durch Wien und erreicht über ${r.reichweite.kontakte.toLocaleString("de-AT")} Sichtkontakte, also etwa ${euro2(r.reichweite.tkp)} pro 1.000 Kontakte.`,
      "",
      x.gueltigBis ? `Das Angebot gilt bis ${x.gueltigBis}.` : "",
      "Ich freue mich auf Ihre Rückmeldung.",
      "",
      "Mit freundlichen Grüßen",
      a.name, a.firma, a.telefon, a.email, a.web,
    ];
    const betreff = `Angebot Taxiwerbung${x.nummer ? " " + x.nummer : ""}: ${firma}`;
    return { betreff, text: zeilenOhneLeere(text).join("\n") };
  }

  function zeilenOhneLeere(arr) {
    // Leerzeilen-Dubletten entfernen, die durch weggelassene optionale Zeilen entstehen.
    return arr.filter((l, i) => !(l === "" && arr[i - 1] === "")).filter((l, i, all) => l !== "" || (i > 0 && i < all.length - 1));
  }

  return { PAKETE, PRODUKTION, AUSFUEHRUNG, REICHWEITE, WERBEFORM_NAME, UST, waehlePaket, berechne, angebotText, euro, euro2, tageZwischen };
});
