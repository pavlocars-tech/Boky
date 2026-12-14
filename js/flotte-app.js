/* Taxiads Flotten- und Belegungsplaner: Oberfläche */
(function () {
  "use strict";
  const C = window.TaxiadsCore;
  const F = window.TaxiadsFlotte;
  const $ = (s) => document.querySelector(s);
  const KEY = "taxiads.flotte";
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const heute = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const datum = (s) => (s ? new Date(s + "T12:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
  const euro = (n) => Math.round(n).toLocaleString("de-AT") + " €";
  const euro2 = (n) => (Number(n) || 0).toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const monatName = (ym) => new Date(ym + "-15T12:00:00").toLocaleDateString("de-AT", { month: "short", year: "2-digit" });
  const neueId = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // --- Daten ----------------------------------------------------------
  // Erster Start: die zwei bestehenden Kunden laut Vertrag bzw. Rechnungen. Taxi-Nummern bitte prüfen.
  const VERTRAEGE = {
    maxim: { werbeform: "teil", ausgabe: 0, preis: 200, preis2: 400, preis2Ab: "2027-03-06", start: "2026-09-05", ende: "2028-03-05",
      notiz: "Eigene Autos, keine Ausgaben. Vertrag ETOILE Digitale Marketing GmbH, 18 Monate. 200 € bis 05.03.2027, danach 400 € (Vertrag nennt ab 05.04.2027, bitte klären)." },
    pangea: { werbeform: "voll", start: "2026-11-18", ende: "",
      notiz: "TNA Club GmbH. Start laut Rechnung RE2026-PA-1 (ab 18.11.2026), Ende noch offen. 10 Autos bestätigt (Dezember 2026). Die Rechnungen PA-1 und PA-2 verrechnen aber nur 5 Autos à 400 €." },
  };
  // Mozart Event Group: 9-Monatsvertrag 09.03.–05.11.2026, 300 € netto pro Auto, am 02.11.2026 gekündigt (Rechnungen 4–9 im Postfach).
  const MOZART = [
    { id: "tritschtratsch-10", projekt: "Mirage", kunde: "Tritschtratsch (TTNN)", werbeform: "teil", taxis: [16, 17, 18, 19, 20, 21, 22, 23, 24, 25], preis: 300, ausgabe: 300, start: "2026-03-09", ende: "2026-11-05",
      notiz: "Tritsch-Tratsch Veranstaltungs GmbH, 9 Monate, Rechnungen 2025-TTNN. Von Mozart Event Group am 02.11.2026 gekündigt." },
    { id: "tritschtratsch-2", projekt: "Mirage", kunde: "Tritschtratsch (TTN)", werbeform: "teil", taxis: [26, 27], preis: 300, ausgabe: 240, start: "2026-03-09", ende: "2026-11-05",
      notiz: "Tritsch-Tratsch Veranstaltungs GmbH, 9 Monate, Rechnungen 2025-TTN. Von Mozart Event Group am 02.11.2026 gekündigt." },
    { id: "mozart", projekt: "Mirage", kunde: "Mozart Orchester (WMN)", werbeform: "teil", taxis: [28], preis: 300, ausgabe: 240, start: "2026-03-09", ende: "2026-11-05",
      notiz: "Wiener MOZART Orchester Konzertveranstaltungs GmbH, 9 Monate, Rechnungen 2025-WMN. Am 02.11.2026 gekündigt." },
  ];
  // Maxim alter Vertrag: 12 Monate 05.10.2025–05.10.2026, 5 Autos à 500 € netto, vom neuen Vertrag ab 05.09.2026 abgelöst.
  const MAXIM_ALT = { id: "maxim-alt", kunde: "Maxim (alter Vertrag)", werbeform: "teil", taxis: [1, 2, 3, 4, 5], ausgabe: 0, preis: 500, start: "2025-10-05", ende: "2026-09-04",
    notiz: "Eigene Autos, keine Ausgaben. ETOILE Digitale Marketing GmbH, 12 Monate ab 05.10.2025, Rechnungen 2025-MX. Ab 05.09.2026 neuer Vertrag." };
  // Verschickte Rechnungen 2026 laut Postfach (netto). Status: offen, bezahlt oder unbekannt.
  const RECHNUNGEN = [
      { nr: "2025-MX0011", datum: "2026-05-27", kampagne: "maxim-alt", netto: 2500, leistung: "Monat 11/12, 5 Autos à 500 €", status: "unbekannt" },
      { nr: "2025-MX0012", datum: "2026-07-07", kampagne: "maxim-alt", netto: 2500, leistung: "Monat 12/12, 5 Autos à 500 €", status: "unbekannt", notiz: "Am 29.07.2026 mit neuer Bankverbindung nochmals geschickt (gleiche Nummer)." },
      { nr: "2026-MXM001", datum: "2026-09-17", kampagne: "maxim", netto: 1000, leistung: "5 Autos à 200 €", status: "unbekannt" },
      { nr: "2026-MXM002", datum: "2026-10-26", kampagne: "maxim", netto: 1000, leistung: "5 Autos à 400 €, 50 % Rabatt", status: "unbekannt", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX. Am 09.11. erinnert, in der Erinnerung vom 13.12. nicht mehr genannt." },
      { nr: "RE2026-MXM-3", datum: "2026-11-09", kampagne: "maxim", netto: 1000, leistung: "5 Autos à 400 €, 50 % Rabatt", status: "offen", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX. Fällig 09.11.2026, am 13.12. erinnert." },
      { nr: "RE2026-MXM 6", datum: "2026-12-09", kampagne: "maxim", netto: 1000, leistung: "5 Autos à 400 €, 50 % Rabatt", status: "offen", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX. Fällig 15.12.2026. MXM 4 und 5 storniert." },
      { nr: "RE2026-PA-1", datum: "2026-11-19", kampagne: "pangea", netto: 2000, leistung: "18.11.–28.11.2026, 5 Autos à 400 €", status: "bezahlt", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX. Laut Pangea am 20.11. überwiesen." },
      { nr: "RE2026-PA-2", datum: "2026-12-09", kampagne: "pangea", netto: 2000, leistung: "29.11.–28.12.2026, 5 Autos à 400 €", status: "offen", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX. Fällig 19.12.2026." },
      { nr: "2025-TTNN004", datum: "2026-05-27", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 4/9, 10 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-TTN004", datum: "2026-05-27", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 4/9, 2 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-WMN004", datum: "2026-05-27", kampagne: "mozart", netto: 300, leistung: "Monat 4/9, 1 Auto à 300 €", status: "unbekannt" },
      { nr: "2025-TTNN005", datum: "2026-06-24", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 5/9, 10 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-TTN005", datum: "2026-06-24", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 5/9, 2 Autos à 300 €", status: "unbekannt", notiz: "Nummer doppelt vergeben." },
      { nr: "2025-WMN005", datum: "2026-06-24", kampagne: "mozart", netto: 300, leistung: "Monat 5/9, 1 Auto à 300 €", status: "unbekannt", notiz: "Nummer doppelt vergeben." },
      { nr: "2025-TTNN006", datum: "2026-07-21", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 6/9, 10 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-TTN005", datum: "2026-07-21", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 6/9, 2 Autos à 300 €", status: "unbekannt", notiz: "Nummer doppelt vergeben." },
      { nr: "2025-WMN005", datum: "2026-07-21", kampagne: "mozart", netto: 300, leistung: "Monat 6/9, 1 Auto à 300 €", status: "unbekannt", notiz: "Nummer doppelt vergeben." },
      { nr: "2025-TTNN007", datum: "2026-08-26", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 7/9, 10 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-TTN007", datum: "2026-08-26", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 7/9, 2 Autos à 300 €", status: "unbekannt", notiz: "Am 02.09.2026 ausgebessert nochmals geschickt." },
      { nr: "2025-WMN005", datum: "2026-08-26", kampagne: "mozart", netto: 300, leistung: "Monat 7/9, 1 Auto à 300 €", status: "unbekannt", notiz: "Nummer doppelt vergeben." },
      { nr: "2025-TTNN008", datum: "2026-09-28", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 8/9, 10 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-TTN008", datum: "2026-09-28", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 8/9, 2 Autos à 300 €", status: "unbekannt" },
      { nr: "2025-WMN008", datum: "2026-09-28", kampagne: "mozart", netto: 300, leistung: "Monat 8/9, 1 Auto à 300 €", status: "unbekannt" },
      { nr: "2025-TTNN009", datum: "2026-10-26", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 9/9, 10 Autos à 300 €", status: "unbekannt", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX." },
      { nr: "2025-TTN009", datum: "2026-10-26", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 9/9, 2 Autos à 300 €", status: "unbekannt", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX." },
      { nr: "2025-WMN009", datum: "2026-10-26", kampagne: "mozart", netto: 300, leistung: "Monat 9/9, 1 Auto à 300 €", status: "unbekannt", notiz: "Fußzeile mit falscher BIC GIBAATWGXXX." },
  ];
  // Eingangsrechnungen (Ausgaben). Weitere bitte über „Ausgabe erfassen“ eintragen.
  const AUSGABEN = [
    { id: "web-max", datum: "", jahr: 2026, lieferant: "Max", text: "Webprogrammierung", nr: "", brutto: 9000, ust: 0, status: "bezahlt",
      notiz: "2026, genaues Datum fehlt. Als Betrag ohne USt erfasst." },
    // Mirage-Projekt (Tritschtratsch und Mozart Orchester): Einbau, Aufladungen, Amazon-Bestellungen 2025
    { id: "mirage-orlic", datum: "", jahr: 2026, lieferant: "Orlic", text: "Einbau, 14 Autos (13 im Einsatz, 1 Ersatz)", nr: "3623 + 3988", netto: 3024.0, ust: 20, projekt: "Mirage", status: "bezahlt",
      notiz: "Rechnungen aus 2026, genaues Datum fehlt." },
    { id: "mirage-hot", datum: "", jahr: 2026, lieferant: "HoT", text: "74 Aufladungen 2026", nr: "", netto: 950.4, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-1", datum: "2025-04-28", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 395.0, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-2", datum: "2025-06-18", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 41.17, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-3", datum: "2025-08-13", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 1960.38, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-4", datum: "2025-08-13", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 226.16, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-5", datum: "2025-08-13", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 391.32, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-6", datum: "2025-08-26", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 146.82, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-7", datum: "2025-08-31", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 298.13, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-8", datum: "2025-09-22", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 1806.19, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-9", datum: "2025-09-24", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 10.08, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-10", datum: "2025-10-31", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 3800.88, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-11", datum: "2025-10-31", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 754.42, ust: 20, projekt: "Mirage", status: "bezahlt" },
    { id: "mirage-amazon-12", datum: "2025-11-05", lieferant: "Amazon", text: "Firmenbestellung", nr: "", netto: 385.88, ust: 20, projekt: "Mirage", status: "bezahlt" },
  ];
  // Laut BAWAG-Kontoauszügen 2026 (Zahlungen ohne Rechnung im Postfach)
  const RECHNUNGEN_KONTO = [
    { nr: "TTNN Monat 1", datum: "2026-03-25", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 1/9, 10 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.600 € brutto laut BAWAG-Auszug." },
    { nr: "TTN Monat 1", datum: "2026-03-24", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 1/9, 2 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 720 € brutto laut BAWAG-Auszug." },
    { nr: "WMN Monat 1", datum: "2026-03-30", kampagne: "mozart", netto: 300, leistung: "Monat 1/9, 1 Auto à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 360 € brutto laut BAWAG-Auszug." },
    { nr: "TTNN Monat 2", datum: "2026-04-08", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 2/9, 10 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.600 € brutto laut BAWAG-Auszug." },
    { nr: "TTN Monat 2", datum: "2026-04-08", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 2/9, 2 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 720 € brutto laut BAWAG-Auszug." },
    { nr: "WMN Monat 2", datum: "2026-04-09", kampagne: "mozart", netto: 300, leistung: "Monat 2/9, 1 Auto à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 360 € brutto laut BAWAG-Auszug." },
    { nr: "TTNN Monat 3", datum: "2026-04-30", kampagne: "tritschtratsch-10", netto: 3000, leistung: "Monat 3/9, 10 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.600 € brutto laut BAWAG-Auszug." },
    { nr: "TTN Monat 3", datum: "2026-04-30", kampagne: "tritschtratsch-2", netto: 600, leistung: "Monat 3/9, 2 Autos à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 720 € brutto laut BAWAG-Auszug." },
    { nr: "WMN Monat 3", datum: "2026-04-30", kampagne: "mozart", netto: 300, leistung: "Monat 3/9, 1 Auto à 300 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 360 € brutto laut BAWAG-Auszug." },
    { nr: "2025-MX001", datum: "2025-08-13", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Zahlung 3.000 € brutto von ETOILE am 13.08.2025 laut BAWAG-Auszug 2025 (Zahlungsgrund „Taxi Werbung Re.2025-MX001“). Rechnung nicht im Postfach." },
    { nr: "2025-MX002", datum: "2025-09-22", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Zahlung 3.000 € brutto von ETOILE am 22.09.2025 laut BAWAG-Auszug 2025 (Zahlungsgrund „Taxi Werbung Re.2025-MX002“). Rechnung nicht im Postfach." },
    { nr: "2025-MX003", datum: "2025-10-10", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Zahlung 3.000 € brutto von ETOILE am 10.10.2025 laut BAWAG-Auszug 2025 (Zahlungsgrund „Taxi Werbung Re.2025-MX003“). Rechnung nicht im Postfach." },
    { nr: "MX Zahlung 13.01.", datum: "2026-01-13", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug." },
    { nr: "MX Zahlung 10.02.", datum: "2026-02-10", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug." },
    { nr: "MX Zahlung 12.03.", datum: "2026-03-12", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug." },
    { nr: "MX Zahlung 09.04.", datum: "2026-04-09", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug. Zweite Zahlung im April (Überweisung statt Echtzeit): bitte prüfen, ob sie von Maxim ist." },
    { nr: "MX Zahlung 17.04.", datum: "2026-04-17", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug." },
    { nr: "MX Zahlung 18.06.", datum: "2026-06-18", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug", notiz: "Rechnung nicht im Postfach, Zahlung 3.000 € brutto laut BAWAG-Auszug." },
  ];
  const AUSGABEN_KONTO = [
    { id: "mirage-hot-2025-09", datum: "2025-09-03", lieferant: "HoT", text: "Aufladungen 09/2025 (6 Stück)", nr: "", netto: 119.22, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Sechs Kartenzahlungen am 01.09.2025 laut BAWAG-Auszug 2025." },
    { id: "mirage-hot-2025-10", datum: "2025-10-13", lieferant: "HoT", text: "Aufladungen 10/2025 (6 Stück)", nr: "", netto: 119.4, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Sechs Kartenzahlungen am 10.10.2025 laut BAWAG-Auszug 2025." },
    { id: "dotmedia-1", datum: "2025-08-19", lieferant: "DOT.MEDIA", text: "Folierung, 1. Teilzahlung", nr: "RE-250037", brutto: 1350, ust: 20, status: "bezahlt", notiz: "Rechnung 2.700 €, in zwei Raten bezahlt (BAWAG-Auszug 2025)." },
    { id: "dotmedia-2", datum: "2025-09-10", lieferant: "DOT.MEDIA", text: "Folierung, Restbetrag", nr: "RE-250037", brutto: 1350, ust: 20, status: "bezahlt", notiz: "Zahlungsgrund „250037 restbetrag von 2700“ (BAWAG-Auszug 2025)." },
    { id: "dotmedia-3", datum: "2025-09-10", lieferant: "DOT.MEDIA", text: "Folierung", nr: "250070", brutto: 90, ust: 20, status: "bezahlt", notiz: "Laut BAWAG-Auszug 2025." },
    { id: "mirage-amazon-13", datum: "2025-09-10", lieferant: "Amazon", text: "Bildschirme, 2 Bestellungen", nr: "", netto: 37.75, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "15,10 + 22,65 € laut BAWAG-Auszug 2025." },
    { id: "mirage-amazon-14", datum: "2025-09-20", lieferant: "Amazon", text: "Bildschirme", nr: "", netto: 42.01, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Laut BAWAG-Auszug 2025." },
    { id: "mirage-amazon-15", datum: "2025-10-08", lieferant: "Amazon", text: "Bildschirme, 9 Bestellungen", nr: "", netto: 335.0, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Neun Kartenzahlungen vom 08.10.2025 laut BAWAG-Auszug 2025." },
    { id: "mirage-hot-2025-06", datum: "2025-06-02", lieferant: "HoT", text: "Aufladung 05/2025", nr: "", netto: 20, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Kartenzahlung vom 29.05.2025 laut BAWAG-Auszug 2025." },
    { id: "etas-0", datum: "2026-01-27", lieferant: "ETAS", text: "Büro", nr: "RE/25-26-0610", brutto: 807.84, ust: 20, status: "bezahlt", notiz: "Laut BAWAG-Auszug (Echtzeitüberweisung)." },
    { id: "etas-1", datum: "2026-03-16", lieferant: "ETAS", text: "Büro", nr: "", brutto: 807.84, ust: 20, status: "bezahlt", notiz: "Laut BAWAG-Auszug." },
    { id: "etas-2", datum: "2026-04-09", lieferant: "ETAS", text: "Büro", nr: "", brutto: 807.84, ust: 20, status: "bezahlt", notiz: "Laut BAWAG-Auszug." },
    { id: "etas-3", datum: "2026-05-12", lieferant: "ETAS", text: "Büro", nr: "RE/26-27-0048", brutto: 807.84, ust: 20, status: "bezahlt", notiz: "Laut BAWAG-Auszug." },
    { id: "etas-4", datum: "2026-07-03", lieferant: "ETAS", text: "Büro Mai 2026, Kolbegasse 75 (Miete, Parkplätze, Betriebskosten)", nr: "RE/26-27-0108", brutto: 807.84, ust: 20, status: "bezahlt",
      notiz: "Rechnung vom 05.05.2026, netto 673,20 €. Mit der Kaution verrechnet: ETAS hat am 03.07. 1.800 € Kaution minus 807,84 € = 992,16 € zurücküberwiesen (BAWAG-Auszug)." },
    { id: "mirage-hot-01", datum: "2026-01-28", lieferant: "HoT", text: "Aufladungen 01/2026", nr: "", netto: 410.7, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
    { id: "mirage-hot-02", datum: "2026-02-28", lieferant: "HoT", text: "Aufladungen 02/2026", nr: "", netto: 286.5, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
    { id: "mirage-hot-04", datum: "2026-04-28", lieferant: "HoT", text: "Aufladungen 04/2026", nr: "", netto: 186.2, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
    { id: "mirage-hot-05", datum: "2026-05-28", lieferant: "HoT", text: "Aufladungen 05/2026", nr: "", netto: 21.7, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
    { id: "mirage-hot-06", datum: "2026-06-28", lieferant: "HoT", text: "Aufladungen 06/2026", nr: "", netto: 27.6, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
    { id: "mirage-hot-07", datum: "2026-07-28", lieferant: "HoT", text: "Aufladungen 07/2026", nr: "", netto: 17.7, ust: 20, projekt: "Mirage", status: "bezahlt", notiz: "Summe der Kartenzahlungen im Monat laut BAWAG-Auszug." },
  ];
  // Bezahlt laut BAWAG-Auszug: Rechnungsnummer + Datum
  const BEZAHLT_KONTO = [["2025-TTNN004", "2026-05-27"], ["2025-TTN004", "2026-05-27"], ["2025-WMN004", "2026-05-27"], ["2025-TTNN005", "2026-06-24"], ["2025-TTN005", "2026-06-24"],
    ["2025-TTNN006", "2026-07-21"], ["2025-TTN005", "2026-07-21"], ["2025-MX0011", "2026-05-27"]];
  // Bezahlt laut Erste-Bank-Auszug (03.08.–11.12.2026): Rechnungsnummer, Rechnungsdatum, Zahlungseingang
  const BEZAHLT_ERSTE = [["2025-MX0012", "2026-07-07", "03.08.2026"], ["2026-MXM001", "2026-09-17", "08.10.2026"], ["2026-MXM002", "2026-10-26", "16.11.2026"],
    ["RE2026-PA-1", "2026-11-19", "23.11.2026"], ["2025-TTNN007", "2026-08-26", "28.08.2026"], ["2025-TTN007", "2026-08-26", "07.09.2026"],
    ["2025-TTNN008", "2026-09-28", "30.09.2026"], ["2025-TTN008", "2026-09-28", "30.09.2026"], ["2025-WMN008", "2026-09-28", "01.10.2026"],
    ["2025-WMN009", "2026-10-26", "29.10.2026"], ["2025-TTNN009", "2026-10-26", "04.11.2026"], ["2025-TTN009", "2026-10-26", "04.11.2026"]];
  const erstePruefen = (x) => {
    const t = BEZAHLT_ERSTE.find(([n, d]) => n === x.nr && d === x.datum);
    if (!t || x.status === "bezahlt" && /Erste/.test(x.notiz || "")) return x;
    const hinweis = `Zahlungseingang ${t[2]} laut Erste-Bank-Auszug.`;
    return Object.assign(x, { status: "bezahlt", notiz: x.notiz ? `${x.notiz} ${hinweis}` : hinweis });
  };
  // Korrektur nach den BAWAG-Belegen 2026 (Zahlungsgrund und Auftraggeber): Maxim-Zahlungen den Rechnungen MX006–MX0011
  // zuordnen, 09.04. war MAC Hoffmann (2025-MAC001), 18.06. war MX0011 (sonst doppelt), 21.05. fehlte, Mozart Monate 5–7 bezahlt.
  const korrektur15 = (liste) => {
    const mx = { "MX Zahlung 13.01.": "2025-MX006", "MX Zahlung 10.02.": "2025-MX007", "MX Zahlung 12.03.": "2025-MX008", "MX Zahlung 17.04.": "2025-MX009" };
    liste = liste.filter((r) => r.nr !== "MX Zahlung 18.06.");
    liste.forEach((r) => {
      if (mx[r.nr]) { r.notiz = `Zahlung 3.000 € brutto von ETOILE am ${r.nr.slice(12)}2026 laut BAWAG-Auszug (Zahlungsgrund „Taxi Werbung Re.${mx[r.nr]}“). Rechnung nicht im Postfach.`; r.nr = mx[r.nr]; }
      if (r.nr === "MX Zahlung 09.04.") Object.assign(r, { nr: "2025-MAC001", kampagne: "", kunde: "MAC Hoffmann & Co. GmbH", leistung: "Taxiwerbung", notiz: "Zahlung 3.000 € brutto von MAC Hoffmann & Co. GmbH am 09.04.2026 laut BAWAG-Auszug (Zahlungsgrund „2025-MAC001“). Rechnung nicht im Postfach." });
      if (r.nr === "2025-MX0011" && !/18\.06\./.test(r.notiz || "")) { r.status = "bezahlt"; r.notiz = (r.notiz ? r.notiz + " " : "") + "Zahlungseingang 18.06.2026 laut BAWAG-Auszug."; }
      const wm = { "2026-06-24": "29.06.2026, 300 € statt 360 € (ohne USt)", "2026-07-21": "23.07.2026, 300 € statt 360 € (ohne USt)", "2026-08-26": "27.08.2026, 360 €" }[r.datum];
      if (r.nr === "2025-WMN005" && wm && !/BAWAG/.test(r.notiz || "")) { r.status = "bezahlt"; r.notiz = (r.notiz ? r.notiz + " " : "") + `Zahlungseingang ${wm} laut BAWAG-Auszug.`; }
    });
    if (!liste.some((r) => r.nr === "2025-MX0010")) liste.push({ nr: "2025-MX0010", datum: "2026-05-21", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Kontoauszug",
      notiz: "Zahlung 3.000 € brutto von ETOILE am 21.05.2026 laut BAWAG-Auszug. Zahlungsgrund nennt nochmals „Re. 2025-MX009“, gemeint ist wohl MX0010." });
    return liste;
  };
  // Stand 16 (Angaben Dezember 2026): MX004/MX005 bezahlt (BAWAG-Auszug ab 20.10.2025 fehlt, Datum geschätzt),
  // Folierung Pangea (PATEM + bar an die Folierer), MAC Hoffmann 2 Autos für 1 Monat.
  const RECHNUNGEN_16 = [
    { nr: "2025-MX004", datum: "2025-11-10", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Angabe", notiz: "Laut Angabe bezahlt. Datum geschätzt, der BAWAG-Auszug ab 20.10.2025 fehlt noch." },
    { nr: "2025-MX005", datum: "2025-12-10", kampagne: "maxim-alt", netto: 2500, leistung: "Alter Vertrag, 5 Autos à 500 €", status: "bezahlt", quelle: "Angabe", notiz: "Laut Angabe bezahlt. Datum geschätzt, der BAWAG-Auszug ab 20.10.2025 fehlt noch." },
  ];
  const AUSGABEN_16 = [
    { id: "pangea-patem", datum: "2026-11-23", lieferant: "PATEM Werbetechnik", text: "Folierung Pangea", nr: "RE-1023", brutto: 4620, ust: 20, projekt: "Pangea", status: "bezahlt", notiz: "Laut Erste-Bank-Auszug." },
    { id: "pangea-folierer-bar", datum: "", jahr: 2026, lieferant: "Folierer (bar)", text: "Folierung Pangea, bar bezahlt", nr: "", brutto: 4000, ust: 0, projekt: "Pangea", status: "bezahlt", notiz: "Bar bezahlt, ohne Rechnung und ohne Datum." },
  ];
  const korrektur16 = (d) => {
    RECHNUNGEN_16.forEach((x) => { if (!d.rechnungen.some((y) => y.nr === x.nr)) d.rechnungen.push(Object.assign({}, x)); });
    AUSGABEN_16.forEach((x) => { if (!d.ausgaben.some((y) => y.id === x.id)) d.ausgaben.push(Object.assign({}, x)); });
    const mac = d.rechnungen.find((r) => r.nr === "2025-MAC001");
    if (mac && mac.leistung === "Taxiwerbung") { mac.leistung = "2 Autos für 1 Monat à 500 €"; mac.notiz += " 2 Autos für einen Monat, Betrag laut Angabe korrekt."; }
    const pg = d.kampagnen.find((k) => k.id === "pangea");
    if (pg && !pg.projekt) pg.projekt = "Pangea";
  };
  // Stand 18: neues Büro Oberlaaer Straße 331 (Area Octa GmbH) laut Erste-Bank-Auszug vom 23.11.2026
  const AUSGABEN_18 = [
    { id: "buero-oberlaa-miete-2026-12", datum: "2026-11-23", lieferant: "Area Octa", text: "Büro Oberlaaer Straße 331, Miete 12/2026 (Anteil Taxiads)", nr: "", brutto: 550, ust: 20, status: "bezahlt",
      notiz: "Miete gesamt 3.797,65 € brutto, Anteil Taxiads 550 € laut Angabe. Den Rest tragen Cory und PATEM." },
    { id: "buero-oberlaa-kaution", datum: "2026-11-23", lieferant: "Area Octa", text: "Büro Oberlaaer Straße 331, Kaution (Anteil Taxiads)", nr: "", brutto: 177.8, ust: 0, status: "bezahlt",
      notiz: "Kaution 11.500 € und Miete 3.797,65 € an Area Octa; Cory (7.300 € + 5.555,75 €) und PATEM (1.334,10 € + 380 €) haben 14.569,85 € dazugezahlt. Nach Abzug ihres Mietanteils (3.247,65 €) bleiben 177,80 € Kaution für Taxiads. Rückzahlbar." },
    { id: "buero-oberlaa-gebuehr", datum: "2026-11-23", lieferant: "Area Octa", text: "Finanzamt-Vergebührung Mietvertrag", nr: "", brutto: 1841.43, ust: 0, status: "bezahlt", notiz: "Laut Erste-Bank-Auszug." },
  ];
  const START = {
    stand: 21,
    ausgaben: AUSGABEN.filter((x) => x.id !== "mirage-hot").concat(AUSGABEN_KONTO),
    kampagnen: [
      Object.assign({ id: "maxim", kunde: "Maxim", taxis: [1, 2, 3, 4, 5] }, VERTRAEGE.maxim),
      Object.assign({ id: "pangea", kunde: "Pangea", taxis: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15], preis: 400, ausgabe: 200 }, VERTRAEGE.pangea),
      ...MOZART,
      MAXIM_ALT,
    ],
    rechnungen: RECHNUNGEN.concat(RECHNUNGEN_KONTO).map((x) => (BEZAHLT_KONTO.some(([n, d]) => n === x.nr && d === x.datum) ? Object.assign({}, x, { status: "bezahlt" }) : Object.assign({}, x))).map(erstePruefen),
  };
  START.rechnungen = korrektur15(START.rechnungen);
  korrektur16(START);
  START.ausgaben = START.ausgaben.concat(AUSGABEN_18.map((x) => Object.assign({}, x)));
  let daten = store.get(KEY, null);
  if (!daten || !Array.isArray(daten.kampagnen)) { daten = JSON.parse(JSON.stringify(START)); store.set(KEY, daten); }
  // Pangea: 200 € brutto Ausgaben pro Fahrzeug und Monat nachtragen, falls noch nicht erfasst
  const pangea = daten.kampagnen.find((k) => k.id === "pangea" || /^pangea$/i.test(k.kunde || ""));
  if (pangea && pangea.ausgabe == null) { pangea.ausgabe = 200; store.set(KEY, daten); }
  // Vertragsdaten nachtragen, solange Start und Ende noch leer sind (eigene Eingaben bleiben unangetastet)
  ["maxim", "pangea"].forEach((id) => {
    const k = daten.kampagnen.find((x) => x.id === id || new RegExp("^" + id + "$", "i").test(x.kunde || ""));
    if (k && !k.start && !k.ende) { Object.assign(k, VERTRAEGE[id]); store.set(KEY, daten); }
  });
  // Stand 2: Verträge der Mozart Event Group einmalig ergänzen (gelöschte kommen nicht wieder)
  if ((daten.stand || 0) < 2) {
    MOZART.forEach((m) => { if (!daten.kampagnen.some((k) => k.id === m.id)) daten.kampagnen.push(JSON.parse(JSON.stringify(m))); });
    daten.stand = 2;
    store.set(KEY, daten);
  }
  // Stand 3: alter Maxim-Vertrag und Rechnungen 2026 einmalig ergänzen
  if ((daten.stand || 0) < 3) {
    if (!daten.kampagnen.some((k) => k.id === MAXIM_ALT.id)) daten.kampagnen.push(JSON.parse(JSON.stringify(MAXIM_ALT)));
    daten.rechnungen = daten.rechnungen || [];
    RECHNUNGEN.forEach((x) => { if (!daten.rechnungen.some((y) => y.nr === x.nr && y.datum === x.datum)) daten.rechnungen.push(Object.assign({}, x)); });
    daten.stand = 3;
    store.set(KEY, daten);
  }
  if (!Array.isArray(daten.rechnungen)) daten.rechnungen = [];
  // Stand 4: Maxim fährt mit eigenen Autos, daher keine Ausgaben
  if ((daten.stand || 0) < 4) {
    daten.kampagnen.filter((k) => k.id === "maxim" || k.id === "maxim-alt").forEach((k) => {
      k.ausgabe = 0;
      if (!/Eigene Autos/.test(k.notiz || "")) k.notiz = ("Eigene Autos, keine Ausgaben. " + (k.notiz || "")).trim();
    });
    daten.stand = 4;
    store.set(KEY, daten);
  }
  if (!Array.isArray(daten.ausgaben)) daten.ausgaben = [];
  // Stand 5: Ausgaben (Eingangsrechnungen) einführen
  if ((daten.stand || 0) < 5) {
    AUSGABEN.forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 5;
    store.set(KEY, daten);
  }
  // Stand 6: Mirage-Projekt (Kampagnen markieren, Kosten ergänzen)
  if ((daten.stand || 0) < 6) {
    daten.kampagnen.forEach((k) => { if (["tritschtratsch-10", "tritschtratsch-2", "mozart"].includes(k.id)) k.projekt = "Mirage"; });
    AUSGABEN.forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 6;
    store.set(KEY, daten);
  }
  // Stand 7: Mirage-Kosten sind Nettobeträge, Orlic gehört zu 2026 (1 Auto Ersatz)
  if ((daten.stand || 0) < 7) {
    AUSGABEN.filter((x) => x.id.startsWith("mirage-")).forEach((x) => {
      const i = daten.ausgaben.findIndex((y) => y.id === x.id);
      if (i >= 0) daten.ausgaben[i] = Object.assign({}, x, { status: daten.ausgaben[i].status || x.status });
    });
    daten.stand = 7;
    store.set(KEY, daten);
  }
  // Stand 8: HoT, Orlic und Max gehören zu 2026
  if ((daten.stand || 0) < 8) {
    ["web-max", "mirage-hot", "mirage-orlic"].forEach((id) => {
      const a = daten.ausgaben.find((y) => y.id === id);
      const neu = AUSGABEN.find((y) => y.id === id);
      if (a && !a.datum) { a.jahr = 2026; a.notiz = neu.notiz || a.notiz; }
    });
    daten.stand = 8;
    store.set(KEY, daten);
  }
  // Stand 9: Zahlungen und Ausgaben aus den BAWAG-Kontoauszügen 2026
  if ((daten.stand || 0) < 9) {
    RECHNUNGEN_KONTO.forEach((x) => { if (!daten.rechnungen.some((y) => y.nr === x.nr && y.datum === x.datum)) daten.rechnungen.push(Object.assign({}, x)); });
    daten.rechnungen.forEach((x) => { if (BEZAHLT_KONTO.some(([n, d]) => n === x.nr && d === x.datum) && x.status !== "offen") x.status = "bezahlt"; });
    // HoT: eine Sammelbuchung durch Monatsbeträge laut Auszug ersetzen (gleiche Summe 950,40 €)
    daten.ausgaben = daten.ausgaben.filter((y) => y.id !== "mirage-hot");
    AUSGABEN_KONTO.forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 9;
    store.set(KEY, daten);
  }
  // Stand 10: Zahlungseingänge aus den Erste-Bank-Auszügen (August bis Dezember 2026)
  if ((daten.stand || 0) < 10) {
    daten.rechnungen.forEach(erstePruefen);
    daten.stand = 10;
    store.set(KEY, daten);
  }
  // Stand 11: ETAS-Büro Jänner (BAWAG) und Mai (mit der Kaution verrechnet)
  if ((daten.stand || 0) < 11) {
    AUSGABEN_KONTO.filter((x) => x.id === "etas-0" || x.id === "etas-4").forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 11;
    store.set(KEY, daten);
  }
  // Stand 12: BAWAG-Auszüge 2025 (Maxim-Zahlungen MX001–MX003, HoT-Aufladungen September und Oktober)
  if ((daten.stand || 0) < 12) {
    RECHNUNGEN_KONTO.filter((x) => /^2025-MX00\d$/.test(x.nr)).forEach((x) => { if (!daten.rechnungen.some((y) => y.nr === x.nr && y.datum === x.datum)) daten.rechnungen.push(Object.assign({}, x)); });
    AUSGABEN_KONTO.filter((x) => /^mirage-hot-2025/.test(x.id)).forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 12;
    store.set(KEY, daten);
  }
  // Stand 13: DOT.MEDIA-Folierung, weitere Amazon-Bestellungen und HoT-Aufladung 2025
  if ((daten.stand || 0) < 13) {
    const ids = ["dotmedia-1", "dotmedia-2", "dotmedia-3", "mirage-amazon-13", "mirage-amazon-14", "mirage-amazon-15", "mirage-hot-2025-06"];
    AUSGABEN_KONTO.filter((x) => ids.includes(x.id)).forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 13;
    store.set(KEY, daten);
  }
  // Stand 14: Pangea hat 10 Autos (bestätigt), Hinweis auf die Rechnungen über nur 5 Autos
  if ((daten.stand || 0) < 14) {
    const k = daten.kampagnen.find((x) => x.id === "pangea");
    if (k && (k.notiz || "").includes("Rechnungen über 5 Taxis, hier 10 erfasst.")) k.notiz = k.notiz.replace("Rechnungen über 5 Taxis, hier 10 erfasst.", "10 Autos bestätigt (Dezember 2026). Die Rechnungen PA-1 und PA-2 verrechnen aber nur 5 Autos à 400 €.");
    daten.stand = 14;
    store.set(KEY, daten);
  }
  if ((daten.stand || 0) < 15) {
    daten.rechnungen = korrektur15(daten.rechnungen);
    daten.stand = 15;
    store.set(KEY, daten);
  }
  if ((daten.stand || 0) < 16) {
    korrektur16(daten);
    daten.stand = 16;
    store.set(KEY, daten);
  }
  // Stand 17: MAC Hoffmann bestätigt
  if ((daten.stand || 0) < 17) {
    const mac = daten.rechnungen.find((r) => r.nr === "2025-MAC001");
    if (mac && mac.notiz) mac.notiz = mac.notiz.replace(" Vereinbart waren laut Angabe 2 Autos à 500 € für einen Monat (1.000 € netto), gezahlt wurden 3.000 € brutto: bitte prüfen.", " 2 Autos für einen Monat, Betrag laut Angabe korrekt.");
    daten.stand = 17;
    store.set(KEY, daten);
  }
  if ((daten.stand || 0) < 18) {
    AUSGABEN_18.forEach((x) => { if (!daten.ausgaben.some((y) => y.id === x.id)) daten.ausgaben.push(Object.assign({}, x)); });
    daten.stand = 18;
    store.set(KEY, daten);
  }
  // Stand 19: Kaution Oberlaa auch um den Anteil der PATEM gekürzt
  if ((daten.stand || 0) < 19) {
    const k = daten.ausgaben.find((a) => a.id === "buero-oberlaa-kaution");
    const neu = AUSGABEN_18.find((a) => a.id === "buero-oberlaa-kaution");
    if (k && Number(k.brutto) === 5944.25) Object.assign(k, { brutto: neu.brutto, notiz: neu.notiz });
    daten.stand = 19;
    store.set(KEY, daten);
  }
  // Stand 20: Kaution wieder voll, Anteile von Cory und PATEM als eigene Zeile (Gutschrift)
  if ((daten.stand || 0) < 20) {
    const k = daten.ausgaben.find((a) => a.id === "buero-oberlaa-kaution");
    const neu = AUSGABEN_18.find((a) => a.id === "buero-oberlaa-kaution");
    if (k && Number(k.brutto) === 4610.15) Object.assign(k, { brutto: neu.brutto, text: neu.text, notiz: neu.notiz });
    const an = AUSGABEN_18.find((a) => a.id === "buero-oberlaa-anteile");
    if (an && !daten.ausgaben.some((a) => a.id === an.id)) daten.ausgaben.push(Object.assign({}, an));
    daten.stand = 20;
    store.set(KEY, daten);
  }
  // Stand 21: Büro Oberlaa nur mit dem Anteil von Taxiads (Miete 550 € brutto), Zeile mit den Partner-Anteilen entfällt
  if ((daten.stand || 0) < 21) {
    daten.ausgaben = daten.ausgaben.filter((a) => a.id !== "buero-oberlaa-anteile");
    AUSGABEN_18.forEach((x) => {
      const a = daten.ausgaben.find((y) => y.id === x.id);
      if (a) Object.assign(a, x); else daten.ausgaben.push(Object.assign({}, x));
    });
    daten.stand = 21;
    store.set(KEY, daten);
  }
  const speichern = () => { if (!store.set(KEY, daten)) meldung("Speichern im Browser nicht möglich. Bitte Sicherung kopieren.", true); };

  let bearbeitet = null; // id der Kampagne im Formular oder null
  let auswahl = new Set(); // Taxis im Formular
  let stichtag = heute();
  $("#stichtag").value = stichtag;

  function meldung(t, fehler) {
    const el = $("#f-meldung");
    el.textContent = t;
    el.classList.toggle("err", !!fehler);
    clearTimeout(meldung.t);
    meldung.t = setTimeout(() => { el.textContent = ""; }, 5000);
  }

  // --- Formular -------------------------------------------------------
  const werbeform = () => document.querySelector("input[name=f-werbeform]:checked").value;

  function formLeeren() {
    bearbeitet = null;
    auswahl = new Set();
    ["f-kunde", "f-start", "f-ende", "f-taxis", "f-folierung", "f-demontage", "f-notiz", "f-preis2", "f-preis2-ab"].forEach((id) => { $("#" + id).value = ""; });
    document.querySelector("input[name=f-werbeform][value=teil]").checked = true;
    $("#f-preis").value = C.ANGEBOT.preise.teil;
    $("#f-ausgabe").value = 0;
    $("#f-storniert").checked = false;
    $("#form-titel").textContent = "Neue Kampagne";
    $("#f-loeschen").hidden = true;
    taxisInfo();
    render();
  }

  function formLaden(k) {
    bearbeitet = k.id;
    auswahl = new Set(k.taxis || []);
    $("#f-kunde").value = k.kunde || "";
    document.querySelector(`input[name=f-werbeform][value=${k.werbeform === "voll" ? "voll" : "teil"}]`).checked = true;
    $("#f-start").value = k.start || "";
    $("#f-ende").value = k.ende || "";
    $("#f-taxis").value = F.formatTaxis(k.taxis);
    $("#f-preis").value = k.preis ?? "";
    $("#f-ausgabe").value = k.ausgabe ?? 0;
    $("#f-preis2").value = k.preis2 ?? "";
    $("#f-preis2-ab").value = k.preis2Ab || "";
    $("#f-folierung").value = k.folierung || "";
    $("#f-demontage").value = k.demontage || "";
    $("#f-notiz").value = k.notiz || "";
    $("#f-storniert").checked = !!k.storniert;
    $("#form-titel").textContent = "Kampagne bearbeiten";
    $("#f-loeschen").hidden = false;
    taxisInfo();
    render();
    if (window.matchMedia("(max-width: 900px)").matches) $(".filter").scrollIntoView({ behavior: "smooth" });
  }

  function taxisInfo() {
    const n = auswahl.size;
    const preis = Number($("#f-preis").value) || 0;
    const ausgabe = Number($("#f-ausgabe").value) || 0;
    $("#f-taxis-info").textContent = n
      ? `${n} ${n === 1 ? "Taxi" : "Taxis"} gewählt · ${euro(n * preis)} Miete${ausgabe ? `, ${euro(n * ausgabe)} Ausgaben brutto` : ""} pro Monat. Im Raster anklicken zum Hinzufügen/Entfernen.`
      : "Oder im Raster Taxis anklicken.";
  }

  $("#f-taxis").addEventListener("input", () => {
    const r = F.parseTaxis($("#f-taxis").value);
    auswahl = new Set(r.taxis);
    taxisInfo();
    if (r.fehler.length) $("#f-taxis-info").textContent = `Nicht erkannt: ${r.fehler.join(", ")} (Nummern 1 bis ${F.ANZAHL_TAXIS}, z. B. 1-5, 12)`;
    render();
  });
  $("#f-preis").addEventListener("input", taxisInfo);
  $("#f-ausgabe").addEventListener("input", taxisInfo);
  document.querySelectorAll("input[name=f-werbeform]").forEach((r) => r.addEventListener("change", () => {
    // Preis auf Listenpreis setzen, solange er einem Listenpreis entspricht
    const p = Number($("#f-preis").value);
    if (!p || p === C.ANGEBOT.preise.teil || p === C.ANGEBOT.preise.voll) $("#f-preis").value = C.ANGEBOT.preise[werbeform()];
    taxisInfo();
  }));

  $("#f-vorschlag").addEventListener("click", () => {
    const n = Math.max(1, Number($("#f-anzahl").value) || 1);
    const start = $("#f-start").value || stichtag;
    const ende = $("#f-ende").value || "";
    const frei = F.freieTaxis(daten.kampagnen, start, ende, n, bearbeitet);
    if (frei.length < n) meldung(`Im Zeitraum sind nur ${frei.length} Taxis frei.`, true);
    auswahl = new Set(frei);
    $("#f-taxis").value = F.formatTaxis(frei);
    taxisInfo();
    render();
  });

  $("#f-speichern").addEventListener("click", () => {
    const r = F.parseTaxis($("#f-taxis").value);
    if (r.fehler.length) { meldung(`Taxi-Nummern prüfen: ${r.fehler.join(", ")}`, true); return; }
    const k = {
      id: bearbeitet || neueId(),
      kunde: $("#f-kunde").value.trim(),
      werbeform: werbeform(),
      taxis: r.taxis,
      preis: Number($("#f-preis").value) || 0,
      ausgabe: Number($("#f-ausgabe").value) || 0,
      preis2: $("#f-preis2").value === "" ? null : Number($("#f-preis2").value) || 0,
      preis2Ab: $("#f-preis2-ab").value,
      start: $("#f-start").value,
      ende: $("#f-ende").value,
      folierung: $("#f-folierung").value,
      demontage: $("#f-demontage").value,
      notiz: $("#f-notiz").value.trim(),
      storniert: $("#f-storniert").checked,
    };
    if (!k.kunde) { meldung("Bitte einen Kunden eintragen.", true); return; }
    if (k.start && k.ende && k.ende < k.start) { meldung("Das Ende liegt vor dem Start.", true); return; }
    if (!!k.preis2Ab !== (k.preis2 != null)) { meldung("Für den neuen Preis bitte Datum und Betrag eintragen (oder beides leer lassen).", true); return; }
    const i = daten.kampagnen.findIndex((x) => x.id === k.id);
    if (i >= 0) daten.kampagnen[i] = k; else daten.kampagnen.push(k);
    speichern();
    const doppelt = F.konflikte(daten.kampagnen).filter((x) => x.a.id === k.id || x.b.id === k.id);
    meldung(doppelt.length ? `Gespeichert, aber Achtung: Taxis doppelt belegt (${doppelt.map((x) => F.formatTaxis(x.taxis)).join(", ")}).` : "Gespeichert.", doppelt.length > 0);
    bearbeitet = k.id;
    $("#form-titel").textContent = "Kampagne bearbeiten";
    $("#f-loeschen").hidden = false;
    render();
  });
  $("#f-neu").addEventListener("click", formLeeren);
  $("#f-loeschen").addEventListener("click", () => {
    const k = daten.kampagnen.find((x) => x.id === bearbeitet);
    if (!k) return;
    const btn = $("#f-loeschen");
    if (btn.dataset.sicher !== "1") { btn.dataset.sicher = "1"; btn.textContent = "Wirklich löschen?"; setTimeout(() => { btn.dataset.sicher = ""; btn.textContent = "Löschen"; }, 4000); return; }
    btn.dataset.sicher = ""; btn.textContent = "Löschen";
    daten.kampagnen = daten.kampagnen.filter((x) => x.id !== bearbeitet);
    speichern();
    formLeeren();
    meldung(`„${k.kunde}“ gelöscht.`);
  });

  // --- Stichtag -------------------------------------------------------
  $("#stichtag").addEventListener("input", () => { stichtag = $("#stichtag").value || heute(); render(); });
  $("#heute").addEventListener("click", () => { stichtag = heute(); $("#stichtag").value = stichtag; render(); });

  // --- Raster ---------------------------------------------------------
  const raster = $("#raster");
  raster.innerHTML = Array.from({ length: F.ANZAHL_TAXIS }, (_, i) => `<button type="button" class="zelle" data-nr="${i + 1}">${i + 1}</button>`).join("");
  raster.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-nr]");
    if (!b) return;
    const nr = Number(b.dataset.nr);
    if (auswahl.has(nr)) auswahl.delete(nr); else auswahl.add(nr);
    $("#f-taxis").value = F.formatTaxis([...auswahl]);
    taxisInfo();
    render();
  });

  // --- Anzeige --------------------------------------------------------
  const STATUS = ["unbekannt", "offen", "bezahlt"];
  function renderRechnungen() {
    const jahr = stichtag.slice(0, 4);
    const namen = new Map(daten.kampagnen.map((k) => [k.id, k.kunde]));
    const kb = F.buchungen(daten.rechnungen, daten.ausgaben, jahr);
    // Zahlungen an Fahrzeughalter laut Kampagnen (ohne eigene Rechnung), anteilig im Jahr
    const halter = daten.kampagnen.reduce((s, k) => s + F.jahresErgebnis(k, jahr).ausgabenNetto, 0);
    const offenEin = kb.liste.filter((b) => b.art === "einnahme" && b.quelle.status === "offen").reduce((s, b) => s + b.netto * (1 + F.UST), 0);
    const offenAus = kb.liste.filter((b) => b.art === "ausgabe" && b.quelle.status === "offen").reduce((s, b) => s + (b.quelle.netto != null ? b.netto * (1 + (Number(b.quelle.ust ?? 20) || 0) / 100) : Number(b.quelle.brutto || 0)), 0);
    const gs = F.gesamtStand(daten.kampagnen, daten.rechnungen, daten.ausgaben);
    const ohneDatum = daten.ausgaben.filter((a) => !a.datum && !a.jahr);
    const zahl = (n) => `<span class="${n < 0 ? "verlust" : "gewinn"}">${n < 0 ? "−" : "+"}${euro2(Math.abs(n))}</span>`;
    $("#re-titel").textContent = `Stand Taxiads ${jahr}`;
    $("#stand-kacheln").innerHTML = [
      ["Einnahmen", euro(kb.einnahmen), `netto, ${kb.liste.filter((b) => b.art === "einnahme").length} Rechnungen${offenEin ? ` · offen ${euro(offenEin)} brutto` : ""}`],
      ["Ausgaben", euro(kb.ausgaben), `netto, ${kb.liste.filter((b) => b.art === "ausgabe").length} Eingangsrechnungen${offenAus ? ` · offen ${euro(offenAus)} brutto` : ""}`],
      ["Stand laut Rechnungen", (kb.stand < 0 ? "−" : "") + euro(Math.abs(kb.stand)), "Einnahmen minus Ausgaben, netto"],
      ["Fahrzeughalter", euro(halter), "netto, laut Kampagnen (anteilig)"],
      ["Stand inkl. Fahrzeughalter", (kb.stand - halter < 0 ? "−" : "") + euro(Math.abs(kb.stand - halter)), `${jahr}, Folierung nur soweit als Ausgabe erfasst`],
      ["Gesamtstand Taxiads", (gs.ergebnis < 0 ? "−" : "") + euro(Math.abs(gs.ergebnis)), "alle Jahre, inkl. Ausgaben ohne Datum"],
    ].map(([t, w, sub]) => `<div class="kachel"><div class="k-titel">${esc(t)}</div><div class="k-wert">${esc(w)}</div><div class="sub">${esc(sub)}</div></div>`).join("");
    const projekte = [...new Set(daten.ausgaben.map((a) => a.projekt).concat(daten.kampagnen.map((k) => k.projekt)).filter(Boolean))];
    $("#ohne-datum").innerHTML = ohneDatum.length ? `<p class="meldung fehler">Ohne Datum, daher in keinem Jahr gezählt (nur im Gesamtstand): ${ohneDatum.map((a) => `${esc(a.lieferant)} ${a.netto != null ? euro2(a.netto) + " netto" : euro2(a.brutto) + " brutto"}`).join(", ")}. Bitte Datum nachtragen: Ausgabe löschen und mit Datum neu erfassen.</p>` : "";
    $("#projekte").innerHTML = projekte.map((pr) => {
      const x = F.projektStand(daten.kampagnen, daten.rechnungen, daten.ausgaben, pr);
      return `<div class="projekt"><b>Projekt ${esc(pr)}</b> <span class="sub">alle Jahre, netto</span><div class="p-zeile">
        <span>Einnahmen laut Rechnungen <b>${euro2(x.einnahmen)}</b></span>
        <span>Kosten (Einbau, Geräte …) <b class="verlust">−${euro2(x.kosten)}</b></span>
        <span>Fahrzeughalter laut Kampagnen <b class="verlust">−${euro2(x.halter)}</b></span>
        <span>Ergebnis <b>${zahl(x.ergebnis)}</b></span></div></div>`;
    }).join("");
    $("#rechnungen tbody").innerHTML = kb.liste.length ? kb.liste.map((b) => {
      const q = b.quelle;
      const ein = b.art === "einnahme";
      const idx = ein ? "r" + daten.rechnungen.indexOf(q) : "a" + daten.ausgaben.indexOf(q);
      const wer = ein ? esc(namen.get(q.kampagne) || q.kunde || q.kampagne) : `<b>${esc(q.lieferant || "")}</b>`;
      const was = ein ? q.leistung : q.text;
      const notiz = [!ein && !q.datum && !q.jahr ? "Datum fehlt." : "", q.notiz || ""].filter(Boolean).join(" ");
      return `<tr class="${ein ? "" : "zeile-ausgabe"}">
        <td>${q.datum ? datum(q.datum) : q.jahr ? `${esc(q.jahr)}<div class="sub">ohne Tag</div>` : '<span class="verlust">fehlt</span>'}</td><td><b>${esc(q.nr || "–")}</b></td>
        <td>${wer}<div class="sub">${esc(was || "")}${!ein && q.projekt ? ` · Projekt ${esc(q.projekt)}` : ""}</div></td>
        <td class="r">${ein ? euro2(b.netto) + `<div class="sub">${euro2(b.netto * (1 + F.UST))} brutto</div>` : ""}</td>
        <td class="r">${ein ? "" : `<span class="verlust">${euro2(b.netto)}</span><div class="sub">${q.netto != null ? "netto erfasst" : `${euro2(q.brutto)} brutto${Number(q.ust ?? 20) ? "" : ", ohne USt"}`}</div>`}</td>
        <td class="r"><b>${zahl(b.stand)}</b></td>
        <td><button type="button" class="tag re-${esc(q.status || "unbekannt")}" data-re="${idx}" title="Klicken zum Ändern">${esc(q.status || "unbekannt")}</button>${ein ? "" : ` <button type="button" class="link" data-a-weg="${idx.slice(1)}" title="Ausgabe löschen">löschen</button>`}${notiz ? `<div class="sub">${esc(notiz)}</div>` : ""}</td>
      </tr>`;
    }).join("") : `<tr><td colspan="7" class="sub">Keine Einträge in ${jahr}.</td></tr>`;
    $("#rechnungen tfoot").innerHTML = kb.liste.length ? `<tr><td colspan="3"><b>Summe ${jahr}</b></td><td class="r"><b>${euro2(kb.einnahmen)}</b></td><td class="r"><b class="verlust">${euro2(kb.ausgaben)}</b></td><td class="r"><b>${zahl(kb.stand)}</b></td><td></td></tr>` : "";
  }
  let loeschBereit = null;
  $("#rechnungen").addEventListener("click", (e) => {
    const weg = e.target.closest("[data-a-weg]");
    if (weg) {
      const i = Number(weg.dataset.aWeg);
      if (loeschBereit !== i) { loeschBereit = i; weg.textContent = "wirklich löschen?"; return; }
      daten.ausgaben.splice(i, 1); loeschBereit = null; speichern(); render(); return;
    }
    const b = e.target.closest("[data-re]");
    if (!b) return;
    const id = b.dataset.re;
    const q = id[0] === "r" ? daten.rechnungen[Number(id.slice(1))] : daten.ausgaben[Number(id.slice(1))];
    q.status = STATUS[(STATUS.indexOf(q.status || "unbekannt") + 1) % STATUS.length];
    speichern();
    render();
  });
  $("#a-speichern").addEventListener("click", () => {
    const a = {
      id: neueId(),
      datum: $("#a-datum").value,
      lieferant: $("#a-lieferant").value.trim(),
      text: $("#a-text").value.trim(),
      nr: $("#a-nr").value.trim(),
      brutto: Number($("#a-brutto").value) || 0,
      ust: Number($("#a-ust").value),
      projekt: $("#a-projekt").value.trim(),
      status: "bezahlt",
    };
    if (!a.lieferant || !a.brutto) { $("#a-meldung").textContent = "Bitte Lieferant und Betrag eintragen."; return; }
    daten.ausgaben.push(a);
    speichern();
    ["a-text", "a-nr", "a-brutto"].forEach((id) => { $("#" + id).value = ""; });
    $("#a-meldung").textContent = `Gespeichert: ${a.lieferant}, ${euro2(a.brutto)} brutto.`;
    render();
  });

  function render() {
    renderRechnungen();
    const ks = daten.kampagnen;
    const z = F.kennzahlen(ks, stichtag);
    const konf = F.konflikte(ks);
    const doppelt = new Set(konf.flatMap((x) => x.taxis));
    const aus = F.auslaufend(ks, stichtag, 60);
    const jahr = stichtag.slice(0, 4);
    const gv = new Map(ks.map((k) => [k.id, F.jahresErgebnis(k, jahr)]));
    const gvSumme = ks.reduce((s, k) => s + gv.get(k.id).ergebnis, 0);
    const gvMiete = ks.reduce((s, k) => s + gv.get(k.id).miete, 0);
    const gvAusgaben = ks.reduce((s, k) => s + gv.get(k.id).ausgabenNetto, 0);
    const gvZahl = (n) => `<span class="${n < 0 ? "verlust" : "gewinn"}">${n < 0 ? "−" : "+"}${euro(Math.abs(n))}</span>`;

    $("#kacheln").innerHTML = [
      ["Fahren mit Werbung", `${z.aktiv}`, `von ${z.gesamt} Taxis · ${z.auslastung.toLocaleString("de-AT")} % Auslastung`],
      ["Reserviert", `${z.reserviert}`, "Start nach dem Stichtag"],
      ["Frei", `${z.frei}`, `${euro(z.frei * C.ANGEBOT.preise.teil)} Potenzial pro Monat`],
      ["Miete pro Monat", euro(z.umsatzMonat), "laufende Kampagnen, netto"],
      ["Ausgaben pro Monat", euro(z.ausgabenMonat), `brutto · netto ${euro(z.ausgabenNetto)}`],
      ["Ertrag pro Monat", euro(z.ertragMonat), "Miete minus Ausgaben, netto"],
      [`Gewinn / Verlust ${jahr}`, (gvSumme < 0 ? "−" : "") + euro(Math.abs(gvSumme)), `Jänner bis Dezember: Miete ${euro(gvMiete)} − Ausgaben ${euro(gvAusgaben)} netto`],
    ].map(([t, w, s]) => `<div class="kachel"><div class="k-titel">${esc(t)}</div><div class="k-wert">${esc(w)}</div><div class="sub">${esc(s)}</div></div>`).join("");

    const meld = [];
    konf.forEach((x) => meld.push(`<p class="meldung fehler">Doppelt belegt: Taxi ${esc(F.formatTaxis(x.taxis))} bei „${esc(x.a.kunde)}“ und „${esc(x.b.kunde)}“ im selben Zeitraum.</p>`));
    aus.forEach((x) => meld.push(`<p class="meldung tipp">„${esc(x.kampagne.kunde)}“ endet in ${x.tage} ${x.tage === 1 ? "Tag" : "Tagen"} (${datum(x.kampagne.ende)}, ${x.kampagne.taxis.length} Taxis). Wegen Verlängerung anrufen.</p>`));
    const unvollstaendig = ks.filter((k) => !k.storniert && F.luecken(k).length);
    if (unvollstaendig.length) meld.push(`<p class="meldung tipp">Angaben fehlen bei: ${unvollstaendig.map((k) => `„${esc(k.kunde || "ohne Namen")}“ (${esc(F.luecken(k).join(", "))})`).join(", ")}.</p>`);
    $("#meldungen").innerHTML = meld.join("");

    const plaetze = F.belegung(ks, stichtag);
    raster.querySelectorAll(".zelle").forEach((el, i) => {
      const p = plaetze[i];
      el.className = "zelle " + p.status + (doppelt.has(p.nr) ? " konflikt" : "") + (auswahl.has(p.nr) ? " gewaehlt" : "");
      const k = p.kampagne;
      el.title = `Taxi ${p.nr}: ` + (p.status === "frei" ? "frei" + (p.naechste ? "" : "")
        : `${k.kunde}${p.status === "reserviert" ? " ab " + datum(k.start) : ""}${k.ende ? " bis " + datum(k.ende) : ""}`)
        + (p.status === "aktiv" && p.naechste ? ` · danach ${p.naechste.kunde} ab ${datum(p.naechste.start)}` : "");
    });

    const ordnung = { aktiv: 0, reserviert: 1, beendet: 2, storniert: 3 };
    const sortiert = ks.slice().sort((a, b) => ordnung[F.status(a, stichtag)] - ordnung[F.status(b, stichtag)] || String(a.start).localeCompare(String(b.start)));
    $("#kampagnen tbody").innerHTML = sortiert.length ? sortiert.map((k) => {
      const st = F.status(k, stichtag);
      return `<tr class="${k.id === bearbeitet ? "aktiv-zeile" : ""}">
        <td><b>${esc(k.kunde)}</b><div class="sub">${k.werbeform === "voll" ? "Vollfolierung" : "Teilfolierung"}${k.notiz ? " · " + esc(k.notiz) : ""}</div></td>
        <td><span class="tag st-${st}">${esc(st)}</span></td>
        <td>${k.taxis.length}<div class="sub">${esc(F.formatTaxis(k.taxis))}</div></td>
        <td>${datum(k.start)} – ${datum(k.ende)}</td>
        <td class="r">${euro(F.monatsBetrag(k, stichtag))}<div class="sub">${esc(F.preisAm(k, stichtag))} € / Taxi${F.hatStufe(k) ? (stichtag < k.preis2Ab ? `<br>ab ${datum(k.preis2Ab)}: ${esc(k.preis2)} €` : `<br>bis ${datum(F.plusTage(k.preis2Ab, -1))}: ${esc(k.preis)} €`) : ""}</div></td>
        <td class="r">${F.monatsAusgabe(k) ? euro(F.monatsAusgabe(k)) + `<div class="sub">${esc(k.ausgabe)} € brutto / Taxi</div>` : '<span class="sub">–</span>'}</td>
        <td class="r"><b>${euro(F.monatsBetrag(k, stichtag) - F.netto(F.monatsAusgabe(k)))}</b></td>
        <td class="r"><b>${gvZahl(gv.get(k.id).ergebnis)}</b><div class="sub">Miete ${euro(gv.get(k.id).miete)}${(() => { const rs = F.rechnungenSumme(daten.rechnungen, k.id, jahr); return rs.anzahl ? `<br>verrechnet ${euro(rs.netto)} (${rs.anzahl} Rg.)` : ""; })()}${gv.get(k.id).ausgaben ? `<br>Ausgaben ${euro(gv.get(k.id).ausgabenNetto)} netto` : ""}</div></td>
        <td><button type="button" class="link" data-edit="${esc(k.id)}">bearbeiten</button></td>
      </tr>`;
    }).join("") : `<tr><td colspan="9" class="sub">Noch keine Kampagnen.</td></tr>`;
    $("#th-jahr").textContent = `Gewinn / Verlust ${jahr}`;
    $("#kampagnen tfoot").innerHTML = ks.length ? `<tr><td colspan="7"><b>Summe ${jahr}</b> <span class="sub">(Jänner bis Dezember, netto, ohne Folierungskosten)</span></td><td class="r"><b>${gvZahl(gvSumme)}</b></td><td></td></tr>` : "";

    const ts = F.termine(ks, stichtag, 90);
    $("#termine").innerHTML = ts.length ? ts.map((t) => `<li><b>${datum(t.datum)}</b> · ${t.art} · ${esc(t.kampagne.kunde)}, ${t.taxis} ${t.taxis === 1 ? "Taxi" : "Taxis"}${t.geplant ? "" : ' <span class="sub">(geschätzt)</span>'}</li>`).join("")
      : `<li class="sub">Keine Termine in den nächsten 90 Tagen.</li>`;

    const u = F.umsatzVorschau(ks, stichtag, 12);
    const max = Math.max(1, ...u.map((m) => m.umsatz));
    $("#umsatz").innerHTML = u.map((m) => {
      const ertrag = Math.max(0, m.ertrag);
      const kosten = Math.max(0, m.umsatz - ertrag);
      return `<div class="b-zeile" title="Miete ${euro(m.umsatz)} · Ausgaben ${euro(m.ausgaben)} brutto · Ertrag ${euro(m.ertrag)}"><span class="b-monat">${esc(monatName(m.monat))}</span><span class="b-spur"><span class="b-wert" style="width:${(ertrag / max) * 100}%"></span><span class="b-kosten" style="width:${(kosten / max) * 100}%"></span></span><span class="b-zahl">${euro(m.ertrag)}<small>von ${euro(m.umsatz)}</small></span></div>`;
    }).join("");
  }

  $("#kampagnen").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-edit]");
    if (!b) return;
    const k = daten.kampagnen.find((x) => x.id === b.dataset.edit);
    if (k) formLaden(k);
  });

  // --- Sichern und laden ----------------------------------------------
  const sicherung = () => JSON.stringify({ version: 1, gespeichert: new Date().toISOString(), kampagnen: daten.kampagnen, rechnungen: daten.rechnungen, ausgaben: daten.ausgaben }, null, 2);
  function herunterladen(name, inhalt, typ) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([inhalt], { type: typ }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $("#d-export").addEventListener("click", () => herunterladen(`taxiads-flotte-${heute()}.json`, sicherung(), "application/json"));
  $("#d-csv").addEventListener("click", () => herunterladen(`taxiads-kampagnen-${heute()}.csv`, F.toCsv(daten.kampagnen, stichtag), "text/csv;charset=utf-8"));
  $("#d-kopieren").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(sicherung()); meldung("Sicherung kopiert. Z. B. in eine Notiz oder E-Mail an dich selbst einfügen."); }
    catch (e) { $("#d-text").value = sicherung(); meldung("Kopieren nicht möglich: die Sicherung steht jetzt im Textfeld."); }
  });
  function laden(text) {
    try {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.kampagnen)) throw new Error("kein Feld kampagnen");
      daten = { stand: 21, rechnungen: Array.isArray(d.rechnungen) ? d.rechnungen : [], ausgaben: Array.isArray(d.ausgaben) ? d.ausgaben : [], kampagnen: d.kampagnen.map((k) => Object.assign({ id: neueId() }, k, { taxis: (k.taxis || []).map(Number).filter((n) => n >= 1 && n <= F.ANZAHL_TAXIS) })) };
      speichern();
      formLeeren();
      meldung(`${daten.kampagnen.length} Kampagnen geladen.`);
    } catch (e) { meldung("Das ist keine gültige Sicherung.", true); }
  }
  $("#d-import").addEventListener("click", () => laden($("#d-text").value));
  $("#d-datei").addEventListener("change", () => {
    const f = $("#d-datei").files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => laden(r.result);
    r.readAsText(f);
  });

  formLeeren();
})();
