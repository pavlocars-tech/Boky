const test = require("node:test");
const assert = require("node:assert");
const S = require("../js/sujet-core.js");

test("Teilfolierung mit Texten und Farbfläche", () => {
  const svg = S.zeichne({ firma: "Prater Immobilien", telefon: "+43 1 234", web: "prater-immo.at", farbe: "#ffc72c" });
  assert.match(svg, /^<svg /);
  assert.match(svg, /Prater Immobilien/);
  assert.match(svg, /\+43 1 234  ·  prater-immo\.at/);
  assert.match(svg, /fill="#ffc72c"/);
  assert.match(svg, /Teilfolierung/);
  assert.ok(!svg.includes("<image"));
});

test("Vollfolierung mit Logo", () => {
  const svg = S.zeichne({ werbeform: "voll", logo: "data:image/png;base64,AAAA", farbe: "#1f8a4c" });
  assert.match(svg, /<image href="data:image\/png;base64,AAAA"/);
  assert.match(svg, /Vollfolierung/);
});

test("Eingaben werden für SVG maskiert", () => {
  const svg = S.zeichne({ firma: 'Huber & Söhne <GmbH> "Wien"' });
  assert.match(svg, /Huber &amp; Söhne &lt;GmbH&gt; &quot;Wien&quot;/);
  assert.ok(!svg.includes("<GmbH>"));
});

test("Textfarbe automatisch nach Helligkeit", () => {
  assert.strictEqual(S.kontrast("#ffc72c"), "#141414");
  assert.strictEqual(S.kontrast("#1f8a4c"), "#ffffff");
  assert.ok(S.passend("Ein sehr langer Firmenname GmbH", 200, 30) < 30);
});
