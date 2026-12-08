// Dati dell'appalto dentro il documento: una "parte XML personalizzata" (customXml) che Word conserva
// con il file e che l'add-in rilegge quando il documento si apre (Office.context.document.customXmlParts).
//   <ga:gestioneAppalti xmlns:ga="urn:gestione-appalti:1">{json}</ga:gestioneAppalti>
// json = { appalto: {...}, atto: { Tipo, Numero } | null, documento: "CON" | "CAP" | codice atto | "" }

export const NS = "urn:gestione-appalti:1";

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function xmlDati(dati) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<ga:gestioneAppalti xmlns:ga="${NS}">${esc(JSON.stringify(dati))}</ga:gestioneAppalti>`;
}

export function leggiXmlDati(xml) {
  const i = xml.indexOf(">", xml.indexOf("<ga:gestioneAppalti"));
  const j = xml.lastIndexOf("</ga:gestioneAppalti>");
  if (i < 0 || j < 0) return null;
  const t = xml.slice(i + 1, j).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  try { return JSON.parse(t); } catch (e) { return null; }
}

function guid() {
  const a = new Uint8Array(16);
  globalThis.crypto.getRandomValues(a);
  const h = Array.from(a, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `{${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}}`;
}

// Scrive (o sostituisce) la parte con i dati nel pacchetto .docx aperto con JSZip
export async function scriviParteDati(zip, dati) {
  const xml = xmlDati(dati);
  // parte già presente (documento ricreato da uno che li aveva)?
  for (const nome of Object.keys(zip.files)) {
    if (!/^customXml\/item\d+\.xml$/.test(nome)) continue;
    const t = await zip.file(nome).async("string");
    if (t.includes(NS)) { zip.file(nome, xml, { createFolders: false }); return; }
  }
  let n = 1;
  while (zip.file(`customXml/item${n}.xml`)) n++;
  zip.file(`customXml/item${n}.xml`, xml, { createFolders: false });
  zip.file(`customXml/itemProps${n}.xml`,
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>' +
    `<ds:datastoreItem ds:itemID="${guid()}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml">` +
    `<ds:schemaRefs><ds:schemaRef ds:uri="${NS}"/></ds:schemaRefs></ds:datastoreItem>`, { createFolders: false });
  zip.file(`customXml/_rels/item${n}.xml.rels`,
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps${n}.xml"/>` +
    "</Relationships>", { createFolders: false });

  const relsNome = "word/_rels/document.xml.rels";
  let rels = await zip.file(relsNome).async("string");
  let id = 1;
  while (rels.includes(`Id="rIdGA${id}"`)) id++;
  rels = rels.replace("</Relationships>",
    `<Relationship Id="rIdGA${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item${n}.xml"/></Relationships>`);
  zip.file(relsNome, rels);

  let ct = await zip.file("[Content_Types].xml").async("string");
  if (!ct.includes(`/customXml/itemProps${n}.xml`))
    ct = ct.replace("</Types>", `<Override PartName="/customXml/itemProps${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>`);
  zip.file("[Content_Types].xml", ct);
}

// Legge i dati da un pacchetto .docx (per importare da un file)
export async function leggiParteDati(zip) {
  for (const nome of Object.keys(zip.files)) {
    if (!/^customXml\/item\d+\.xml$/.test(nome)) continue;
    const t = await zip.file(nome).async("string");
    if (t.includes(NS)) return leggiXmlDati(t);
  }
  return null;
}
