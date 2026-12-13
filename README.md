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
8. **Liste für Mitarbeiter (Excel)**: Exportiert die angezeigten Firmen als `.xlsx` zum Ausfüllen.
   Mehrere Namen mit Komma eingeben, dann bekommt jeder eine eigene Datei; die Firmen werden reihum verteilt
   (jeder bekommt gute Leads). Blaue Spalten zum Ausfüllen (Status als Auswahlliste, Datum, Ansprechpartner,
   Ergebnis, nächster Termin), zweites Blatt mit Anleitung und Gesprächsleitfaden. Zugeteilte Firmen werden im
   Kunden-Finder vermerkt („→ Anna“), damit niemand dieselbe Firma zweimal bekommt.
9. **Dream 100**: Mit dem Stern ☆ vor einer Firma kommt sie in die Liste der 100 besten Wunschkunden
   (Methode nach Chet Holmes, siehe [`vertrieb/verkaufen-von-den-besten.md`](vertrieb/verkaufen-von-den-besten.md)).
   Jede Firma bekommt über rund 8 Wochen 8 Kontakte (Mail, Anruf, Foto, Rechenbeispiel, Besuch …).
   Der Reiter „⭐ Dream 100“ zeigt, wer heute dran oder überfällig ist und was zu tun ist.
   Nach dem Kontakt auf „✓ erledigt“ klicken, dann erscheint der nächste Schritt. Termine am Wochenende
   und in der Weihnachtspause (24.12.–6.1.) rutschen auf den nächsten Arbeitstag; ein eigener Termin
   lässt sich im Firmenfenster setzen. Nach den 8 Kontakten kommt alle 6 Wochen ein Lebenszeichen,
   bei Kunden nach 3 Monaten ein Anruf mit Frage nach Empfehlungen. Kontaktplan und Pausen stehen
   in `KONTAKTPLAN` und `PAUSEN` in [`js/core.js`](js/core.js). Auch diese Liste bleibt nur in diesem Browser gespeichert,
   daher regelmäßig als CSV sichern.
10. **Postfach-Abgleich**: Über „✉ Postfach-Abgleich laden“ (oben rechts über der Tabelle) eine JSON-Datei
   laden, die sagt, wen das Büro schon angeschrieben hat und wer schon Kunde ist. Jede Firma zeigt dann
   „✉ angeschrieben 9.12. · Antwort steht aus“, „↩ hat geantwortet“, „⚠ Mail kam zurück“ oder „★ schon Kunde“,
   mit einem Link zur Mail im Postfach. Der Status wird daraus vorbelegt (Kontaktiert, Interessiert,
   Kein Interesse, Kunde), ein selbst gesetzter Status hat Vorrang. Der Reiter „✉ Postfach“ listet alle
   angeschriebenen Firmen, auch die, die die Suche nicht findet (z. B. Messeveranstalter). Zugeordnet wird
   über die genaue E-Mail-Adresse, dieselbe Domain (bei Website oder Mail, nicht bei gmail, gmx, aon …)
   oder, bei Kunden, über den Namen. **Die Datei enthält Kundendaten und gehört nicht ins Repository**
   (siehe `.gitignore`); sie bleibt nur im Browser. Aufbau:
   `{ stand, postfach, kontakte: [{ email, firma, kategorie, datum, status: offen|auto|geantwortet|unzustellbar,
   antwortDatum, ergebnis, notiz, domains }], kunden: [{ name, namen, emails, domains, taxis }] }`.

## Starten

Kein Server, keine Anmeldung, kein API-Schlüssel nötig.

- Einfach: Repository als ZIP herunterladen, entpacken, `index.html` doppelklicken.
- Oder lokal mit Node: `npm start` und dann http://localhost:8080 öffnen.
- Online: Die Dateien lassen sich auf jedem Webspace hochladen (z. B. unter `taxiads.at/kunden`)
  oder über GitHub Pages veröffentlichen.

Hinweis: Das Tool fragt Bezirk für Bezirk ab und zeigt die Treffer sofort an. Ein Bezirk dauert
je nach Auslastung des kostenlosen Overpass-Servers 10 bis 60 Sekunden, ganz Wien mit allen
Branchen also bis zu 15 Minuten. Ist ein Server überlastet, nimmt das Tool automatisch den nächsten
(overpass-api.de, overpass.private.coffee, maps.mail.ru, overpass.kumi.systems), versucht es sonst nochmal
und meldet am Ende, welche Bezirke fehlen und warum.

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

## Gestaltung

Farben, Logo und Schriften folgen der Taxi-Ads-CI von [taxiads.at](https://www.taxiads.at): Blau `#23AFFF`,
Schwarz, Weiß; Schriften Radio Canada und Inter (lokal in `vendor/fonts`, SIL Open Font License, ohne Google-Server).
Logo und Favicon liegen in `img/`. Karte: [basemap.at](https://www.basemap.at) (CC BY 4.0).
