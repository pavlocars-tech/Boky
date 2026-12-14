# Taxiads Kunden-Finder

Findet in Wien Firmen, die gut zu Taxiwerbung von [Taxiads](https://www.taxiads.at) passen
(Teilfolierung und Vollfolierung; die In-Car-Screens sind derzeit pausiert), und hilft beim ersten Anschreiben.

## Was das Tool macht

1. **Branchen und Bezirke wählen**, z. B. Immobilienmakler, Autohäuser, Fahrschulen, Nachtleben,
   Restaurants, Handwerk … in einem oder allen 23 Bezirken.
2. **Firmen suchen**: Das Tool holt die Betriebe live aus OpenStreetMap (Name, Adresse,
   Telefon, E-Mail, Website, Öffnungszeiten).
3. **Score 0 bis 100** pro Firma: wie gut passt die Branche zu Taxiwerbung, sind Kontaktdaten da,
   ist es ein lokaler Betrieb (Chef entscheidet selbst) oder eine Kette, ist abends offen
   (24h-Sichtbarkeit) usw. Mit der Maus über den Score fahren zeigt die Gründe.
4. **Empfohlene Werbeform** je Branche (z. B. Immobilien → Vollfolierung, Handwerk → Teilfolierung).
5. **Fertiges Anschreiben**: Klick auf den Firmennamen öffnet einen persönlichen Text mit den
   Taxiads-Zahlen (10.000+ km/Monat, 300.000+ Sichtkontakte), den Standardpreisen
   (Teilfolierung ab 499 €, Vollfolierung ab 749 € pro Taxi und Monat, netto) und dem Pilotkunden-Angebot.
   Preise und Pilotangebot stehen in `ANGEBOT` in [`js/core.js`](js/core.js); ist das Pilotangebot vergeben,
   dort `pilotAktiv: false` setzen.
   Kopieren oder direkt als E-Mail öffnen. Absender lässt sich links einstellen.
6. **Status und Notizen** pro Firma (Neu, Kontaktiert, Interessiert, Kunde, Kein Interesse),
   gespeichert im Browser.
7. **Karte** aller Treffer und **CSV-Export für Excel**.

## Angebotsrechner (`angebot.html`)

Zweiter Bereich, oben über die Navigation erreichbar. Nach dem Erstgespräch ein fertiges Angebot:

1. **Kunde, Werbeform, Anzahl Taxis, Laufzeit, Start** eingeben, optional Event-Kampagne oder Pilotkunde.
2. Das **Paket** wird automatisch gewählt (Grätzl, Wien-Präsenz, Flotte, Event) und die Regeln aus
   [`vertrieb/pakete-und-preise.md`](vertrieb/pakete-und-preise.md) geprüft: Mindestmengen, Mindestlaufzeit,
   3 Wochen Vorlauf, Pilotrabatt nur im ersten Jahr und nie bei Events. Verkaufstipps zeigen,
   ab wann der Kunde ins nächste Paket rutscht.
3. **Produktion** von Folienprofis (Folierung, Demontage, Gestaltung) mit Richtwerten, überschreibbar
   mit dem echten Angebot.
4. **Ergebnis**: Miete, Produktion, netto, USt, brutto, Reichweite (km, Sichtkontakte) und Preis pro
   1.000 Kontakte, optional „alles inklusive pro Monat“.
5. **Angebot drucken bzw. als PDF speichern**, E-Mail-Text kopieren oder direkt als Mail öffnen.
   Angebotsnummern (TA-Jahr-Nummer) zählen automatisch hoch.

Preise und Regeln stehen in [`js/angebot-core.js`](js/angebot-core.js) (`PAKETE`, `PRODUKTION`, `REICHWEITE`),
die Listenpreise und das Pilotangebot kommen aus `ANGEBOT` in `js/core.js`.

## Sujet-Vorschau (`sujet.html`)

Dritter Bereich: zeigt dem Kunden im Gespräch, wie seine Werbung auf einem Wiener Taxi aussieht.

- Logo hochladen (PNG, JPG, SVG), Firma, Slogan, Telefon und Web eintragen, Haupt- und Akzentfarbe wählen.
- Zeigt **Teilfolierung** (Türen, Taxi schwarz oder weiß) und **Vollfolierung** (ganzes Auto in der Kundenfarbe) untereinander,
  auf echten Taxi-Fotos einer Mercedes E-Klasse (mit Higgsfield erzeugt, liegen in `img/`, eingebettet in `js/taxi-fotos.js`).
- **Als Bild speichern** (PNG, 1344 × 752) oder **Bild kopieren**, z. B. für E-Mail oder WhatsApp.
- Verkaufsvorschau, keine Druckvorlage: die echte Gestaltung macht Folienprofis.
  Die Zeichnung steht in [`js/sujet-core.js`](js/sujet-core.js).

## Flotte (`flotte.html`)

Vierter Bereich: Belegungsplaner für die 400 Taxis.

- **Kampagnen anlegen**: Kunde, Teil-/Vollfolierung, Start, Ende, Taxi-Nummern (z. B. `1-5, 12`),
  Preis pro Taxi und Monat, Termine für Folierung und Demontage, Notiz. Taxis lassen sich auch
  direkt im Raster anklicken oder mit **Freie Taxis vorschlagen** automatisch wählen.
- **Raster aller 400 Taxis** am gewählten Stichtag: fährt mit Werbung, reserviert, frei.
  Doppelt belegte Taxis werden rot markiert und gemeldet.
- **Kennzahlen**: Auslastung, freie Taxis, Miete pro Monat.
- **Hinweise**: Verträge, die in den nächsten 60 Tagen enden (Verlängerung anrufen),
  und Kampagnen mit fehlenden Angaben.
- **Termine bei Folienprofis** für die nächsten 90 Tage und **Umsatz-Vorschau** für 12 Monate
  (anteilig nach Tagen).
- Daten bleiben im Browser. **Sicherung speichern/kopieren** und wieder laden, **CSV für Excel**.
  Pro Kampagne lassen sich **Ausgaben pro Taxi und Monat (brutto)** erfassen, z. B. die Zahlung an den
  Fahrzeughalter; daraus rechnet das Tool den **Ertrag** (Miete netto minus Ausgaben netto, brutto ÷ 1,2).
  Beim ersten Start sind Maxim (5 Taxis, Vertrag 05.09.2026–05.03.2028, 200 € und ab 06.03.2027 400 € pro Taxi) und Pangea (10 Taxis, ab 18.11.2026, 400 € pro Taxi, 200 € brutto Ausgaben pro Fahrzeug) angelegt,
  Außerdem die beendeten Verträge der Mozart Event Group (09.03.–05.11.2026, 300 € netto pro Auto): Tritschtratsch
  10 Autos (300 € brutto Ausgaben) und 2 Autos sowie Mozart Orchester 1 Auto (je 240 € brutto Ausgaben).
  Dazu Maxims alter Vertrag (05.10.2025–05.10.2026, 5 Autos à 500 €; Maxim fährt mit eigenen Autos, daher keine Ausgaben) und die Liste **Rechnungen** mit allen 2026
  verschickten Rechnungen laut Postfach (Status per Klick: unbekannt, offen, bezahlt; Summe und offene Beträge).
  **Stand Taxiads**: Kassabuch mit Einnahmen (verschickte Rechnungen) und Ausgaben (Eingangsrechnungen, über
  „Ausgabe erfassen“ eintragen), laufendem Stand und Kacheln inkl. Zahlungen an Fahrzeughalter.
  Die Spalte **Gewinn / Verlust** zeigt pro Kampagne und als Summe das Ergebnis im Kalenderjahr des Stichtags
  (Miete netto minus Ausgaben netto, anteilig nach Tagen, ohne Folierungskosten).
  Taxi-Nummern bitte prüfen. Ein Preiswechsel während der Laufzeit lässt sich mit **Neuer Preis ab** erfassen.

## Starten

Kein Server, keine Anmeldung, kein API-Schlüssel nötig.

- Einfach: Repository als ZIP herunterladen, entpacken, `index.html` doppelklicken.
- Oder lokal mit Node: `npm start` und dann http://localhost:8080 öffnen.
- Online: Die Dateien lassen sich auf jedem Webspace hochladen (z. B. unter `taxiads.at/kunden`)
  oder über GitHub Pages veröffentlichen.

Hinweis: Das Tool fragt Bezirk für Bezirk ab und zeigt die Treffer sofort an. Ein Bezirk dauert
je nach Auslastung des kostenlosen Overpass-Servers 10 bis 60 Sekunden, ganz Wien mit allen
Branchen also bis zu 15 Minuten. Ist der Server überlastet, versucht es das Tool automatisch
nochmal und meldet am Ende, welche Bezirke fehlen.

## Branchen anpassen

Alle Branchen, ihre Bewertung, Werbeform-Empfehlung und das Verkaufsargument stehen oben in
[`js/core.js`](js/core.js) in der Liste `BRANCHEN`. Neue Branche = neuer Eintrag mit
OpenStreetMap-Tags (siehe https://wiki.openstreetmap.org/wiki/Map_features).

## Tests

```
npm test
```

## Datenquelle

© OpenStreetMap-Mitwirkende (ODbL), abgefragt über die Overpass API. Nicht jede Firma hat in
OpenStreetMap Telefon oder E-Mail eingetragen; für diese gibt es den Google-Maps-Link in der Tabelle.
