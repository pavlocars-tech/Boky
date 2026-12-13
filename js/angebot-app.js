/* Taxiads Angebotsrechner: Oberfläche */
(function () {
  "use strict";
  const C = window.TaxiadsCore;
  const A = window.TaxiadsAngebot;
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat-modus */ } },
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const datum = (s) => (s ? new Date(s + "T12:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
  const zahl = (n) => n.toLocaleString("de-AT");

  // --- Absender (gemeinsam mit dem Kunden-Finder) ----------------------
  const absender = Object.assign({}, C.STANDARD_ABSENDER, store.get("taxiads.absender", {}));
  ["name", "firma", "telefon", "email", "web"].forEach((k) => {
    const inp = $("#abs-" + k);
    inp.value = absender[k];
    inp.addEventListener("input", () => { absender[k] = inp.value; store.set("taxiads.absender", absender); render(); });
  });

  // --- Felder ----------------------------------------------------------
  A.AUSFUEHRUNG.forEach((name, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = name;
    $("#ausfuehrung").appendChild(o);
  });
  $("#ausfuehrung").value = "1";

  const FELDER = ["k-firma", "k-ansprechpartner", "k-adresse", "taxis", "monate", "start", "event", "pilot", "ausfuehrung", "folierung", "demontage-preis", "demontage", "gestaltung", "aufteilen", "nummer", "gueltig"];
  const werbeform = () => document.querySelector("input[name=werbeform]:checked").value;

  function naechsteNummer() {
    const jahr = new Date().getFullYear();
    const z = store.get("taxiads.angebotZaehler", {});
    const n = (z[jahr] || 0) + 1;
    z[jahr] = n;
    store.set("taxiads.angebotZaehler", z);
    return `TA-${jahr}-${String(n).padStart(3, "0")}`;
  }

  function produktionVorschlag() {
    const wf = werbeform();
    const st = Number($("#ausfuehrung").value);
    $("#folierung").value = A.PRODUKTION.folierung[wf][st];
    $("#demontage-preis").value = A.PRODUKTION.demontage[wf][st];
    spanne();
  }

  function spanne() {
    const wf = werbeform(), f = A.PRODUKTION.folierung[wf], d = A.PRODUKTION.demontage[wf];
    $("#produktion-spanne").textContent = `Richtwerte ${A.WERBEFORM_NAME[wf]}: Folierung ${zahl(f[0])}–${zahl(f[2])} €, Demontage ${zahl(d[0])}–${zahl(d[2])} € pro Taxi. Mit dem echten Angebot von Folienprofis überschreiben.`;
  }

  function speichern() {
    const s = { werbeform: werbeform() };
    FELDER.forEach((id) => { const el = $("#" + id); s[id] = el.type === "checkbox" ? el.checked : el.value; });
    store.set("taxiads.angebot", s);
  }

  function laden() {
    const s = store.get("taxiads.angebot", null);
    if (!s) {
      const start = new Date(); start.setDate(start.getDate() + 28);
      $("#start").value = iso(start);
      $("#nummer").value = naechsteNummer();
      produktionVorschlag();
      return;
    }
    const r = document.querySelector(`input[name=werbeform][value=${s.werbeform === "voll" ? "voll" : "teil"}]`);
    if (r) r.checked = true;
    FELDER.forEach((id) => {
      const el = $("#" + id);
      if (!(id in s)) return;
      if (el.type === "checkbox") el.checked = !!s[id]; else el.value = s[id];
    });
    spanne();
  }

  function eingaben() {
    return {
      werbeform: werbeform(),
      taxis: $("#taxis").value,
      monate: $("#monate").value,
      event: $("#event").checked,
      pilot: $("#pilot").checked,
      ausfuehrung: $("#ausfuehrung").value,
      folierungProTaxi: $("#folierung").value,
      demontage: $("#demontage").checked,
      demontageProTaxi: $("#demontage-preis").value,
      gestaltung: $("#gestaltung").value,
      aufteilen: $("#aufteilen").checked,
      start: $("#start").value,
      heute: iso(new Date()),
    };
  }

  function gueltigBis() {
    const d = new Date(); d.setDate(d.getDate() + (Number($("#gueltig").value) || 14));
    return iso(d);
  }

  let letzterText = { betreff: "", text: "" };

  function render() {
    const e = eingaben();
    const r = A.berechne(e);
    const kunde = { firma: $("#k-firma").value.trim(), ansprechpartner: $("#k-ansprechpartner").value.trim(), adresse: $("#k-adresse").value.trim() };
    const nummer = $("#nummer").value.trim();
    const bis = datum(gueltigBis());

    // Meldungen
    $("#meldungen").innerHTML =
      r.fehler.map((f) => `<p class="meldung fehler">${esc(f)}</p>`).join("") +
      r.hinweise.map((h) => `<p class="meldung tipp">${esc(h)}</p>`).join("");

    // Kennzahlen
    const kacheln = [
      ["Paket", r.paket.name, r.pilot ? `Pilotkunde: ${C.ANGEBOT.pilotRabatt} % im 1. Jahr` : r.paket.rabatt > 0 ? `${r.paket.rabatt} % Paketrabatt` : r.paket.rabatt < 0 ? "Event-Aufschlag +20 %" : "Listenpreis"],
      ["Preis pro Taxi/Monat", A.euro(r.preisProTaxi), r.pilot ? "Pilotpreis im 1. Jahr" : `Liste ${A.euro(r.listenpreis)}`],
      ["Miete pro Monat", A.euro2(r.mieteProMonat), `Miete gesamt ${A.euro2(r.miete)}`],
      ["Gesamt netto", A.euro2(r.netto), `brutto ${A.euro2(r.brutto)}`],
      ["Reichweite", `${zahl(r.reichweite.kontakte)}`, `Sichtkontakte · ${zahl(r.reichweite.km)} km`],
      ["Preis pro 1.000 Kontakte", A.euro2(r.reichweite.tkp), r.ersparnis > 0 ? `Kunde spart ${A.euro(r.ersparnis)} ggü. Liste` : "nur Miete gerechnet"],
    ];
    if (e.aufteilen && r.monate) kacheln.push(["Alles inklusive / Monat", A.euro2(r.allesProMonat), "Miete + Produktion umgelegt"]);
    $("#kacheln").innerHTML = kacheln.map(([t, w, s]) => `<div class="kachel"><div class="k-titel">${esc(t)}</div><div class="k-wert">${esc(w)}</div><div class="sub">${esc(s)}</div></div>`).join("");

    // Angebot zum Drucken
    const a = absender;
    $("#papier").innerHTML = `
      <div class="p-kopf">
        <div><img src="img/taxiads-logo.png" alt="Taxi Ads"><div class="sub">${esc(a.firma)}</div></div>
        <div class="p-meta">
          <div><b>Angebot ${esc(nummer)}</b></div>
          <div>Datum: ${esc(datum(iso(new Date())))}</div>
          <div>Gültig bis: ${esc(bis)}</div>
        </div>
      </div>
      <div class="p-an">
        ${kunde.firma ? `<b>${esc(kunde.firma)}</b><br>` : `<span class="sub">[Firma des Kunden]</span><br>`}
        ${kunde.ansprechpartner ? esc(kunde.ansprechpartner) + "<br>" : ""}
        ${kunde.adresse ? esc(kunde.adresse) : ""}
      </div>
      <h2>Angebot Taxiwerbung: ${esc(r.taxis)} Taxis mit ${esc(r.werbeformName)}</h2>
      <p>Laufzeit ${esc(r.monate)} ${r.monate === 1 ? "Monat" : "Monate"}${e.start ? `, Start ab ${esc(datum(e.start))}` : ""}. Die Taxis fahren rund um die Uhr durch ganz Wien.</p>
      <table class="p-tab">
        <thead><tr><th>Leistung</th><th class="r">Menge</th><th class="r">Einzelpreis</th><th class="r">Summe</th></tr></thead>
        <tbody>
          ${r.zeilen.map((z) => `<tr><td>${esc(z.text)}</td><td class="r">${esc(zahl(z.menge))} ${esc(z.einheit)}</td><td class="r">${esc(A.euro2(z.einzel))}</td><td class="r">${esc(A.euro2(z.summe))}</td></tr>`).join("")}
        </tbody>
        <tfoot>
          <tr><td colspan="3">Summe netto</td><td class="r">${A.euro2(r.netto)}</td></tr>
          <tr><td colspan="3">zzgl. ${A.UST} % USt</td><td class="r">${A.euro2(r.ust)}</td></tr>
          <tr class="gesamt"><td colspan="3">Gesamt brutto</td><td class="r">${A.euro2(r.brutto)}</td></tr>
        </tfoot>
      </table>
      ${e.aufteilen && r.monate >= 12 ? `<p class="p-box">Alles inklusive umgelegt: <b>${A.euro2(r.allesProMonat)}</b> netto pro Monat.</p>` : ""}
      <div class="p-reich">
        <div><b>${zahl(r.reichweite.km)} km</b><span>Fahrleistung</span></div>
        <div><b>${zahl(r.reichweite.kontakte)}</b><span>Sichtkontakte</span></div>
        <div><b>${A.euro2(r.reichweite.tkp)}</b><span>pro 1.000 Kontakte</span></div>
      </div>
      <p class="sub">Richtwerte pro Taxi: über ${zahl(A.REICHWEITE.km)} km und über ${zahl(A.REICHWEITE.kontakte)} Sichtkontakte im Monat.
      Miete wird monatlich verrechnet, Folierung, Montage und Demontage einmalig.${r.pilot ? " Pilotpreis im ersten Jahr gegen Nutzung von Name, Logo und Fotos als Referenz." : ""}</p>
      <div class="p-fuss">${[a.name, a.firma, a.telefon, a.email, a.web].filter(Boolean).map(esc).join(" · ")}</div>`;

    // E-Mail
    letzterText = A.angebotText(r, kunde, absender, { nummer, gueltigBis: bis, start: e.start ? datum(e.start) : "", aufteilen: e.aufteilen });
    $("#mail").href = `mailto:?subject=${encodeURIComponent(letzterText.betreff)}&body=${encodeURIComponent(letzterText.text)}`;
    document.title = `Angebot ${nummer}${kunde.firma ? " " + kunde.firma : ""} – Taxiads`;
    speichern();
  }

  // --- Ereignisse ------------------------------------------------------
  document.querySelectorAll("input[name=werbeform]").forEach((r) => r.addEventListener("change", () => { produktionVorschlag(); render(); }));
  $("#ausfuehrung").addEventListener("change", () => { produktionVorschlag(); render(); });
  FELDER.forEach((id) => $("#" + id).addEventListener("input", render));
  $("#event").addEventListener("change", () => {
    // Event: typisch 5 Taxis, 1 Monat, einfache Produktion
    if ($("#event").checked) {
      if (Number($("#taxis").value) < 5) $("#taxis").value = 5;
      if (Number($("#monate").value) >= 6) $("#monate").value = 1;
      $("#pilot").checked = false;
    } else if (Number($("#monate").value) < 6) $("#monate").value = 6;
    render();
  });
  $("#drucken").addEventListener("click", () => window.print());
  $("#kopieren").addEventListener("click", async () => {
    const t = `Betreff: ${letzterText.betreff}\n\n${letzterText.text}`;
    try { await navigator.clipboard.writeText(t); $("#kopieren").textContent = "Kopiert ✓"; }
    catch (err) { window.prompt("Text kopieren:", t); }
    setTimeout(() => { $("#kopieren").textContent = "E-Mail-Text kopieren"; }, 1500);
  });
  $("#neu").addEventListener("click", () => {
    ["k-firma", "k-ansprechpartner", "k-adresse"].forEach((id) => { $("#" + id).value = ""; });
    $("#nummer").value = naechsteNummer();
    render();
  });

  laden();
  render();
})();
