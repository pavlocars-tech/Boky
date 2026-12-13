/* Taxiads Sujet-Vorschau: Oberfläche */
(function () {
  "use strict";
  const C = window.TaxiadsCore;
  const S = window.TaxiadsSujet;
  const $ = (s) => document.querySelector(s);
  const KEY = "taxiads.sujet";
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  // Preise in den Überschriften aus der zentralen Preisliste
  document.querySelectorAll("figcaption .sub").forEach((el, i) => {
    el.textContent = el.textContent.replace(/ab \d+ €/, `ab ${C.ANGEBOT.preise[i === 0 ? "teil" : "voll"]} €`);
  });

  Object.entries(S.FOTOS).forEach(([id, f]) => {
    const o = document.createElement("option");
    o.value = id; o.textContent = f.name;
    $("#autofarbe").appendChild(o);
  });

  const TEXTE = ["firma", "slogan", "telefon", "web", "farbe", "akzent", "autofarbe", "textfarbe"];
  let o = Object.assign({}, S.STANDARD, { akzent: "#1c244b" }, store.get(KEY, {}));

  function inFelder() {
    TEXTE.forEach((k) => { $("#" + k).value = o[k] || (k === "textfarbe" ? "#ffffff" : ""); });
    $("#panel").checked = o.panel !== false;
    $("#text-auto").checked = !o.textfarbe;
    $("#textfarbe-feld").hidden = !o.textfarbe;
    $("#logo-weg").hidden = !o.logo;
  }

  function ausFeldern() {
    TEXTE.forEach((k) => { o[k] = $("#" + k).value; });
    o.panel = $("#panel").checked;
    if ($("#text-auto").checked) o.textfarbe = "";
    $("#textfarbe-feld").hidden = $("#text-auto").checked;
  }

  function render() {
    $("#v-teil").innerHTML = S.zeichne(Object.assign({}, o, { werbeform: "teil" }), window.TAXI_FOTOS);
    $("#v-voll").innerHTML = S.zeichne(Object.assign({}, o, { werbeform: "voll" }), window.TAXI_FOTOS);
    $("#logo-weg").hidden = !o.logo;
    if (!store.set(KEY, o)) meldung("Hinweis: Das Logo ist zu groß zum Speichern im Browser. Die Vorschau funktioniert trotzdem.");
  }

  function meldung(t) {
    $("#meldung").textContent = t;
    clearTimeout(meldung.t);
    meldung.t = setTimeout(() => { $("#meldung").textContent = ""; }, 4000);
  }

  // --- Logo ------------------------------------------------------------
  $("#logo").addEventListener("change", () => {
    const f = $("#logo").files[0];
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) { meldung("Das Logo ist größer als 3 MB. Bitte eine kleinere Datei nehmen."); return; }
    const r = new FileReader();
    r.onload = () => { o.logo = r.result; render(); };
    r.readAsDataURL(f);
  });
  $("#logo-weg").addEventListener("click", () => { o.logo = ""; $("#logo").value = ""; render(); });

  // --- Export als PNG --------------------------------------------------
  function alsPng(werbeform) {
    const svg = S.zeichne(Object.assign({}, o, { werbeform }), window.TAXI_FOTOS);
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = S.BREITE; c.height = S.HOEHE;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden"))), "image/png");
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Bild konnte nicht erzeugt werden")); };
      img.src = url;
    });
  }
  const dateiname = (wf) => `taxiads-${(o.firma || "sujet").toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "")}-${wf === "voll" ? "vollfolierung" : "teilfolierung"}.png`;

  document.querySelectorAll("[data-png]").forEach((b) => b.addEventListener("click", async () => {
    try {
      const blob = await alsPng(b.dataset.png);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = dateiname(b.dataset.png);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { meldung(e.message); }
  }));
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    try {
      const blob = await alsPng(b.dataset.copy);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      meldung("Bild kopiert. Jetzt z. B. in eine E-Mail oder WhatsApp einfügen.");
    } catch (e) { meldung("Kopieren geht in diesem Browser nicht. Bitte „Als Bild speichern“ nehmen."); }
  }));

  // --- Ereignisse ------------------------------------------------------
  TEXTE.forEach((k) => $("#" + k).addEventListener("input", () => { ausFeldern(); render(); }));
  ["panel", "text-auto"].forEach((k) => $("#" + k).addEventListener("change", () => {
    if (k === "text-auto" && !$("#text-auto").checked) o.textfarbe = $("#textfarbe").value;
    ausFeldern(); render();
  }));
  $("#zuruecksetzen").addEventListener("click", () => {
    o = Object.assign({}, S.STANDARD, { akzent: "#1c244b" });
    $("#logo").value = "";
    inFelder(); render();
  });

  inFelder();
  render();
})();
