# Angebot Le Cru (TA-2026-1209-01)

- `angebot.html`: Quelle, 10 Seiten im Format 1920 × 1080 (Aufbau wie die Folienprofis-Angebote, CI von TaxiAds).
- `TaxiAds_Angebot_TA-2026-1209-01_Le_Cru.pdf`: fertiges PDF.
- `img/viz_*.jpg`: Visualisierungen auf TaxiAds-Fotos, mit Higgsfield erstellt.

PDF neu erzeugen: `angebot.html` in Chrome öffnen und als PDF drucken (Hintergrundgrafiken an),
oder mit Playwright `page.pdf({width:'1920px',height:'1080px',printBackground:true})`.

## Rabatt einstellen

`angebot.html` in Chrome öffnen. Oben rechts im Feld „Rabatt einstellen“ einen Wert eintragen:
`10 %` für Prozent oder `500` für einen festen Betrag in Euro, `0` für keinen Rabatt.
Die Bezeichnung ist frei wählbar (z. B. „Einführungsrabatt“). Der Rabatt erscheint als eigene Position
und gilt für jede Variante; alle Summen, USt. und Brutto rechnen sich neu.
Dann „Als PDF speichern“: Ziel „Als PDF speichern“, Ränder „Keine“, Hintergrundgrafiken an.
Das Feld selbst wird nicht gedruckt.
