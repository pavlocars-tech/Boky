/* Taxiads Kunden-Finder: Oberfläche */
(function () {
  "use strict";
  const C = window.TaxiadsCore;
  const $ = (s) => document.querySelector(s);
  // Mehrere öffentliche Overpass-Server: ist einer ausgelastet, kommt der nächste dran.
  const ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  let letzterServerFehler = "";
  const STATUS = ["Neu", "Kontaktiert", "Interessiert", "Kunde", "Kein Interesse"];
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat-modus */ } },
  };

  let leads = [];
  let statusMap = store.get("taxiads.status", {});
  let dreamMap = store.get("taxiads.dream", {});
  // Mail-Abgleich: wer wurde aus dem Büro-Postfach angeschrieben, wer ist schon Kunde.
  // Die Daten kommen aus einer JSON-Datei, die man selbst lädt (nie im Repository).
  let mailDaten = store.get("taxiads.mails", null);
  let mailIdx = C.mailIndex(mailDaten);
  let infoCache = new Map();
  let ansicht = "suche";
  let sortKey = "score";
  let sortDir = -1;
  let map = null;
  let markerLayer = null;
  let aktiv = null;

  const pad = (n) => String(n).padStart(2, "0");
  const heute = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const datumDe = (iso) => iso ? `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
  function infoVon(id, lead) {
    if (!infoCache.has(id)) infoCache.set(id, C.mailInfo(lead || findeLead(id), mailIdx));
    return infoCache.get(id);
  }
  // Selbst gesetzter Status hat Vorrang, sonst zählt, was das Postfach weiß.
  const statusVon = (id, lead) => (statusMap[id] || {}).status || C.statusAusMail(infoVon(id, lead)) || "Neu";
  const schrittVon = (id) => dreamMap[id] ? C.naechsterSchritt(dreamMap[id], statusVon(id), heute()) : null;
  function speichereDream() { store.set("taxiads.dream", dreamMap); }

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // --- Filter aufbauen -------------------------------------------------
  function checkbox(container, value, label, checked, extra) {
    const l = document.createElement("label");
    l.innerHTML = `<input type="checkbox" value="${esc(value)}" ${checked ? "checked" : ""}> <span>${esc(label)}</span>${extra || ""}`;
    container.appendChild(l);
  }
  const gespeichert = store.get("taxiads.auswahl", null);
  const top = C.BRANCHEN.filter((b) => b.fit >= 30).map((b) => b.id);
  C.BRANCHEN.slice().sort((a, b) => b.fit - a.fit).forEach((b) => {
    const on = gespeichert ? gespeichert.branchen.includes(b.id) : top.includes(b.id);
    checkbox($("#branchen"), b.id, b.name, on, `<span class="fit" title="Wie gut passt die Branche zu Taxiwerbung">${"●".repeat(Math.round(b.fit / 10))}</span>`);
  });
  C.BEZIRKE.forEach((name, i) => {
    const on = gespeichert ? gespeichert.bezirke.includes(name) : name === "Leopoldstadt";
    checkbox($("#bezirke"), name, `${i + 1}. ${name}`, on);
  });

  const ausgewaehlt = (sel) => [...document.querySelectorAll(`${sel} input:checked`)].map((i) => i.value);

  document.querySelectorAll("[data-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [grp, mode] = btn.dataset.select.split(":");
      document.querySelectorAll(`#${grp} input`).forEach((i) => {
        i.checked = mode === "all" || (mode === "top" && top.includes(i.value));
      });
    });
  });

  // --- Absender --------------------------------------------------------
  const absender = Object.assign({}, C.STANDARD_ABSENDER, store.get("taxiads.absender", {}));
  ["name", "firma", "telefon", "email", "web"].forEach((k) => {
    const inp = $("#abs-" + k);
    inp.value = absender[k];
    inp.addEventListener("input", () => { absender[k] = inp.value; store.set("taxiads.absender", absender); });
  });

  // --- Suche -----------------------------------------------------------
  async function overpass(query) {
    let letzterFehler;
    for (const url of ENDPOINTS) {
      const host = new URL(url).host;
      const abbruch = new AbortController();
      const timer = setTimeout(() => abbruch.abort(), 100000);
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: abbruch.signal });
        if (!res.ok) throw new Error(`${host} antwortet ${res.status}${res.status === 429 ? " (zu viele Anfragen)" : res.status === 504 ? " (überlastet)" : ""}`);
        const json = await res.json();
        if (json.remark && /error|timed out|out of memory/i.test(json.remark)) throw new Error(`${host}: ${json.remark.slice(0, 120)}`);
        return json;
      } catch (e) {
        letzterFehler = e.name === "AbortError" ? new Error(`${host} antwortet nicht`) : (e instanceof TypeError ? new Error(`${host} nicht erreichbar (Internet, Firewall oder Werbeblocker?)`) : e);
      } finally {
        clearTimeout(timer);
      }
    }
    throw letzterFehler;
  }

  async function suchen() {
    const branchen = ausgewaehlt("#branchen");
    const bezirke = ausgewaehlt("#bezirke");
    const st = $("#status");
    st.classList.remove("err");
    if (!branchen.length) { st.textContent = "Bitte mindestens eine Branche wählen."; st.classList.add("err"); return; }
    if (!bezirke.length) { st.textContent = "Bitte mindestens einen Bezirk wählen."; st.classList.add("err"); return; }
    store.set("taxiads.auswahl", { branchen, bezirke });
    $("#suchen").disabled = true;
    const balken = $("#fortschritt .balken");
    const spiegeln = new MutationObserver(() => { $("#fortschritt .fortschritt-text").textContent = st.textContent; });
    spiegeln.observe(st, { childList: true, characterData: true, subtree: true });
    $("#fortschritt").hidden = false;
    balken.style.width = "2%";
    // Ein Bezirk pro Abfrage: kleine Abfragen laufen nie ins Zeitlimit des
    // Servers, und man sieht den Fortschritt.
    const elemente = [];
    const fehler = [];
    try {
      for (let i = 0; i < bezirke.length; i++) {
        st.textContent = `Suche läuft… Bezirk ${i + 1} von ${bezirke.length}: ${bezirke[i]}`;
        balken.style.width = `${Math.max(2, Math.round((i / bezirke.length) * 100))}%`;
        let ok = false;
        for (let versuch = 0; versuch < 3 && !ok; versuch++) {
          if (versuch) {
            st.textContent = `Server ausgelastet, neuer Versuch in 15 Sekunden… (${bezirke[i]}). Letzter Fehler: ${letzterServerFehler}`;
            await new Promise((r) => setTimeout(r, 15000));
          }
          try {
            const json = await overpass(C.buildQuery(branchen, [bezirke[i]]));
            elemente.push(...(json.elements || []));
            ok = true;
          } catch (e) { letzterServerFehler = e.message; }
        }
        if (!ok) fehler.push(bezirke[i]);
        balken.style.width = `${Math.round(((i + 1) / bezirke.length) * 100)}%`;
        leads = C.parseErgebnisse({ elements: elemente }, bezirke);
        postfachCache = null;
        render();
      }
      st.textContent = `${leads.length} Firmen gefunden.`;
      if (fehler.length) {
        st.textContent += ` Nicht vollständig: ${fehler.join(", ")}. Grund: ${letzterServerFehler}. Diese Bezirke bitte in ein paar Minuten nochmal suchen.`;
        st.classList.add("err");
      }
    } finally {
      $("#suchen").disabled = false;
      setTimeout(() => { spiegeln.disconnect(); $("#fortschritt").hidden = true; balken.style.width = "0"; }, 800);
    }
  }
  $("#suchen").addEventListener("click", () => { $("#leer").dataset.gesucht = "1"; wechsle("suche"); suchen(); });
  $("#leer").dataset.start = $("#leer").innerHTML;

  // --- Anzeige ---------------------------------------------------------
  function sichtbar() {
    const q = $("#filter-text").value.trim().toLowerCase();
    const s = $("#filter-status").value;
    const nurKontakt = $("#filter-kontakt").checked;
    const ohneKetten = $("#filter-ketten").checked;
    const m = $("#filter-mail").value;
    const basis = ansicht === "dream" ? Object.values(dreamMap).map((e) => e.lead) : ansicht === "mail" ? postfachLeads() : leads;
    return basis.filter((l) => {
      if (nurKontakt && !l.telefon && !l.email) return false;
      if (ohneKetten && l.kette) return false;
      if (s && statusVon(l.id, l) !== s) return false;
      if (m) {
        const k = infoVon(l.id, l).kontakt;
        if (m === "nie" ? k : !k || (m === "offen" ? !["offen", "auto"].includes(k.status) : k.status !== m)) return false;
      }
      if (q && !(l.name + " " + l.adresse + " " + l.branche + " " + l.bezirk).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      if (sortKey === "mail") {
        const r = (l) => { const i = infoVon(l.id, l); return i.kunde ? "0" : !i.kontakt ? "9" : ({ geantwortet: "1", offen: "2", auto: "3", unzustellbar: "4" }[i.kontakt.status] || "5") + i.kontakt.datum; };
        return r(a).localeCompare(r(b)) * sortDir || a.name.localeCompare(b.name, "de");
      }
      if (sortKey === "faellig") {
        const fa = (schrittVon(a.id) || {}).faellig || "9999", fb = (schrittVon(b.id) || {}).faellig || "9999";
        return fa.localeCompare(fb) * sortDir || b.score - a.score;
      }
      const va = a[sortKey], vb = b[sortKey];
      if (typeof va === "number" || typeof vb === "number") return ((va || 0) - (vb || 0)) * sortDir;
      return String(va).localeCompare(String(vb), "de") * sortDir;
    });
  }

  function scoreKlasse(s) { return s >= 75 ? "hoch" : s >= 55 ? "mittel" : "niedrig"; }

  function renderTabs() {
    const u = C.dreamUebersicht(dreamMap, statusMap, heute());
    const offen = u.faellig + u.ueberfaellig;
    $("#ansicht-dream").innerHTML = `⭐ Dream 100 (${u.anzahl})${offen ? `<span class="zahl" title="heute fällig oder überfällig">${offen}</span>` : ""}`;
    $("#ansicht-suche").classList.toggle("aktiv", ansicht === "suche");
    $("#ansicht-dream").classList.toggle("aktiv", ansicht === "dream");
    const nMail = mailIdx.kontakte.length + mailIdx.kunden.length;
    $("#ansicht-mail").hidden = !nMail;
    $("#ansicht-mail").textContent = `✉ Postfach (${nMail})`;
    $("#ansicht-mail").classList.toggle("aktiv", ansicht === "mail");
    $("#mail-filter-box").hidden = !nMail;
    $("#mail-entfernen").hidden = !mailDaten;
    $("#mail-laden").textContent = mailDaten ? `✉ Postfach-Abgleich (Stand ${datumDe(mailIdx.stand) || "?"})` : "✉ Postfach-Abgleich laden";
    return u;
  }

  function render() {
    const u = renderTabs();
    const liste = sichtbar();
    const tbody = $("#tabelle tbody");
    const gesamt = ansicht === "dream" ? u.anzahl : ansicht === "mail" ? postfachLeads().length : leads.length;
    $("#leer").hidden = gesamt > 0;
    $("#tabelle").hidden = gesamt === 0;
    $("#export").disabled = !gesamt;
    $("#mitarbeiter-export").disabled = !gesamt;
    if (!gesamt) {
      $("#summary").textContent = "";
      $("#leer").innerHTML = ansicht === "dream"
        ? "<p>Noch keine Firmen in der Dream-100-Liste.</p><p>Such dir die besten Wunschkunden (Score 70+, lokale Chefs) und klick in der Suche auf den Stern ☆ vor der Firma. Jede Firma bekommt dann über rund 8 Wochen 8 Kontakte, und hier siehst du jeden Tag, wer dran ist.</p>"
        : (leads.length === 0 && $("#leer").dataset.gesucht ? "<p>Keine passenden Firmen gefunden. Probier mehr Branchen oder Bezirke.</p>" : $("#leer").dataset.start);
    }
    const hoch = liste.filter((l) => l.score >= 75).length;
    if (ansicht === "mail" && gesamt) {
      const ks = mailIdx.kontakte;
      const z = (f) => ks.filter(f).length;
      $("#summary").innerHTML = `<b>${ks.length}</b> Firmen aus ${esc(mailIdx.postfach || "dem Postfach")} angeschrieben (Stand ${esc(datumDe(mailIdx.stand))}): <b>${z((k) => k.status === "geantwortet")}</b> haben geantwortet, bei <b>${z((k) => k.status === "offen" || k.status === "auto")}</b> steht die Antwort aus, <b class="${z((k) => k.status === "unzustellbar") ? "rot" : ""}">${z((k) => k.status === "unzustellbar")}</b> Mails kamen zurück. Dazu <b>${mailIdx.kunden.length}</b> bestehende Kunden.`;
    } else if (ansicht === "dream" && gesamt) {
      $("#summary").innerHTML = `<b>${u.anzahl}</b> von ${C.DREAM_MAX} Wunschkunden. Heute fällig: <b>${u.faellig}</b>, überfällig: <b class="${u.ueberfaellig ? "rot" : ""}">${u.ueberfaellig}</b>. Nach dem Kontakt auf „✓ erledigt“ klicken, dann erscheint der nächste Schritt.`;
    } else if (gesamt) {
      $("#summary").innerHTML = `<b>${liste.length}</b> von ${leads.length} Firmen angezeigt, davon <b>${hoch}</b> mit hohem Score (75+). Klick auf eine Firma für das fertige Anschreiben, auf ☆ für die Dream-100-Liste.`;
    }

    const MAX = 500;
    if (liste.length > MAX) $("#summary").innerHTML += ` Die Tabelle zeigt die besten ${MAX}, der CSV-Export enthält alle.`;
    tbody.innerHTML = liste.slice(0, MAX).map((l) => {
      const st = statusVon(l.id, l);
      const info = infoVon(l.id, l);
      const mk = info.kontakt;
      const mailZeile = (info.kunde ? `<div class="mailinfo kunde" title="${esc(info.kunde.taxis ? info.kunde.taxis + " Taxis" : "")}">★ schon Kunde</div>` : "")
        + (mk ? `<div class="mailinfo st-${esc(mk.status)}" title="${esc([mk.email, mk.notiz].filter(Boolean).join("\n"))}">${mk.status === "geantwortet" ? "↩" : mk.status === "unzustellbar" ? "⚠" : "✉"} ${esc(C.mailText(mk))}${mk.ergebnis ? ` · ${esc(mk.ergebnis)}` : ""} <a href="https://mail.google.com/mail/?authuser=${encodeURIComponent(mailIdx.postfach || "")}#search/${encodeURIComponent("to:" + mk.email + " OR from:" + mk.email)}" target="_blank" rel="noopener" title="Im Postfach öffnen">öffnen</a></div>` : "");
      const imDream = Boolean(dreamMap[l.id]);
      const sch = schrittVon(l.id);
      const faellig = !imDream ? "" : !sch ? '<span class="sub">kein weiterer Kontakt</span>'
        : `<span class="faellig ${sch.ueberfaellig ? "ueber" : sch.heuteFaellig ? "heute" : ""}" title="${esc(sch.was)}">${sch.ueberfaellig ? "überfällig: " : sch.heuteFaellig ? "heute: " : ""}${esc(datumDe(sch.faellig))}</span>
           <div class="sub">${sch.nr ? `${sch.nr}/${C.KONTAKTPLAN.length} ` : ""}${esc(sch.art)}</div>
           <button type="button" class="erledigt" data-erledigt="${esc(l.id)}" title="${esc(sch.was)}">✓ erledigt</button>`;
      const kontakt = [
        l.telefon ? `<a href="tel:${esc(l.telefon.replace(/\s/g, ""))}">📞 ${esc(l.telefon)}</a>` : "",
        l.email ? `<a href="mailto:${esc(l.email)}">✉️ ${esc(l.email)}</a>` : "",
        l.website ? `<a href="${esc(l.website)}" target="_blank" rel="noopener">🌐 ${esc(l.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : "",
      ].join("") || '<span class="sub">keine Kontaktdaten</span>';
      return `<tr data-id="${esc(l.id)}">
        <td><button type="button" class="stern ${imDream ? "an" : ""}" data-stern="${esc(l.id)}" title="${imDream ? "Aus der Dream-100-Liste nehmen" : "In die Dream-100-Liste aufnehmen"}">${imDream ? "★" : "☆"}</button></td>
        <td>${l.score == null ? '<span class="sub">–</span>' : `<span class="score ${scoreKlasse(l.score)}" title="${esc(l.gruende.join("\n"))}">${l.score}</span>`}</td>
        <td><a href="#" class="firma" data-open="${esc(l.id)}">${esc(l.name)}</a>${l.kette ? ' <span class="tag kette">Kette</span>' : ""}<div class="sub">${esc(l.adresse)}</div>${mailZeile}</td>
        <td>${esc(l.branche)}</td>
        <td>${esc(l.bezirk || "–")}</td>
        <td class="kontakt">${kontakt}</td>
        <td>${l.werbeform.map((w) => `<span class="tag">${esc(w)}</span>`).join("")}${l.hinweis ? `<div class="sub">${esc(l.hinweis)}</div>` : ""}</td>
        <td><select data-status="${esc(l.id)}">${STATUS.map((s) => `<option ${s === st ? "selected" : ""}>${s}</option>`).join("")}</select>${(statusMap[l.id] || {}).mitarbeiter ? `<div class="zugeteilt" title="Zugeteilt am ${esc(datumDe((statusMap[l.id] || {}).zugeteilt))}">→ ${esc(statusMap[l.id].mitarbeiter)}</div>` : ""}</td>
        <td>${faellig}</td>
        <td><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.name + " " + l.adresse + " Wien")}" target="_blank" rel="noopener" title="In Google Maps öffnen">🗺️</a></td>
      </tr>`;
    }).join("");
    renderMap(liste);
  }

  function renderMap(liste) {
    if (!window.L) return;
    const pts = liste.filter((l) => l.lat && l.lon);
    $("#map").hidden = pts.length === 0;
    if (!pts.length) return;
    if (!map) {
      map = L.map("map", { preferCanvas: true }).setView([48.2082, 16.3738], 12);
      // basemap.at: offizielle Grundkarte Österreichs (offene Daten, CC BY 4.0),
      // ohne Schlüssel und ohne Absenderprüfung, also auch für eine direkt
      // geöffnete index.html. Graue Variante, damit die Punkte gut sichtbar sind.
      L.tileLayer("https://mapsneu.wien.gv.at/basemap/bmapgrau/normal/google3857/{z}/{y}/{x}.png", {
        maxZoom: 19,
        bounds: [[46.35877, 8.782379], [49.037872, 17.189532]],
        attribution: 'Karte: <a href="https://www.basemap.at" target="_blank" rel="noopener">basemap.at</a>',
      }).addTo(map);
      markerLayer = L.layerGroup().addTo(map);
    }
    map.invalidateSize();
    markerLayer.clearLayers();
    pts.forEach((l) => {
      const farbe = l.score >= 75 ? "#1f8a4c" : l.score >= 55 ? "#23afff" : "#999";
      L.circleMarker([l.lat, l.lon], { radius: 7, color: "#141414", weight: 1, fillColor: farbe, fillOpacity: 0.9 })
        .bindPopup(`<b>${esc(l.name)}</b><br>${esc(l.branche)} · Score ${l.score}<br><a href="#" data-open="${esc(l.id)}">Anschreiben öffnen</a>`)
        .addTo(markerLayer);
    });
    map.fitBounds(L.latLngBounds(pts.map((l) => [l.lat, l.lon])), { padding: [20, 20], maxZoom: 15 });
  }

  // --- Interaktion -----------------------------------------------------
  function findeLead(id) {
    return leads.find((x) => x.id === id) || (dreamMap[id] && dreamMap[id].lead) || postfachLeads().find((x) => x.id === id);
  }

  function dreamUmschalten(id) {
    if (dreamMap[id]) {
      const n = (dreamMap[id].kontakte || []).length;
      if (n && !confirm(`${dreamMap[id].lead.name} aus der Dream-100-Liste nehmen? Die ${n} erfassten Kontakte gehen dabei verloren.`)) return;
      delete dreamMap[id];
    } else {
      if (Object.keys(dreamMap).length >= C.DREAM_MAX) { alert(`Die Dream-100-Liste ist voll (${C.DREAM_MAX}). Erst eine Firma herausnehmen.`); return; }
      const l = findeLead(id) || (aktiv && aktiv.id === id ? aktiv : null);
      if (!l) return;
      dreamMap[id] = C.dreamEintrag(l, heute());
    }
    speichereDream();
  }

  function kontaktErledigt(id) {
    const e = dreamMap[id];
    const sch = schrittVon(id);
    if (!e || !sch) return;
    dreamMap[id] = C.kontaktErfassen(e, heute(), sch.art);
    speichereDream();
    if (!(statusMap[id] || {}).status && ["Neu", "Kontaktiert"].includes(statusVon(id))) {
      statusMap[id] = Object.assign({}, statusMap[id], { status: "Kontaktiert", datum: heute() });
      store.set("taxiads.status", statusMap);
    }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-open]");
    if (a) { e.preventDefault(); oeffne(a.dataset.open); return; }
    const stern = e.target.closest("[data-stern]");
    if (stern) { dreamUmschalten(stern.dataset.stern); render(); if (aktiv && aktiv.id === stern.dataset.stern) renderDlgDream(); return; }
    const erl = e.target.closest("[data-erledigt]");
    if (erl) { kontaktErledigt(erl.dataset.erledigt); render(); if (aktiv && aktiv.id === erl.dataset.erledigt) renderDlgDream(); }
  });
  function wechsle(neu) {
    if (ansicht === neu) return;
    ansicht = neu;
    if (neu === "dream") { sortKey = "faellig"; sortDir = 1; } else if (neu === "mail") { sortKey = "mail"; sortDir = 1; } else { sortKey = "score"; sortDir = -1; }
    render();
  }
  $("#ansicht-suche").addEventListener("click", () => wechsle("suche"));
  $("#ansicht-dream").addEventListener("click", () => wechsle("dream"));
  $("#ansicht-mail").addEventListener("click", () => wechsle("mail"));
  $("#tabelle tbody").addEventListener("change", (e) => {
    const sel = e.target.closest("[data-status]");
    if (!sel) return;
    const id = sel.dataset.status;
    statusMap[id] = Object.assign({}, statusMap[id], { status: sel.value, datum: new Date().toISOString().slice(0, 10) });
    store.set("taxiads.status", statusMap);
    if (dreamMap[id]) render();
  });
  document.querySelectorAll("th[data-sort]").forEach((th) => th.addEventListener("click", () => {
    const k = th.dataset.sort;
    sortDir = sortKey === k ? -sortDir : (k === "score" ? -1 : 1);
    sortKey = k;
    render();
  }));
  ["#filter-text", "#filter-status", "#filter-mail", "#filter-kontakt", "#filter-ketten"].forEach((s) => $(s).addEventListener("input", render));

  function oeffne(id) {
    const l = findeLead(id);
    if (!l) return;
    aktiv = l;
    renderDlgDream();
    const { betreff, text } = C.anschreiben(l, absender);
    $("#dlg-titel").textContent = l.score == null ? l.name : `${l.name} · Score ${l.score}`;
    $("#dlg-gruende").innerHTML = l.gruende.map(esc).join(" · ");
    $("#dlg-betreff").value = betreff;
    $("#dlg-text").value = text;
    $("#dlg-notiz").value = (statusMap[id] || {}).notiz || "";
    updateMail();
    $("#dlg").showModal();
  }
  function renderDlgDream() {
    const box = $("#dlg-dream");
    if (!aktiv) return;
    const id = aktiv.id;
    const e = dreamMap[id];
    if (!e) {
      box.innerHTML = `<div class="zeile">Nicht in der Dream-100-Liste. <button type="button" data-stern="${esc(id)}">☆ In die Dream-100-Liste</button></div>`;
      return;
    }
    const sch = schrittVon(id);
    const verlauf = (e.kontakte || []).map((k) => `<li>${esc(datumDe(k.datum))}: ${esc(k.art)}</li>`).join("");
    box.innerHTML = `
      <div><b>⭐ Dream 100</b> · seit ${esc(datumDe(e.hinzugefuegt))} · ${(e.kontakte || []).length} von ${C.KONTAKTPLAN.length} Kontakten</div>
      ${sch ? `<div><b>Nächster Schritt${sch.nr ? ` (${sch.nr}/${C.KONTAKTPLAN.length})` : ""}, ${esc(sch.art)} am ${esc(datumDe(sch.faellig))}:</b> ${esc(sch.was)}</div>` : "<div>Kein weiterer Kontakt geplant (Status „Kein Interesse“).</div>"}
      ${verlauf ? `<ol>${verlauf}</ol>` : ""}
      <div class="zeile">
        ${sch ? `<button type="button" data-erledigt="${esc(id)}">✓ Kontakt erledigt</button>` : ""}
        <label class="inline">anderer Termin: <input type="date" id="dlg-termin" value="${esc(e.naechsterManuell || "")}"></label>
        <button type="button" class="link" data-stern="${esc(id)}">aus der Liste nehmen</button>
      </div>`;
    $("#dlg-termin").addEventListener("change", (ev) => {
      dreamMap[id] = Object.assign({}, dreamMap[id], { naechsterManuell: ev.target.value });
      speichereDream();
      renderDlgDream();
      render();
    });
  }

  function updateMail() {
    if (!aktiv) return;
    const mail = $("#dlg-mail");
    mail.href = `mailto:${encodeURIComponent(aktiv.email || "")}?subject=${encodeURIComponent($("#dlg-betreff").value)}&body=${encodeURIComponent($("#dlg-text").value)}`;
    mail.textContent = aktiv.email ? "Per E-Mail öffnen" : "E-Mail öffnen (Adresse fehlt)";
  }
  $("#dlg-betreff").addEventListener("input", updateMail);
  $("#dlg-text").addEventListener("input", updateMail);
  $("#dlg-notiz").addEventListener("input", () => {
    if (!aktiv) return;
    statusMap[aktiv.id] = Object.assign({}, statusMap[aktiv.id], { notiz: $("#dlg-notiz").value });
    store.set("taxiads.status", statusMap);
  });
  $("#dlg-copy").addEventListener("click", async () => {
    const t = $("#dlg-betreff").value + "\n\n" + $("#dlg-text").value;
    try { await navigator.clipboard.writeText(t); $("#dlg-copy").textContent = "Kopiert ✓"; }
    catch (e) { $("#dlg-text").select(); document.execCommand("copy"); $("#dlg-copy").textContent = "Kopiert ✓"; }
    setTimeout(() => { $("#dlg-copy").textContent = "Text kopieren"; }, 1500);
  });

  $("#export").addEventListener("click", () => {
    const blob = new Blob([C.toCsv(sichtbar(), statusFuerExport(sichtbar()), dreamMap, heute())], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `taxiads-${ansicht === "dream" ? "dream100" : "kunden"}-${heute()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  
  // --- Liste für Mitarbeiter (Excel) ------------------------------------
  function exportNamen() {
    return $("#exp-namen").value.split(/[,;]/).map((n) => n.trim()).filter(Boolean)
      .filter((n, i, arr) => arr.indexOf(n) === i);
  }
  function exportAuswahl() {
    let liste = sichtbar().slice().sort((a, b) => (b.score || 0) - (a.score || 0));
    if ($("#exp-offen").checked) liste = liste.filter((l) => !["Kunde", "Kein Interesse"].includes(statusVon(l.id, l)));
    if ($("#exp-kontakt").checked) liste = liste.filter((l) => l.telefon || l.email);
    if ($("#exp-frei").checked) liste = liste.filter((l) => !(statusMap[l.id] || {}).mitarbeiter);
    const namen = exportNamen();
    const anzahl = parseInt($("#exp-anzahl").value, 10) || 0;
    if (!namen.length) return [{ name: "", leads: anzahl ? liste.slice(0, anzahl) : liste }];
    const teile = C.aufteilen(liste, namen, anzahl);
    return namen.map((n) => ({ name: n, leads: teile[n] }));
  }
  function exportVorschau() {
    const pakete = exportAuswahl();
    const summe = pakete.reduce((s, p) => s + p.leads.length, 0);
    $("#exp-vorschau").innerHTML = summe
      ? pakete.map((p) => `<b>${esc(p.name || "Liste")}</b>: ${p.leads.length} Firmen`).join(" · ") + (pakete.length > 1 ? ` (reihum verteilt, damit jeder gute Leads bekommt)` : "")
      : "Keine Firmen passen zu dieser Auswahl.";
    $("#exp-los").disabled = !summe;
  }
  ["#exp-namen", "#exp-anzahl", "#exp-offen", "#exp-kontakt", "#exp-frei"].forEach((sel) => $(sel).addEventListener("input", exportVorschau));
  $("#mitarbeiter-export").addEventListener("click", () => {
    if (!$("#exp-bis").value) $("#exp-bis").value = C.arbeitstag(C.plusTage(heute(), 7));
    exportVorschau();
    $("#dlg-export").showModal();
  });
  function herunterladen(bytes, dateiname) {
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $("#exp-los").addEventListener("click", () => {
    const pakete = exportAuswahl().filter((p) => p.leads.length);
    const tag = heute();
    pakete.forEach((p, i) => {
      const mappe = C.mitarbeiterMappe(p.leads, statusFuerExport(p.leads), { mitarbeiter: p.name, heute: tag, bis: $("#exp-bis").value, absender });
      const datei = `Taxiads-Anrufliste${p.name ? "-" + p.name.replace(/[^\wÄÖÜäöüß-]+/g, "_") : ""}-${tag}.xlsx`;
      // mehrere Dateien leicht versetzt, sonst blockt der Browser manche Downloads
      setTimeout(() => herunterladen(TaxiadsXlsx.build(mappe), datei), i * 600);
      if (p.name && $("#exp-merken").checked) {
        p.leads.forEach((l) => { statusMap[l.id] = Object.assign({}, statusMap[l.id], { mitarbeiter: p.name, zugeteilt: tag }); });
      }
    });
    store.set("taxiads.status", statusMap);
    $("#dlg-export").close();
    render();
  });

  // --- Postfach-Abgleich ----------------------------------------------
  // Zeilen für den Reiter „Postfach“: gefundene Firmen aus der Suche, sonst
  // ein Eintrag nur mit den Daten aus dem Postfach (z. B. Messeveranstalter).
  let postfachCache = null;
  function postfachLeads() {
    if (postfachCache) return postfachCache;
    const roh = C.mailLeads(mailIdx);
    postfachCache = roh.map((p) => {
      const info = C.mailInfo(p, mailIdx);
      const treffer = leads.find((l) => {
        const i = infoVon(l.id, l);
        return p.id.startsWith("kunde:") ? i.kunde && i.kunde === info.kunde : i.kontakt && i.kontakt === info.kontakt;
      });
      return treffer || p;
    }).filter((l, i, arr) => arr.indexOf(l) === i);
    return postfachCache;
  }
  function mailNeu(daten) {
    mailDaten = daten;
    mailIdx = C.mailIndex(daten);
    infoCache = new Map();
    postfachCache = null;
  }
  function statusFuerExport(liste) {
    const out = {};
    liste.forEach((l) => {
      const s = statusMap[l.id] || {};
      const info = infoVon(l.id, l);
      const mail = [info.kunde ? "schon Kunde" : "", info.kontakt ? C.mailText(info.kontakt) + (info.kontakt.ergebnis ? " (" + info.kontakt.ergebnis + ")" : "") : ""].filter(Boolean).join(", ");
      out[l.id] = Object.assign({}, s, { status: statusVon(l.id, l), notiz: [mail, s.notiz].filter(Boolean).join(" · ") });
    });
    return out;
  }
  $("#mail-laden").addEventListener("click", () => $("#mail-datei").click());
  $("#mail-datei").addEventListener("change", async () => {
    const f = $("#mail-datei").files[0];
    $("#mail-datei").value = "";
    if (!f) return;
    try {
      const daten = JSON.parse(await f.text());
      if (!daten || !Array.isArray(daten.kontakte)) throw new Error("In der Datei fehlt die Liste „kontakte“.");
      mailNeu(daten);
      store.set("taxiads.mails", daten);
      wechsle("mail");
      render();
    } catch (e) {
      alert("Die Datei konnte nicht gelesen werden: " + e.message);
    }
  });
  $("#mail-entfernen").addEventListener("click", () => {
    if (!confirm("Postfach-Abgleich aus diesem Browser entfernen? Selbst gesetzte Status bleiben erhalten.")) return;
    mailNeu(null);
    try { localStorage.removeItem("taxiads.mails"); } catch (e) { /* egal */ }
    if (ansicht === "mail") ansicht = "suche";
    render();
  });

  render();
})();
