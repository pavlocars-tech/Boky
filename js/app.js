/* Taxiads Kunden-Finder: Oberfläche */
(function () {
  "use strict";
  const C = window.TaxiadsCore;
  const $ = (s) => document.querySelector(s);
  const ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  const STATUS = ["Neu", "Kontaktiert", "Interessiert", "Kunde", "Kein Interesse"];
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat-modus */ } },
  };

  let leads = [];
  let statusMap = store.get("taxiads.status", {});
  let sortKey = "score";
  let sortDir = -1;
  let map = null;
  let markerLayer = null;
  let aktiv = null;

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
      try {
        const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
        if (!res.ok) throw new Error(`Server antwortet ${res.status}${res.status === 429 ? " (zu viele Anfragen, kurz warten)" : ""}`);
        return await res.json();
      } catch (e) { letzterFehler = e; }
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
    // Ein Bezirk pro Abfrage: kleine Abfragen laufen nie ins Zeitlimit des
    // Servers, und man sieht den Fortschritt.
    const elemente = [];
    const fehler = [];
    try {
      for (let i = 0; i < bezirke.length; i++) {
        st.textContent = `Suche läuft… Bezirk ${i + 1} von ${bezirke.length}: ${bezirke[i]}`;
        let ok = false;
        for (let versuch = 0; versuch < 3 && !ok; versuch++) {
          if (versuch) {
            st.textContent = `Server ausgelastet, neuer Versuch in 15 Sekunden… (${bezirke[i]})`;
            await new Promise((r) => setTimeout(r, 15000));
          }
          try {
            const json = await overpass(C.buildQuery(branchen, [bezirke[i]]));
            if (json.remark && /error|timed out/i.test(json.remark)) continue;
            elemente.push(...(json.elements || []));
            ok = true;
          } catch (e) { /* nächster Versuch */ }
        }
        if (!ok) fehler.push(bezirke[i]);
        leads = C.parseErgebnisse({ elements: elemente }, bezirke);
        $("#export").disabled = !leads.length;
        render();
      }
      st.textContent = `${leads.length} Firmen gefunden.`;
      if (fehler.length) {
        st.textContent += ` Nicht vollständig: ${fehler.join(", ")} (Server ausgelastet). Diese Bezirke bitte gleich nochmal suchen.`;
        st.classList.add("err");
      }
    } finally {
      $("#suchen").disabled = false;
    }
  }
  $("#suchen").addEventListener("click", suchen);

  // --- Anzeige ---------------------------------------------------------
  function sichtbar() {
    const q = $("#filter-text").value.trim().toLowerCase();
    const s = $("#filter-status").value;
    const nurKontakt = $("#filter-kontakt").checked;
    const ohneKetten = $("#filter-ketten").checked;
    return leads.filter((l) => {
      if (nurKontakt && !l.telefon && !l.email) return false;
      if (ohneKetten && l.kette) return false;
      if (s && ((statusMap[l.id] || {}).status || "Neu") !== s) return false;
      if (q && !(l.name + " " + l.adresse + " " + l.branche + " " + l.bezirk).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => {
      const va = a[sortKey], vb = b[sortKey];
      if (typeof va === "number") return (va - vb) * sortDir;
      return String(va).localeCompare(String(vb), "de") * sortDir;
    });
  }

  function scoreKlasse(s) { return s >= 75 ? "hoch" : s >= 55 ? "mittel" : "niedrig"; }

  function render() {
    const liste = sichtbar();
    const tbody = $("#tabelle tbody");
    $("#leer").hidden = leads.length > 0;
    $("#tabelle").hidden = leads.length === 0;
    if (!leads.length) {
      $("#summary").textContent = "";
      $("#leer").innerHTML = "<p>Keine passenden Firmen gefunden. Probier mehr Branchen oder Bezirke.</p>";
    }
    const hoch = liste.filter((l) => l.score >= 75).length;
    if (leads.length) $("#summary").innerHTML = `<b>${liste.length}</b> von ${leads.length} Firmen angezeigt, davon <b>${hoch}</b> mit hohem Score (75+). Klick auf eine Firma für das fertige Anschreiben.`;

    const MAX = 500;
    if (liste.length > MAX) $("#summary").innerHTML += ` Die Tabelle zeigt die besten ${MAX}, der CSV-Export enthält alle.`;
    tbody.innerHTML = liste.slice(0, MAX).map((l) => {
      const st = (statusMap[l.id] || {}).status || "Neu";
      const kontakt = [
        l.telefon ? `<a href="tel:${esc(l.telefon.replace(/\s/g, ""))}">📞 ${esc(l.telefon)}</a>` : "",
        l.email ? `<a href="mailto:${esc(l.email)}">✉️ ${esc(l.email)}</a>` : "",
        l.website ? `<a href="${esc(l.website)}" target="_blank" rel="noopener">🌐 ${esc(l.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : "",
      ].join("") || '<span class="sub">keine Kontaktdaten</span>';
      return `<tr data-id="${esc(l.id)}">
        <td><span class="score ${scoreKlasse(l.score)}" title="${esc(l.gruende.join("\n"))}">${l.score}</span></td>
        <td><a href="#" class="firma" data-open="${esc(l.id)}">${esc(l.name)}</a>${l.kette ? ' <span class="tag kette">Kette</span>' : ""}<div class="sub">${esc(l.adresse)}</div></td>
        <td>${esc(l.branche)}</td>
        <td>${esc(l.bezirk || "–")}</td>
        <td class="kontakt">${kontakt}</td>
        <td>${l.werbeform.map((w) => `<span class="tag">${esc(w)}</span>`).join("")}${l.hinweis ? `<div class="sub">${esc(l.hinweis)}</div>` : ""}</td>
        <td><select data-status="${esc(l.id)}">${STATUS.map((s) => `<option ${s === st ? "selected" : ""}>${s}</option>`).join("")}</select></td>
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
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
      markerLayer = L.layerGroup().addTo(map);
    }
    map.invalidateSize();
    markerLayer.clearLayers();
    pts.forEach((l) => {
      const farbe = l.score >= 75 ? "#1f8a4c" : l.score >= 55 ? "#ffc72c" : "#999";
      L.circleMarker([l.lat, l.lon], { radius: 7, color: "#141414", weight: 1, fillColor: farbe, fillOpacity: 0.9 })
        .bindPopup(`<b>${esc(l.name)}</b><br>${esc(l.branche)} · Score ${l.score}<br><a href="#" data-open="${esc(l.id)}">Anschreiben öffnen</a>`)
        .addTo(markerLayer);
    });
    map.fitBounds(L.latLngBounds(pts.map((l) => [l.lat, l.lon])), { padding: [20, 20], maxZoom: 15 });
  }

  // --- Interaktion -----------------------------------------------------
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-open]");
    if (a) { e.preventDefault(); oeffne(a.dataset.open); }
  });
  $("#tabelle tbody").addEventListener("change", (e) => {
    const sel = e.target.closest("[data-status]");
    if (!sel) return;
    const id = sel.dataset.status;
    statusMap[id] = Object.assign({}, statusMap[id], { status: sel.value, datum: new Date().toISOString().slice(0, 10) });
    store.set("taxiads.status", statusMap);
  });
  document.querySelectorAll("th[data-sort]").forEach((th) => th.addEventListener("click", () => {
    const k = th.dataset.sort;
    sortDir = sortKey === k ? -sortDir : (k === "score" ? -1 : 1);
    sortKey = k;
    render();
  }));
  ["#filter-text", "#filter-status", "#filter-kontakt", "#filter-ketten"].forEach((s) => $(s).addEventListener("input", render));

  function oeffne(id) {
    const l = leads.find((x) => x.id === id);
    if (!l) return;
    aktiv = l;
    const { betreff, text } = C.anschreiben(l, absender);
    $("#dlg-titel").textContent = `${l.name} · Score ${l.score}`;
    $("#dlg-gruende").innerHTML = l.gruende.map(esc).join(" · ");
    $("#dlg-betreff").value = betreff;
    $("#dlg-text").value = text;
    $("#dlg-notiz").value = (statusMap[id] || {}).notiz || "";
    updateMail();
    $("#dlg").showModal();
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
    const blob = new Blob([C.toCsv(sichtbar(), statusMap)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `taxiads-kunden-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
