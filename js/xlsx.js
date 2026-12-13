/*
 * Minimaler XLSX-Schreiber (Excel 2007+), ohne fremde Bibliothek.
 * Läuft im Browser (window.TaxiadsXlsx) und in Node (require) für Tests.
 *
 * build({ sheets: [{
 *   name: "Leads",
 *   columns: [{ header: "Firma", width: 30, fill: true, wrap: true }],
 *   rows: [["Blue Bar"], ...],            // Zahlen bleiben Zahlen, alles andere wird Text
 *   freeze: true, autofilter: true,       // Kopfzeile fixieren, Filter setzen
 *   lists: [{ col: 3, values: ["Neu", "Kontaktiert"], extraRows: 200 }], // Auswahlliste
 *   noHeader: true,                       // z. B. für ein Anleitungsblatt
 * }] }) -> Uint8Array (Inhalt der .xlsx-Datei)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TaxiadsXlsx = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const enc = new TextEncoder();

  function esc(v) {
    return String(v)
      // Steuerzeichen sind in XML nicht erlaubt (außer Tab, Zeilenumbruch)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function spalte(i) { // 0 -> A, 25 -> Z, 26 -> AA
    let s = "";
    for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }

  // Stile: 0 normal, 1 Kopfzeile (fett, weiß auf schwarz), 2 Ausfüllfeld (hellgelb, Rahmen),
  // 3 normal mit Umbruch, 4 Ausfüllfeld mit Umbruch, 5 Überschrift (fett, groß)
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF141414"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F7FF"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF23AFFF"/></left><right style="thin"><color rgb="FF23AFFF"/></right><top style="thin"><color rgb="FF23AFFF"/></top><bottom style="thin"><color rgb="FF23AFFF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function zelle(ref, v, stil) {
    const s = stil ? ` s="${stil}"` : "";
    if (v == null || v === "") return stil ? `<c r="${ref}"${s}/>` : "";
    if (typeof v === "number" && isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }

  function sheetXml(sh) {
    const cols = sh.columns || [];
    const rows = sh.rows || [];
    const letzte = spalte(Math.max(cols.length, 1) - 1);
    const out = [];
    let r = 1;
    if (!sh.noHeader) {
      out.push(`<row r="1" ht="22" customHeight="1">${cols.map((c, i) => zelle(spalte(i) + 1, c.header, 1)).join("")}</row>`);
      r = 2;
    }
    rows.forEach((row) => {
      const zellen = cols.map((c, i) => {
        let stil = c.fill ? (c.wrap ? 4 : 2) : (c.wrap ? 3 : 0);
        if (row.style && row.style[i] != null) stil = row.style[i];
        return zelle(spalte(i) + r, row[i], stil);
      }).join("");
      out.push(`<row r="${r}">${zellen}</row>`);
      r++;
    });
    const n = r - 1;
    const parts = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
      `<dimension ref="A1:${letzte}${Math.max(n, 1)}"/>`,
      sh.freeze && !sh.noHeader
        ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>',
      '<sheetFormatPr defaultRowHeight="15"/>',
      cols.length ? `<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 12}" customWidth="1"/>`).join("")}</cols>` : "",
      `<sheetData>${out.join("")}</sheetData>`,
      sh.autofilter && !sh.noHeader && n > 1 ? `<autoFilter ref="A1:${letzte}${n}"/>` : "",
    ];
    const lists = sh.lists || [];
    if (lists.length) {
      parts.push(`<dataValidations count="${lists.length}">${lists.map((l) => {
        const sp = spalte(l.col);
        const bis = Math.max(n, 1) + (l.extraRows || 0);
        return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Ungültig" error="Bitte einen Wert aus der Liste wählen." sqref="${sp}${sh.noHeader ? 1 : 2}:${sp}${bis}"><formula1>"${esc(l.values.join(","))}"</formula1></dataValidation>`;
      }).join("")}</dataValidations>`);
    }
    parts.push('<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>', "</worksheet>");
    return { xml: parts.join(""), n, letzte };
  }

  function sheetName(name, i) {
    return (String(name || `Blatt${i + 1}`).replace(/[\[\]:*?\/\\]/g, " ").trim() || `Blatt${i + 1}`).slice(0, 31);
  }

  // --- ZIP (ohne Kompression) -------------------------------------------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zip(dateien) {
    const teile = [];
    const zentral = [];
    let offset = 0;
    // fixes Datum 1.1.2020, damit gleiche Inhalte gleiche Dateien ergeben
    const dosZeit = 0, dosDatum = ((2020 - 1980) << 9) | (1 << 5) | 1;
    dateien.forEach(({ name, data }) => {
      const nameB = enc.encode(name);
      const crc = crc32(data);
      const lokal = new DataView(new ArrayBuffer(30));
      lokal.setUint32(0, 0x04034b50, true);
      lokal.setUint16(4, 20, true);
      lokal.setUint16(6, 0x0800, true); // UTF-8-Namen
      lokal.setUint16(8, 0, true);
      lokal.setUint16(10, dosZeit, true);
      lokal.setUint16(12, dosDatum, true);
      lokal.setUint32(14, crc, true);
      lokal.setUint32(18, data.length, true);
      lokal.setUint32(22, data.length, true);
      lokal.setUint16(26, nameB.length, true);
      lokal.setUint16(28, 0, true);
      teile.push(new Uint8Array(lokal.buffer), nameB, data);

      const z = new DataView(new ArrayBuffer(46));
      z.setUint32(0, 0x02014b50, true);
      z.setUint16(4, 20, true);
      z.setUint16(6, 20, true);
      z.setUint16(8, 0x0800, true);
      z.setUint16(10, 0, true);
      z.setUint16(12, dosZeit, true);
      z.setUint16(14, dosDatum, true);
      z.setUint32(16, crc, true);
      z.setUint32(20, data.length, true);
      z.setUint32(24, data.length, true);
      z.setUint16(28, nameB.length, true);
      z.setUint32(42, offset, true);
      zentral.push(new Uint8Array(z.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    });
    const zentralLaenge = zentral.reduce((s, b) => s + b.length, 0);
    const ende = new DataView(new ArrayBuffer(22));
    ende.setUint32(0, 0x06054b50, true);
    ende.setUint16(8, dateien.length, true);
    ende.setUint16(10, dateien.length, true);
    ende.setUint32(12, zentralLaenge, true);
    ende.setUint32(16, offset, true);
    const alle = teile.concat(zentral, [new Uint8Array(ende.buffer)]);
    const out = new Uint8Array(alle.reduce((s, b) => s + b.length, 0));
    let p = 0;
    alle.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }

  function build(book) {
    const sheets = book.sheets || [];
    const namen = sheets.map((s, i) => sheetName(s.name, i));
    const gebaut = sheets.map(sheetXml);
    const definedNames = gebaut.map((g, i) => (sheets[i].autofilter && !sheets[i].noHeader && g.n > 1)
      ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(namen[i].replace(/'/g, "''"))}'!$A$1:$${g.letzte}$${g.n}</definedName>` : "").join("");
    const files = [
      ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
      ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${namen.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${definedNames ? `<definedNames>${definedNames}</definedNames>` : ""}</workbook>`],
      ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", STYLES],
    ].concat(gebaut.map((g, i) => [`xl/worksheets/sheet${i + 1}.xml`, g.xml]));
    return zip(files.map(([name, text]) => ({ name, data: enc.encode(text) })));
  }

  return { build, spalte, STIL: { normal: 0, kopf: 1, ausfuellen: 2, umbruch: 3, ausfuellenUmbruch: 4, titel: 5 } };
});
