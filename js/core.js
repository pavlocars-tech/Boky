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

    const lines = ["[out:json][timeout:180];"];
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
  function toCsv(leads, status) {
    const kopf = ["Score", "Name", "Branche", "Bezirk", "Adresse", "Telefon", "E-Mail", "Website", "Empfohlene Werbeform", "Kette", "Status", "Notiz", "OSM"];
    const rows = leads.map((l) => {
      const s = (status && status[l.id]) || {};
      return [l.score, l.name, l.branche, l.bezirk, l.adresse, l.telefon, l.email, l.website, l.werbeform.join(" / "), l.kette ? "ja" : "nein", s.status || "Neu", s.notiz || "", "https://www.openstreetmap.org/" + l.id];
    });
    return "﻿" + [kopf, ...rows].map((r) => r.map(csvZelle).join(";")).join("\r\n");
  }

  return { BEZIRKE, BRANCHEN, WERBEFORMEN, ANGEBOT, STANDARD_ABSENDER, buildQuery, bezirkAusPlz, parseErgebnisse, bewerte, anschreiben, toCsv };
});
