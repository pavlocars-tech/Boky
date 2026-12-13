/*
 * Taxiads Kunden-Finder: Kernlogik (Branchen, Abfrage, Bewertung, Export).
 * Läuft im Browser (window.TaxiadsCore) und in Node (require) für Tests.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TaxiadsCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Die 23 Wiener Bezirke, so wie sie in OpenStreetMap heißen.
  const BEZIRKE = [
    "Innere Stadt", "Leopoldstadt", "Landstraße", "Wieden", "Margareten",
    "Mariahilf", "Neubau", "Josefstadt", "Alsergrund", "Favoriten",
    "Simmering", "Meidling", "Hietzing", "Penzing", "Rudolfsheim-Fünfhaus",
    "Ottakring", "Hernals", "Währing", "Döbling", "Brigittenau",
    "Floridsdorf", "Donaustadt", "Liesing",
  ];

  // Werbeformen, die Taxiads derzeit verkauft. Die In-Car-Screens sind
  // pausiert, bis ihre Software wieder läuft: dann hier wieder aufnehmen.
  const WERBEFORMEN = {
    voll: "Vollfolierung",
    teil: "Teilfolierung",
  };

  // Standardpreise pro Taxi und Monat, netto, und das Pilotkunden-Angebot.
  // Ist das Pilotangebot vergeben oder abgelaufen: pilotAktiv auf false.
  const ANGEBOT = {
    preise: { teil: 499, voll: 749 },
    pilotAktiv: true,
    pilotRabatt: 20,
    pilotPlaetze: 5,
    pilotBis: "31. März 2027",
  };

  /*
   * Branchen: welche OSM-Tags gesucht werden, wie gut die Branche zu
   * Taxiwerbung passt (fit 0-40), welche Werbeform wir empfehlen und
   * mit welchem Argument man sie anspricht.
   */
  const BRANCHEN = [
    {
      id: "immobilien", name: "Immobilienmakler", fit: 38, werbeform: ["voll", "teil"],
      tags: [["office", "estate_agent"], ["shop", "estate_agent"]],
      argument: "Immobilien leben von Bekanntheit im Grätzl. Ein foliertes Taxi fährt Ihre Marke täglich durch genau die Bezirke, in denen Sie Objekte vermitteln.",
    },
    {
      id: "auto", name: "Autohäuser & Werkstätten", fit: 36, werbeform: ["voll", "teil"],
      tags: [["shop", "car"], ["shop", "car_repair"], ["shop", "tyres"], ["amenity", "car_wash"]],
      argument: "Autofahrer sehen Autowerbung am liebsten auf der Straße. Ein Taxi mit Ihrem Branding ist rund um die Uhr dort, wo Ihre Kunden unterwegs sind.",
    },
    {
      id: "gastro", name: "Restaurants & Cafés", fit: 32, werbeform: ["teil", "voll"],
      tags: [["amenity", "restaurant"], ["amenity", "cafe"], ["amenity", "fast_food"]],
      argument: "Wer in Wien unterwegs ist, entscheidet oft spontan, wo er isst. Ein Taxi mit Ihrem Lokal fährt mittags und abends genau dort, wo Hunger entsteht: in Ihrem Bezirk und in der Innenstadt.",
    },
    {
      id: "nachtleben", name: "Bars, Clubs & Nachtleben", fit: 34, werbeform: ["teil", "voll"],
      tags: [["amenity", "bar"], ["amenity", "pub"], ["amenity", "nightclub"]],
      argument: "Taxis sind abends und nachts das Verkehrsmittel des Nachtlebens. Ihre Werbung erreicht Ausgehpublikum direkt auf dem Weg in die Stadt.",
    },
    {
      id: "events", name: "Events, Kultur & Freizeit", fit: 33, werbeform: ["voll", "teil"],
      tags: [["amenity", "theatre"], ["amenity", "cinema"], ["amenity", "events_venue"], ["amenity", "casino"], ["tourism", "museum"], ["leisure", "escape_game"]],
      argument: "Für Veranstaltungen zählt kurzfristige, große Sichtbarkeit. Mehrere folierte Taxis machen Ihr Event in ganz Wien sichtbar, auch für Touristen.",
    },
    {
      id: "fahrschule", name: "Fahrschulen", fit: 35, werbeform: ["teil", "voll"],
      tags: [["amenity", "driving_school"], ["shop", "driving_school"]],
      argument: "Ihre Zielgruppe ist jung und mobil. Ein Taxi mit Ihrer Werbung ist sympathisch passend: wer bald selbst fährt, lernt bei Ihnen.",
    },
    {
      id: "fitness", name: "Fitness & Sport", fit: 28, werbeform: ["teil", "voll"],
      tags: [["leisure", "fitness_centre"], ["leisure", "sports_centre"], ["sport", "yoga"]],
      argument: "Neue Mitglieder kommen aus der Umgebung. Mit Taxiwerbung im eigenen Bezirk und den Nachbarbezirken sieht man Ihr Studio täglich.",
    },
    {
      id: "beauty", name: "Beauty, Kosmetik & Friseure", fit: 27, werbeform: ["teil", "voll"],
      tags: [["shop", "beauty"], ["shop", "hairdresser"], ["shop", "cosmetics"], ["shop", "massage"], ["amenity", "spa"]],
      argument: "Beauty ist ein Bild-Geschäft. Ein gut gestaltetes Taxi mit Ihrem Salon und Ihrer Adresse fällt im Grätzl auf und bleibt im Kopf, Tag für Tag.",
    },
    {
      id: "gesundheit", name: "Zahnärzte & Privatkliniken", fit: 24, werbeform: ["teil"],
      tags: [["amenity", "dentist"], ["amenity", "clinic"], ["healthcare", "dentist"], ["healthcare", "clinic"]],
      argument: "Privatleistungen brauchen Vertrauen und Bekanntheit. Eine dezente Teilfolierung mit Name und Leistung macht Ihre Praxis im ganzen Bezirk bekannt. (Standesrecht für Werbung beachten.)",
      hinweis: "Standesrecht beachten",
    },
    {
      id: "handwerk", name: "Handwerk & Dienstleister", fit: 30, werbeform: ["teil"],
      tags: [["craft", "electrician"], ["craft", "plumber"], ["craft", "carpenter"], ["craft", "painter"], ["craft", "roofer"], ["craft", "hvac"], ["craft", "locksmith"], ["shop", "locksmith"], ["craft", "gardener"]],
      argument: "Bei Notfällen und Aufträgen zählt, wer im Kopf ist. Eine Teilfolierung mit Telefonnummer fährt Ihre Nummer 10.000 km im Monat durch Wien.",
    },
    {
      id: "beratung", name: "Anwälte, Steuerberater & Versicherungen", fit: 22, werbeform: ["teil"],
      tags: [["office", "lawyer"], ["office", "tax_advisor"], ["office", "accountant"], ["office", "insurance"], ["office", "financial_advisor"]],
      argument: "Taxis fahren täglich durch Büroviertel, zu Gerichten und Betrieben. Eine seriöse Teilfolierung macht Ihre Kanzlei oder Beratung dort bekannt, wo Ihre Mandanten arbeiten.",
    },
    {
      id: "handel", name: "Handel (Mode, Möbel, Elektronik, Schmuck)", fit: 26, werbeform: ["teil", "voll"],
      tags: [["shop", "clothes"], ["shop", "furniture"], ["shop", "electronics"], ["shop", "mobile_phone"], ["shop", "jewelry"], ["shop", "optician"], ["shop", "shoes"], ["shop", "bicycle"]],
      argument: "Neue Filiale, Aktion oder Sale: Taxiwerbung bringt Ihr Geschäft in die Köpfe von Pendlern, Touristen und Einheimischen in ganz Wien.",
    },
    {
      id: "bildung", name: "Sprach- & Nachhilfeschulen", fit: 25, werbeform: ["teil", "voll"],
      tags: [["amenity", "language_school"], ["amenity", "music_school"], ["amenity", "prep_school"], ["office", "educational_institution"]],
      argument: "Expats, Studierende und Eltern sind in ganz Wien unterwegs. Ein Taxi mit Ihrer Schule fährt täglich an Unis, Schulen und Wohngebieten vorbei, genau dort, wo Ihre Kursteilnehmer sind.",
    },
    {
      id: "reisen", name: "Reisebüros & Tourismus", fit: 24, werbeform: ["teil", "voll"],
      tags: [["shop", "travel_agency"], ["tourism", "attraction"]],
      argument: "Taxis fahren täglich zum Flughafen, zu Bahnhöfen und Hotels. Mit Ihrer Werbung auf dem Taxi sehen Vielreisende und Touristen Ihr Angebot genau auf dem Weg in den Urlaub.",
    },
  ];

  const BRANCHE_BY_ID = Object.fromEntries(BRANCHEN.map((b) => [b.id, b]));

  function escapeOverpass(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  /* Baut eine Overpass-Abfrage für die gewählten Branchen und Bezirke. */
  function buildQuery(branchenIds, bezirke) {
    const branchen = branchenIds.map((id) => BRANCHE_BY_ID[id]).filter(Boolean);
    if (!branchen.length) throw new Error("Bitte mindestens eine Branche wählen.");
    const alleBezirke = !bezirke || !bezirke.length || bezirke.length === BEZIRKE.length;

    // Kleines Zeit- und Speicherlimit: ausgelastete Server nehmen solche Abfragen eher an.
    const lines = ["[out:json][timeout:90][maxsize:134217728];"];
    lines.push('area["name"="Wien"]["admin_level"="4"]["boundary"="administrative"]->.wien;');
    let filter = "";
    if (!alleBezirke) {
      const names = bezirke.filter((b) => BEZIRKE.includes(b)).map(escapeOverpass).join("|");
      filter = `["name"~"^(${names})$"]`;
    }
    lines.push(`rel(area.wien)["boundary"="administrative"]["admin_level"="9"]${filter}->.bezirke;`);
    // Pro Bezirk: erst den Bezirk ausgeben, dann seine Firmen. So weiß der
    // Parser bei jeder Firma, in welchem Bezirk sie liegt (auch ohne PLZ).
    lines.push("foreach.bezirke->.b(");
    lines.push("  .b out tags;");
    lines.push("  .b map_to_area->.a;");
    lines.push("  (");
    // Pro Schlüssel eine Zeile mit allen Werten: viel schneller als eine
    // Zeile pro Tag-Kombination.
    const proKey = new Map();
    for (const b of branchen) {
      for (const [k, v] of b.tags) {
        if (!proKey.has(k)) proKey.set(k, new Set());
        proKey.get(k).add(v);
      }
    }
    for (const [k, werte] of proKey) {
      lines.push(`    nwr["${k}"~"^(${[...werte].join("|")})$"]["name"](area.a);`);
    }
    lines.push("  );");
    lines.push("  out center tags;");
    lines.push(");");
    return lines.join("\n");
  }

  /* Postleitzahl 1XX0 -> Bezirk (1010 = Innere Stadt, 1230 = Liesing). */
  function bezirkAusPlz(plz) {
    const m = /^1(\d\d)0$/.exec(String(plz || "").trim());
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return n >= 1 && n <= 23 ? BEZIRKE[n - 1] : null;
  }

  function brancheFuer(tags) {
    for (const b of BRANCHEN) {
      for (const [k, v] of b.tags) if (tags[k] === v) return b;
    }
    return null;
  }

  function first(tags, keys) {
    for (const k of keys) if (tags[k]) return String(tags[k]).split(";")[0].trim();
    return "";
  }

  function normalizeUrl(u) {
    if (!u) return "";
    return /^https?:\/\//i.test(u) ? u : "https://" + u;
  }

  /*
   * Bewertung 0-100: wie vielversprechend ist der Kontakt für Taxiads?
   * Gibt Punkte und die Gründe zurück, damit es nachvollziehbar bleibt.
   */
  function bewerte(lead, branche) {
    const gruende = [];
    let score = branche.fit;
    gruende.push(`Branche passt (${branche.fit})`);
    if (lead.telefon) { score += 12; gruende.push("Telefon vorhanden (+12)"); }
    if (lead.email) { score += 12; gruende.push("E-Mail vorhanden (+12)"); }
    if (lead.website) { score += 10; gruende.push("Website vorhanden (+10)"); }
    if (!lead.kette) { score += 10; gruende.push("Lokaler Betrieb, Chef entscheidet selbst (+10)"); }
    else gruende.push("Kette: Zentrale/Marketing ansprechen (+0)");
    if (lead.oeffnungszeiten && /24\/7|(2[2-4]|0[0-5]):\d\d/.test(lead.oeffnungszeiten)) {
      score += 6; gruende.push("Spät geöffnet, passt zu 24h-Taxiwerbung (+6)");
    }
    if (lead.social) { score += 4; gruende.push("Aktiv auf Social Media (+4)"); }
    return { score: Math.min(100, score), gruende };
  }

  /* Wandelt die Overpass-Antwort in eine Liste von Leads um. */
  function parseErgebnisse(json, gewaehlteBezirke) {
    const out = [];
    const seen = new Set();
    let aktuellerBezirk = "";
    for (const el of (json && json.elements) || []) {
      const t = el.tags || {};
      if (el.type === "relation" && t.admin_level === "9" && t.boundary === "administrative") {
        aktuellerBezirk = BEZIRKE.includes(t.name) ? t.name : "";
        continue;
      }
      if (!t.name) continue;
      const branche = brancheFuer(t);
      if (!branche) continue;
      const lat = el.lat != null ? el.lat : el.center && el.center.lat;
      const lon = el.lon != null ? el.lon : el.center && el.center.lon;
      const plz = t["addr:postcode"] || "";
      const strasse = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" ");
      const lead = {
        id: `${el.type}/${el.id}`,
        name: t.name,
        brancheId: branche.id,
        branche: branche.name,
        art: Object.entries(t).filter(([k]) => ["amenity", "shop", "office", "craft", "leisure", "tourism", "healthcare"].includes(k)).map(([, v]) => v)[0] || "",
        bezirk: aktuellerBezirk || bezirkAusPlz(plz) || (gewaehlteBezirke && gewaehlteBezirke.length === 1 ? gewaehlteBezirke[0] : ""),
        adresse: [strasse, [plz, t["addr:city"] || (plz ? "Wien" : "")].filter(Boolean).join(" ")].filter(Boolean).join(", "),
        telefon: first(t, ["phone", "contact:phone", "contact:mobile", "mobile"]),
        email: first(t, ["email", "contact:email"]),
        website: normalizeUrl(first(t, ["website", "contact:website", "url"])),
        social: first(t, ["contact:instagram", "contact:facebook", "instagram", "facebook"]),
        oeffnungszeiten: t.opening_hours || "",
        kette: Boolean(t.brand || t["brand:wikidata"]),
        lat, lon,
        werbeform: branche.werbeform.map((w) => WERBEFORMEN[w]),
        hinweis: branche.hinweis || "",
      };
      // Gleiche Firma doppelt (Punkt + Gebäude)? Nur einmal zeigen.
      const dedupe = (lead.name + "|" + (strasse || `${(lat || 0).toFixed(3)},${(lon || 0).toFixed(3)}`)).toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const b = bewerte(lead, branche);
      lead.score = b.score;
      lead.gruende = b.gruende;
      out.push(lead);
    }
    out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "de"));
    return out;
  }

  const STANDARD_ABSENDER = {
    name: "Boris",
    firma: "Taxiads (PavloCars KG)",
    telefon: "+43 676 921 79 60",
    email: "office@taxiads.at",
    web: "https://www.taxiads.at/",
  };

  /* Erzeugt einen persönlichen Erstkontakt-Text für einen Lead. */
  function anschreiben(lead, absender) {
    const a = Object.assign({}, STANDARD_ABSENDER, absender || {});
    const b = BRANCHE_BY_ID[lead.brancheId];
    const wf = lead.werbeform[0];
    const ort = lead.bezirk ? ` im ${BEZIRKE.indexOf(lead.bezirk) + 1}. Bezirk` : " in Wien";
    const betreff = `Ihre Werbung auf Wiener Taxis: ${lead.name}`;
    const fakten = `Ein Taxi mit ${wf} fährt über 10.000 km im Monat durch Wien, ist rund um die Uhr unterwegs und kommt auf über 300.000 Sichtkontakte im Monat.`;
    const preise = `Die Teilfolierung gibt es ab ${ANGEBOT.preise.teil} € pro Taxi und Monat, die Vollfolierung ab ${ANGEBOT.preise.voll} € (netto).`;
    const pilot = ANGEBOT.pilotAktiv
      ? `Für die ersten ${ANGEBOT.pilotPlaetze} Wiener Betriebe, die bis ${ANGEBOT.pilotBis} starten, gibt es im ersten Jahr ${ANGEBOT.pilotRabatt} % Rabatt.`
      : "";
    const text = [
      "Sehr geehrte Damen und Herren,",
      "",
      `ich melde mich von ${a.firma}. Wir bringen Werbung von Wiener Betrieben auf Taxis, und ${lead.name}${ort} ist mir als sehr passend aufgefallen.`,
      "",
      b ? b.argument : "",
      "",
      fakten + " Die Bezirke können Sie gezielt wählen.",
      "",
      `Für ${lead.name} würde ich ${lead.werbeform.join(" oder ")} vorschlagen. ${preise}${pilot ? " " + pilot : ""}`,
      "",
      `Darf ich Ihnen in einem kurzen Telefonat (10 Minuten) zeigen, wie das für Sie aussehen könnte?`,
      "",
      "Mit freundlichen Grüßen",
      a.name,
      a.firma,
      a.telefon,
      a.email,
      a.web,
    ].filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
    return { betreff, text };
  }

  function csvZelle(v) {
    const s = v == null ? "" : String(v);
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /* CSV für Excel (Semikolon, UTF-8 mit BOM). */
  /* Mit dream (und heute) kommen Spalten für die Dream-100-Liste dazu. */
  function toCsv(leads, status, dream, heute) {
    const kopf = ["Score", "Name", "Branche", "Bezirk", "Adresse", "Telefon", "E-Mail", "Website", "Empfohlene Werbeform", "Kette", "Status", "Notiz", "OSM", "Mitarbeiter"];
    if (dream) kopf.push("Dream 100", "Kontakte", "Nächster Kontakt", "Nächster Schritt");
    const rows = leads.map((l) => {
      const s = (status && status[l.id]) || {};
      const zeile = [l.score, l.name, l.branche, l.bezirk, l.adresse, l.telefon, l.email, l.website, l.werbeform.join(" / "), l.kette ? "ja" : "nein", s.status || "Neu", s.notiz || "", (/^(node|way|relation)\//.test(l.id) ? "https://www.openstreetmap.org/" + l.id : ""), s.mitarbeiter || ""];
      return dream ? zeile.concat(csvZeileDream(l, dream, status, heute)) : zeile;
    });
    return "﻿" + [kopf, ...rows].map((r) => r.map(csvZelle).join(";")).join("\r\n");
  }

  /*
   * Dream 100 (nach Chet Holmes): die 100 besten Wunschkunden über rund
   * 8 Wochen mit 8 Kontakten ansprechen. "tag" = Tage nach dem ersten Kontakt;
   * der nächste Schritt wird ab dem letzten erledigten Kontakt gerechnet,
   * damit sich bei Verspätung nichts staut.
   */
  const DREAM_MAX = 100;
  const KONTAKTPLAN = [
    { tag: 0, art: "E-Mail", was: "Erstes Anschreiben schicken (Klick auf den Firmennamen)." },
    { tag: 2, art: "Anruf", was: "Nachtelefonieren. Einstieg: „Ist jetzt ein schlechter Moment?“ Dann Fragen stellen: Wie kommen Ihre Kunden heute auf Sie?" },
    { tag: 9, art: "E-Mail", was: "Foto eines folierten Taxis schicken (Musterauto), ein, zwei Sätze dazu." },
    { tag: 16, art: "Anruf", was: "Nach dem Bedarf fragen: Wo werben Sie derzeit? Was bringt Ihnen ein neuer Auftrag im Schnitt?" },
    { tag: 25, art: "E-Mail", was: "Rechenbeispiel schicken: 10.000+ km und 300.000+ Sichtkontakte im Monat, Kosten pro Sichtkontakt." },
    { tag: 35, art: "Besuch", was: "Einladen, sich ein foliertes Taxi anzuschauen, oder mit dem Taxi vorbeifahren." },
    { tag: 45, art: "Anruf", was: "Angebot (und Pilotfrist, falls noch aktiv) nennen: „Wäre es eine schlechte Idee, wenn ich Ihnen ein Angebot schicke?“" },
    { tag: 56, art: "E-Mail", was: "Letzte Mail der Reihe: „Haben Sie das Thema Taxiwerbung aufgegeben?“" },
  ];
  const LEBENSZEICHEN_TAGE = 42; // danach alle 6 Wochen ein kurzes Lebenszeichen (Joe Girard)
  const KUNDE_TAGE = 90; // Kunden nach 3 Monaten anrufen und nach Empfehlungen fragen
  // Zeiten ohne Akquise: Fälligkeiten rutschen auf den Tag danach.
  const PAUSEN = [{ von: "2026-12-24", bis: "2027-01-06" }];

  function plusTage(iso, n) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /* Verschiebt ein Datum aus Pausen und Wochenenden auf den nächsten Arbeitstag. */
  function arbeitstag(iso) {
    let d = iso;
    for (let i = 0; i < 60; i++) {
      const pause = PAUSEN.find((p) => d >= p.von && d <= p.bis);
      if (pause) { d = plusTage(pause.bis, 1); continue; }
      const wt = new Date(d + "T00:00:00Z").getUTCDay();
      if (wt === 6) { d = plusTage(d, 2); continue; }
      if (wt === 0) { d = plusTage(d, 1); continue; }
      break;
    }
    return d;
  }

  /* Legt einen Eintrag für die Dream-100-Liste an (mit Kopie der Firmendaten,
     damit die Liste auch ohne neue Suche funktioniert). */
  function dreamEintrag(lead, heute) {
    const felder = ["id", "name", "brancheId", "branche", "bezirk", "adresse", "telefon", "email", "website", "kette", "lat", "lon", "werbeform", "hinweis", "score", "gruende"];
    const kopie = {};
    felder.forEach((f) => { kopie[f] = lead[f]; });
    return { lead: kopie, hinzugefuegt: heute, kontakte: [], naechsterManuell: "" };
  }

  /* Nächster fälliger Schritt für einen Eintrag, oder null (kein Interesse). */
  function naechsterSchritt(eintrag, status, heute) {
    if (status === "Kein Interesse") return null;
    const k = eintrag.kontakte || [];
    const letzter = k.length ? k[k.length - 1].datum : null;
    let schritt;
    if (status === "Kunde") {
      schritt = { nr: null, art: "Anruf", was: "Fragen, wie es läuft, und nach 2–3 Firmen fragen, die das auch interessieren könnte.", faellig: plusTage(letzter || eintrag.hinzugefuegt, KUNDE_TAGE) };
    } else if (k.length < KONTAKTPLAN.length) {
      const p = KONTAKTPLAN[k.length];
      const faellig = letzter ? plusTage(letzter, p.tag - KONTAKTPLAN[k.length - 1].tag) : eintrag.hinzugefuegt;
      schritt = { nr: k.length + 1, art: p.art, was: p.was, faellig };
    } else {
      schritt = { nr: null, art: "E-Mail", was: "Lebenszeichen: kurzes Update (neues Taxi, freie Plätze), ohne Verkaufsdruck.", faellig: plusTage(letzter, LEBENSZEICHEN_TAGE) };
    }
    schritt.faellig = eintrag.naechsterManuell || arbeitstag(schritt.faellig);
    schritt.ueberfaellig = schritt.faellig < heute;
    schritt.heuteFaellig = schritt.faellig === heute;
    return schritt;
  }

  /* Hält einen erledigten Kontakt fest. Ein manuell gesetzter Termin ist damit erledigt. */
  function kontaktErfassen(eintrag, datum, art, notiz) {
    const kontakte = (eintrag.kontakte || []).concat([{ datum, art, notiz: notiz || "" }]);
    return Object.assign({}, eintrag, { kontakte, naechsterManuell: "" });
  }

  /* Zahlen für die Übersicht. */
  function dreamUebersicht(dream, status, heute) {
    const eintraege = Object.values(dream || {});
    let faellig = 0, ueberfaellig = 0;
    eintraege.forEach((e) => {
      const s = naechsterSchritt(e, ((status || {})[e.lead.id] || {}).status, heute);
      if (s && s.ueberfaellig) ueberfaellig++;
      else if (s && s.heuteFaellig) faellig++;
    });
    return { anzahl: eintraege.length, frei: Math.max(0, DREAM_MAX - eintraege.length), faellig, ueberfaellig };
  }

  function csvZeileDream(l, dream, status, heute) {
    const e = dream && dream[l.id];
    if (!e) return ["nein", "", "", ""];
    const s = naechsterSchritt(e, ((status || {})[l.id] || {}).status, heute);
    return ["ja", (e.kontakte || []).length, s ? s.faellig : "", s ? `${s.art}: ${s.was}` : ""];
  }

  /*
   * Excel-Liste für Mitarbeiter: Firmendaten plus gelbe Spalten zum Ausfüllen
   * (Status als Auswahlliste) und ein Blatt mit Anleitung und Gesprächsleitfaden.
   * Ergebnis ist die Beschreibung für TaxiadsXlsx.build().
   */
  const STATUSWERTE = ["Neu", "Kontaktiert", "Interessiert", "Kunde", "Kein Interesse"];

  function mitarbeiterMappe(leads, status, opts) {
    const o = Object.assign({ mitarbeiter: "", heute: "", bis: "", absender: STANDARD_ABSENDER }, opts || {});
    const a = Object.assign({}, STANDARD_ABSENDER, o.absender || {});
    const datum = (iso) => iso ? `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
    const columns = [
      { header: "Nr", width: 5 },
      { header: "Score", width: 7 },
      { header: "Firma", width: 30, wrap: true },
      { header: "Branche", width: 20, wrap: true },
      { header: "Bezirk", width: 16 },
      { header: "Adresse", width: 28, wrap: true },
      { header: "Telefon", width: 18 },
      { header: "E-Mail", width: 28 },
      { header: "Website", width: 26 },
      { header: "Empfohlen", width: 24, wrap: true },
      { header: "Mitarbeiter", width: 14, fill: true },
      { header: "Status", width: 15, fill: true },
      { header: "Datum Kontakt", width: 14, fill: true },
      { header: "Ansprechpartner", width: 20, fill: true },
      { header: "Ergebnis / Notiz", width: 42, fill: true, wrap: true },
      { header: "Nächster Termin", width: 15, fill: true },
      { header: "ID (nicht ändern)", width: 16 },
    ];
    const rows = leads.map((l, i) => {
      const s = (status && status[l.id]) || {};
      return [i + 1, l.score, l.name, l.branche, l.bezirk, l.adresse, l.telefon, l.email,
        (l.website || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), (l.werbeform || []).join(" / "),
        o.mitarbeiter, s.status || "Neu", "", "", s.notiz || "", "", l.id];
    });
    const pilot = ANGEBOT.pilotAktiv
      ? ` Pilotangebot: Die ersten ${ANGEBOT.pilotPlaetze} Wiener Betriebe, die bis ${ANGEBOT.pilotBis} starten, bekommen im ersten Jahr ${ANGEBOT.pilotRabatt} % Rabatt.` : "";
    const T = 5; // Titelstil
    const text = (t, stil) => { const r = [t]; if (stil != null) r.style = [stil]; return r; };
    const anleitung = [
      text(`Taxiads – Anrufliste${o.mitarbeiter ? " für " + o.mitarbeiter : ""}`, T),
      text(`Erstellt am ${datum(o.heute)}, ${leads.length} Firmen.${o.bis ? ` Bitte ausgefüllt bis ${datum(o.bis)} an ${a.email} zurückschicken.` : ` Ausgefüllt bitte an ${a.email} zurückschicken.`}`),
      text(""),
      text("So füllst du die Liste aus", T),
      text("1. Blatt „Leads“: Nur die gelben Spalten ausfüllen – Status (Auswahlliste), Datum Kontakt, Ansprechpartner, Ergebnis / Notiz, Nächster Termin."),
      text("2. Die Spalte „ID“ nicht ändern, damit wir die Liste wieder einlesen können. Mit dem Filter in der Kopfzeile kannst du nach Bezirk oder Branche sortieren."),
      text("3. Status: Kontaktiert = gesprochen oder Mail geschickt · Interessiert = will Angebot oder Termin · Kunde = unterschrieben · Kein Interesse = klares Nein."),
      text("4. Nicht erreicht? Status lassen, in „Ergebnis / Notiz“ „nicht erreicht“ und das Datum schreiben und später nochmal anrufen (am besten 9–11 Uhr)."),
      text(""),
      text("Gesprächsleitfaden", T),
      text("Einstieg: „Grüß Gott, [dein Name] von Taxiads. Ist jetzt ein schlechter Moment für zwei Minuten?“"),
      text("Erst fragen, dann erzählen: Wie kommen Ihre Kunden heute auf Sie? Wo werben Sie derzeit? Was bringt Ihnen ein neuer Auftrag im Schnitt?"),
      text("Kern: Ein Taxi mit Ihrer Werbung fährt über 10.000 km im Monat durch Wien, rund um die Uhr, und kommt auf über 300.000 Sichtkontakte im Monat."),
      text(`Preise (netto, pro Taxi und Monat): Teilfolierung ab ${ANGEBOT.preise.teil} €, Vollfolierung ab ${ANGEBOT.preise.voll} €. Folierung und Montage einmalig extra.${pilot}`),
      text("Einwand „zu teuer“: „Wie müsste so ein Angebot aussehen, damit es für Sie passt?“ – oder kleiner starten, z. B. mit 3 Taxis."),
      text("Einwand „Bringt das was?“: „In London werben Marken wie Disney+, Samsung und Netflix seit Jahren auf Taxis – genau dort, wo die Kunden unterwegs sind.“"),
      text("Einwand „Schicken Sie mal was“: „Mache ich heute noch. Darf ich am Donnerstag kurz nachfragen?“"),
      text("Ende: Immer einen nächsten Schritt ausmachen (Angebot schicken, Rückruf am …) und unter „Nächster Termin“ eintragen."),
      text(""),
      text(`Fragen? ${a.name}, ${a.telefon}, ${a.email}`),
    ];
    return {
      sheets: [
        { name: "Leads", columns, rows, freeze: true, autofilter: true, lists: [{ col: 11, values: STATUSWERTE, extraRows: 200 }] },
        { name: "Anleitung", columns: [{ header: "", width: 120, wrap: true }], rows: anleitung, noHeader: true },
      ],
    };
  }

  /* Verteilt Leads reihum auf Mitarbeiter, damit jeder gute und weniger gute bekommt.
     proKopf (optional) begrenzt die Anzahl je Mitarbeiter. */
  function aufteilen(leads, namen, proKopf) {
    const out = {};
    namen.forEach((n) => { out[n] = []; });
    if (!namen.length) return out;
    const max = proKopf > 0 ? proKopf : Infinity;
    let i = 0;
    for (const l of leads) {
      if (namen.every((n) => out[n].length >= max)) break;
      const n = namen[i % namen.length];
      out[n].push(l);
      i++;
    }
    return out;
  }

  /* --- Mail-Abgleich ----------------------------------------------------
     Eine JSON-Datei (nicht im Repository, sie enthält Kundendaten) sagt,
     wen das Büro schon angeschrieben hat und wer schon Kunde ist:
     { stand, postfach, kontakte: [{ email, firma, kategorie, datum,
       status: "offen"|"auto"|"geantwortet"|"unzustellbar", antwortDatum,
       ergebnis: "interessiert"|"kein Interesse"|"", notiz }],
       kunden: [{ name, namen: [], emails: [], domains: [], taxis, seit }] } */
  const FREEMAIL = ["gmail.com", "googlemail.com", "gmx.at", "gmx.net", "gmx.de", "chello.at", "aon.at", "a1.net",
    "yahoo.com", "yahoo.de", "hotmail.com", "outlook.com", "live.com", "live.at", "icloud.com", "me.com", "web.de", "t-online.de", "kabsi.at", "utanet.at"];
  const MAILSTATUS_TEXT = { offen: "Antwort steht aus", auto: "Antwort steht aus (Auto-Antwort)", geantwortet: "hat geantwortet", unzustellbar: "Mail kam zurück" };

  const kleinMail = (e) => String(e || "").trim().toLowerCase();
  function domainVon(x) {
    let s = String(x || "").trim().toLowerCase();
    if (!s) return "";
    if (s.includes("@") && !s.includes("/")) s = s.split("@").pop();
    s = s.replace(/^[a-z]+:\/\//, "").split(/[\/?#:]/)[0].replace(/^www\./, "");
    return s;
  }
  function firmenName(n) {
    return String(n || "").toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/\b(gmbh|gesmbh|gesellschaft m\.?b\.?h\.?|e\.u\.|eu|kg|og|ag|co|wien|vienna)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  const wortDrin = (text, wort) => wort && new RegExp(`(^| )${wort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`).test(text);

  /* Baut aus der JSON-Datei Nachschlagetabellen. */
  function mailIndex(daten) {
    const idx = { mail: {}, domain: {}, name: {}, kunden: [], kontakte: [], stand: "", postfach: "" };
    if (!daten) return idx;
    idx.stand = daten.stand || "";
    idx.postfach = daten.postfach || "";
    (daten.kontakte || []).forEach((k) => {
      if (!k || !k.email) return;
      const e = Object.assign({}, k, { email: kleinMail(k.email) });
      idx.kontakte.push(e);
      idx.mail[e.email] = e;
      const d = domainVon(e.email);
      if (d && !FREEMAIL.includes(d) && !idx.domain[d]) idx.domain[d] = e;
      (e.domains || []).forEach((x) => { const dd = domainVon(x); if (dd && !FREEMAIL.includes(dd)) idx.domain[dd] = e; });
      const n = firmenName(e.firma);
      if (n.length >= 5 && !idx.name[n]) idx.name[n] = e;
    });
    (daten.kunden || []).forEach((k) => {
      if (!k) return;
      idx.kunden.push({
        name: k.name || "",
        taxis: k.taxis || 0,
        seit: k.seit || "",
        emails: (k.emails || (k.email ? [k.email] : [])).map(kleinMail),
        domains: (k.domains || []).map(domainVon).filter((d) => d && !FREEMAIL.includes(d)),
        namen: (k.namen || (k.name ? [k.name] : [])).map(firmenName).filter(Boolean),
      });
    });
    return idx;
  }

  /* Was weiß das Postfach über diesen Lead? { kunde, kontakt } (beides oder null). */
  function mailInfo(lead, idx) {
    const leer = { kunde: null, kontakt: null };
    if (!lead || !idx) return leer;
    const email = kleinMail(lead.email);
    const domains = [domainVon(lead.email), domainVon(lead.website)].filter((d) => d && !FREEMAIL.includes(d));
    const name = firmenName(lead.name);
    const kunde = idx.kunden.find((k) =>
      (email && k.emails.includes(email)) ||
      domains.some((d) => k.domains.includes(d)) ||
      k.namen.some((n) => wortDrin(name, n))) || null;
    const kontakt = (email && idx.mail[email]) || domains.map((d) => idx.domain[d]).find(Boolean) || (name && idx.name[name]) || null;
    return { kunde, kontakt };
  }

  /* Status aus dem Postfach, falls im Kunden-Finder noch keiner gesetzt ist. */
  function statusAusMail(info) {
    if (!info) return "";
    if (info.kunde) return "Kunde";
    const k = info.kontakt;
    if (!k) return "";
    if (k.status === "geantwortet") return /kein/i.test(k.ergebnis || "") ? "Kein Interesse" : "Interessiert";
    return "Kontaktiert";
  }

  /* Kurzer Text für die Tabelle, z. B. „angeschrieben 9.12. · Antwort steht aus“. */
  function mailText(k) {
    if (!k) return "";
    const tag = (iso) => iso ? `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.` : "";
    if (k.status === "geantwortet") return `angeschrieben ${tag(k.datum)} · hat geantwortet ${tag(k.antwortDatum)}`.trim();
    return `angeschrieben ${tag(k.datum)} · ${MAILSTATUS_TEXT[k.status] || MAILSTATUS_TEXT.offen}`;
  }

  /* Kontakte aus dem Postfach als Zeilen für die Tabelle (auch Firmen, die die Suche nicht kennt). */
  function mailLeads(idx) {
    return (idx ? idx.kontakte : []).map((k) => ({
      id: "mail:" + k.email,
      name: k.firma || k.email,
      brancheId: "",
      branche: k.kategorie || "",
      bezirk: "",
      adresse: "",
      telefon: k.telefon || "",
      email: k.email,
      website: k.website || "",
      kette: false,
      werbeform: ["Teilfolierung", "Vollfolierung"],
      hinweis: "",
      score: null,
      gruende: [mailText(k)],
    })).concat((idx ? idx.kunden : []).map((k) => ({
      id: "kunde:" + firmenName(k.name).replace(/ /g, "-"),
      name: k.name,
      brancheId: "",
      branche: "Kunde",
      bezirk: "",
      adresse: "",
      telefon: "",
      email: k.emails[0] || "",
      website: k.domains[0] ? "https://" + k.domains[0] : "",
      kette: false,
      werbeform: [],
      hinweis: k.taxis ? `${k.taxis} Taxis` : "",
      score: null,
      gruende: ["Bestehender Kunde"],
    })));
  }

  return {
    FREEMAIL, MAILSTATUS_TEXT, domainVon, firmenName, mailIndex, mailInfo, statusAusMail, mailText, mailLeads,
    STATUSWERTE, mitarbeiterMappe, aufteilen,
    BEZIRKE, BRANCHEN, WERBEFORMEN, ANGEBOT, STANDARD_ABSENDER, buildQuery, bezirkAusPlz, parseErgebnisse, bewerte, anschreiben, toCsv,
    DREAM_MAX, KONTAKTPLAN, PAUSEN, plusTage, arbeitstag, dreamEintrag, naechsterSchritt, kontaktErfassen, dreamUebersicht,
  };
});
