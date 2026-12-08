// Compila un modello .docx senza Word: lavora direttamente sui file XML del documento (JSZip + DOM).
// - caselle di controllo (il Tag è il nome del campo), anche in intestazioni e piè di pagina
// - proprietà personalizzate (Condominio = "[SI]"/"[NO]") e risultato dei campi DOCPROPERTY e IF che le usano
// - Capo III del Capitolato e riepilogo delle spese dalle voci
// - tabelle delle fasi della relazione OSP
// - dati dell'appalto in una parte XML personalizzata (si rileggono quando si apre il documento)
// Usa le stesse regole di Services/DocumentoService.cs della versione Windows.

import { importo, provaImporto } from "../core/formati.js";
import { importoVoce, voceCalcolata } from "../core/appalto.js";
import * as Osp from "../core/osp.js";
import { scriviParteDati } from "./dati.js";

export const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XMLNS_XML = "http://www.w3.org/XML/1998/namespace";

const zipLib = () => globalThis.JSZip;
const parser = () => new globalThis.DOMParser();
const serializer = () => new globalThis.XMLSerializer();

// ---------- piccoli aiuti DOM ----------
const isW = (n, nome) => n && n.nodeType === 1 && n.namespaceURI === W && n.localName === nome;
const figli = (n, nome) => Array.from(n.childNodes || []).filter(c => isW(c, nome));
const figlio = (n, nome) => figli(n, nome)[0] || null;
const discendenti = (n, nome) => Array.from(n.getElementsByTagNameNS(W, nome));
function wEl(doc, nome, attr) {
  const e = doc.createElementNS(W, "w:" + nome);
  if (attr) for (const k of Object.keys(attr)) e.setAttributeNS(W, "w:" + k, attr[k]);
  return e;
}
const val = n => (n ? n.getAttributeNS(W, "val") || n.getAttribute("w:val") || "" : "");
function testo(n) {
  let s = "";
  const walk = x => {
    for (const c of Array.from(x.childNodes || [])) {
      if (c.nodeType !== 1) continue;
      if (isW(c, "t")) s += c.textContent;
      else if (isW(c, "tab")) s += "\t";
      else if (isW(c, "br") || isW(c, "cr")) s += "\n";
      else if (!isW(c, "instrText") && !isW(c, "delText")) walk(c);
    }
  };
  walk(n);
  return s;
}

// run con proprietà (copiate) e testo; "\n" -> a capo, "\t" -> tabulazione
function run(doc, rPr, s) {
  const r = wEl(doc, "r");
  if (rPr) r.appendChild(rPr.cloneNode(true));
  const pezzi = String(s).split("\n");
  pezzi.forEach((riga, i) => {
    if (i > 0) r.appendChild(wEl(doc, "br"));
    riga.split("\t").forEach((parte, j) => {
      if (j > 0) r.appendChild(wEl(doc, "tab"));
      if (parte === "") return;
      const t = wEl(doc, "t");
      t.setAttributeNS(XMLNS_XML, "xml:space", "preserve");
      t.appendChild(doc.createTextNode(parte));
      r.appendChild(t);
    });
  });
  return r;
}
function primoRPr(n) {
  const r = discendenti(n, "r").find(x => figlio(x, "rPr"));
  if (!r) return null;
  const rp = figlio(r, "rPr").cloneNode(true);
  for (const x of figli(rp, "rStyle")) if (/Placeholder|Segnaposto/i.test(val(x))) rp.removeChild(x);
  return rp;
}
function paragrafo(doc, pPr, rPr, s) {
  const p = wEl(doc, "p");
  if (pPr) p.appendChild(pPr.cloneNode(true));
  if (s !== "") p.appendChild(run(doc, rPr, s));
  return p;
}

// ---------- caselle di controllo ----------
function scriviCasella(sdt, valore) {
  const doc = sdt.ownerDocument;
  const pr = figlio(sdt, "sdtPr");
  if (pr) for (const x of figli(pr, "showingPlcHdr")) pr.removeChild(x);
  const cont = figlio(sdt, "sdtContent");
  if (!cont) return;
  const paragrafi = figli(cont, "p");
  if (paragrafi.length) {                       // casella di blocco: un paragrafo
    const p0 = paragrafi[0];
    const pPr = figlio(p0, "pPr"), rPr = primoRPr(p0);
    while (cont.firstChild) cont.removeChild(cont.firstChild);
    cont.appendChild(paragrafo(doc, pPr, rPr, valore));
    return;
  }
  if (figli(cont, "tc").length || figli(cont, "tr").length) return;   // caselle su celle o righe: non usate nei modelli
  const rPr = primoRPr(cont);
  while (cont.firstChild) cont.removeChild(cont.firstChild);
  cont.appendChild(run(doc, rPr, valore));
}

function caselle(doc, valori, esito) {
  for (const sdt of discendenti(doc, "sdt")) {
    const pr = figlio(sdt, "sdtPr");
    const tag = pr ? val(figlio(pr, "tag")).trim() : "";
    if (!tag) continue;
    if (!(tag in valori)) { esito.nonInScheda.add(tag); continue; }
    const v = (valori[tag] ?? "").toString();
    if (!v.trim()) { esito.vuoti++; continue; }
    scriviCasella(sdt, v.replace(/\r\n|\r|\v/g, "\n"));
    esito.caselle++;
  }
}

// ---------- proprietà personalizzate ----------
const VT = "http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes";
function proprieta(xml, valori, esito) {
  const doc = parser().parseFromString(xml, "application/xml");
  const props = {};
  for (const p of Array.from(doc.documentElement.childNodes).filter(n => n.nodeType === 1)) {
    const nome = p.getAttribute("name");
    const v = Array.from(p.childNodes).find(n => n.nodeType === 1);
    if (!nome || !v) continue;
    let nuovo = valori[nome];
    if (nuovo !== undefined && String(nuovo).trim()) {
      if (nome === "Condominio") { nuovo = "[" + String(nuovo).trim().replace(/^\[|\]$/g, "").toUpperCase() + "]"; esito.condominio = true; }
      if (v.textContent !== nuovo) v.textContent = nuovo;
      esito.proprieta++;
    }
    props[nome] = v.textContent;
  }
  return { xml: serializza(doc), props };
}

// ---------- campi DOCPROPERTY e IF (risultato calcolato come farebbe Word con F9) ----------
// I campi restano nel documento: Word li può aggiornare di nuovo. Si toccano solo i campi che usano le proprietà.
function campi(doc, props) {
  for (const body of [doc.documentElement]) {
    const runs = discendenti(body, "r");
    // elenco degli eventi: begin / instr / separate / end / testo
    const pila = [];
    const campiTrovati = [];
    for (const r of runs) {
      for (const c of Array.from(r.childNodes)) {
        if (c.nodeType !== 1) continue;
        if (isW(c, "fldChar")) {
          const t = c.getAttributeNS(W, "fldCharType") || c.getAttribute("w:fldCharType");
          if (t === "begin") pila.push({ codice: [], risultato: [], separato: false, inizio: r, figli: [] });
          else if (t === "separate" && pila.length) { pila[pila.length - 1].separato = true; pila[pila.length - 1].sep = r; }
          else if (t === "end" && pila.length) {
            const f = pila.pop(); f.fine = r;
            if (pila.length) { const g = pila[pila.length - 1]; (g.separato ? g.risultato : g.codice).push({ campo: f }); g.figli.push(f); }
            else campiTrovati.push(f);
          }
        } else if (isW(c, "instrText") && pila.length) {
          const f = pila[pila.length - 1];
          if (!f.separato) f.codice.push(c.textContent);
          else f.risultato.push({ testo: c.textContent, run: r });        // risultato di un campo dentro il codice di un altro
        } else if (isW(c, "t") && pila.length) {
          const f = pila[pila.length - 1];
          if (f.separato) f.risultato.push({ testo: c.textContent, run: r });
        }
      }
    }
    for (const f of campiTrovati) valuta(f, props, true);
  }
}

function codiceDi(f, props) {
  return f.codice.map(x => {
    if (typeof x === "string") return x;
    const v = valuta(x.campo, props, false);
    return v !== null ? v : x.campo.risultato.map(r => r.testo || "").join("");     // non calcolabile: risultato attuale
  }).join("");
}

// restituisce il testo del risultato; se "scrivi", sostituisce il risultato nel documento
function valuta(f, props, scrivi) {
  const codice = codiceDi(f, props).trim();
  const tipo = codice.split(/\s+/)[0].toUpperCase();
  let ris = null;
  if (tipo === "DOCPROPERTY") {
    const m = /^DOCPROPERTY\s+"?([^"\s\\]+)"?(.*)$/i.exec(codice);
    if (m && m[1] in props) {
      ris = props[m[1]];
      if (/\\\*\s*Upper/i.test(m[2])) ris = ris.toUpperCase();
      if (/\\\*\s*Lower/i.test(m[2])) ris = ris.toLowerCase();
    }
  } else if (tipo === "IF") {
    ris = valutaIf(codice.slice(2));
  }
  if (ris !== null && scrivi) sostituisciRisultato(f, ris);
  return ris;
}

function tokens(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (s[i] === '"') {
      let j = i + 1, t = "";
      while (j < s.length && s[j] !== '"') { t += s[j]; j++; }
      out.push(t); i = j + 1;
    } else {
      let t = "";
      while (i < s.length && !/\s/.test(s[i])) { t += s[i]; i++; }
      out.push(t);
    }
  }
  return out;
}

function valutaIf(resto) {
  const t = tokens(resto);
  if (t.length < 3) return null;
  const [a, op, b] = t;
  const vero = t[3] ?? "", falso = t[4] ?? "";
  const num = x => provaImporto(x);
  let ok;
  const na = num(a), nb = num(b);
  const confr = na !== null && nb !== null ? na - nb : a.localeCompare(b);
  switch (op) {
    case "=": ok = b.includes("*") || b.includes("?") ? new RegExp("^" + b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$").test(a) : a === b; break;
    case "<>": ok = a !== b; break;
    case ">": ok = confr > 0; break;
    case "<": ok = confr < 0; break;
    case ">=": ok = confr >= 0; break;
    case "<=": ok = confr <= 0; break;
    default: return null;
  }
  return ok ? vero : falso;
}

function sostituisciRisultato(f, ris) {
  if (!f.separato || !f.sep || !f.fine) return;
  const doc = f.sep.ownerDocument;
  // run del risultato: dopo il "separate" e prima dell'"end", anche in paragrafi diversi (stesso contenitore)
  const daTogliere = [];
  let rPr = null;
  let n = successivo(f.sep);
  while (n && n !== f.fine) {
    if (isW(n, "r")) {
      if (!rPr && figlio(n, "rPr") && discendenti(n, "t").length) rPr = figlio(n, "rPr").cloneNode(true);
      daTogliere.push(n);
    }
    n = successivo(n);
  }
  // si sostituiscono solo risultati in un unico paragrafo (sempre così nei modelli)
  if (daTogliere.some(x => x.parentNode !== f.fine.parentNode)) return;
  for (const x of daTogliere) x.parentNode.removeChild(x);
  if (ris !== "") f.fine.parentNode.insertBefore(run(doc, rPr || figlio(f.fine, "rPr"), ris), f.fine);
}

// nodo successivo in ordine di documento, senza entrare nei run
function successivo(n) {
  if (n.firstChild && !isW(n, "r")) return n.firstChild.nodeType === 1 ? n.firstChild : avanti(n.firstChild);
  return avanti(n);
}
function avanti(n) {
  while (n) {
    if (n.nextSibling) { const s = n.nextSibling; if (s.nodeType === 1) return s; n = s; continue; }
    n = n.parentNode;
    if (!n || n.nodeType !== 1) return null;
  }
  return null;
}

// ---------- Capo III e riepilogo delle spese ----------
const capoversi = t => String(t || "").replace(/\r\n/g, "\n").split("\n").map(x => x.trim()).filter(Boolean);
const unisci = t => capoversi(t).join(" ").replace(/\.+$/, "") + ".";
const pulisci = t => String(t || "").replace(/[\r\n\v]/g, " ").trim();

function stileDi(p) { const pPr = figlio(p, "pPr"); return pPr ? val(figlio(pPr, "pStyle")) : ""; }

function scriviCapo3(doc, voci, stili) {
  const sCapo = stili.capo, sArt = stili.articolo;
  if (!sCapo || !sArt) return false;
  const body = figlio(doc.documentElement, "body");
  const blocchi = Array.from(body.childNodes).filter(n => n.nodeType === 1);
  let capo = 0, inizio = -1, fine = -1;
  for (let i = 0; i < blocchi.length; i++) {
    const b = blocchi[i];
    if (!isW(b, "p")) continue;
    const st = stileDi(b);
    if (st === sCapo) {
      capo++;
      if (capo === 3) inizio = i + 1;
      else if (capo > 3 && inizio >= 0) { fine = i; break; }
      continue;
    }
    if (capo === 3 && st === sArt && /^quotazione/i.test(testo(b).trim())) { fine = i; break; }
  }
  if (inizio < 0 || fine < inizio) return false;

  const righe = [];
  const par = (t, titolo) => righe.push({ t: pulisci(t), titolo });
  for (const v of voci) {
    par(v.Titolo && v.Titolo.trim() ? v.Titolo.trim() : "Categoria di lavoro", true);
    for (const c of capoversi(v.Descrizione)) par(c, false);
    if (v.Materiali && v.Materiali.trim()) par("Materiali e prodotti: " + unisci(v.Materiali), false);
    if (v.Prescrizioni && v.Prescrizioni.trim()) par("Prescrizioni particolari: " + unisci(v.Prescrizioni), false);
    const um = (v.Um || "").trim();
    const tot = (v.AMisura ? "Importo stimato a misura € " : "Totale a corpo € ") + importo(importoVoce(v));
    righe.push({
      t: voceCalcolata(v)
        ? (v.AMisura ? "Quantità presunta: " : "Quantità indicativa: ") + (um ? um + " " : "") + String(v.Quantita).trim() +
          "\t€/" + (um || "u.m.") + " " + importo(provaImporto(v.PrezzoUnitario)) + "\t" + tot
        : tot,
      titolo: false,
    });
    if (v.AMisura) par("Lavorazione a misura: il compenso è determinato applicando il prezzo unitario alle quantità effettivamente eseguite e misurate dal Direttore dei lavori.", false);
  }

  const prima = blocchi[fine] || null;
  for (let i = inizio; i < fine; i++) {
    const b = blocchi[i];
    if (isW(b, "sectPr")) continue;
    body.removeChild(b);
  }
  for (const r of righe) {
    const pPr = wEl(doc, "pPr");
    if (r.titolo) pPr.appendChild(wEl(doc, "pStyle", { val: sArt }));
    body.insertBefore(paragrafo(doc, pPr, null, r.t), prima);
  }
  riepilogo(doc, voci);
  return true;
}

function celle(tr) { return figli(tr, "tc").concat(figli(tr, "sdt").flatMap(s => figli(figlio(s, "sdtContent") || s, "tc"))); }

// riga nuova con la stessa forma di "modello" e i testi indicati
function rigaCome(modello, testi) {
  const doc = modello.ownerDocument;
  const tr = wEl(doc, "tr");
  const trPr = figlio(modello, "trPr");
  if (trPr) tr.appendChild(trPr.cloneNode(true));
  celle(modello).forEach((tc, i) => {
    const nuova = wEl(doc, "tc");
    const tcPr = figlio(tc, "tcPr");
    if (tcPr) nuova.appendChild(tcPr.cloneNode(true));
    const p0 = discendenti(tc, "p")[0];
    const pPr = p0 ? figlio(p0, "pPr") : null;
    nuova.appendChild(paragrafo(doc, pPr, primoRPr(tc), testi[i] ?? ""));
    tr.appendChild(nuova);
  });
  return tr;
}

function riepilogo(doc, voci) {
  for (const t of discendenti(doc, "tbl")) {
    const righe = figli(t, "tr");
    const primo = tr => { const c = celle(tr)[0]; return c ? testo(c).trim() : ""; };
    const art = righe.filter(r => /^Art\. III/i.test(primo(r)));
    const sic = righe.find(r => /^Costi della sicurezza/i.test(primo(r)));
    const tot = righe.find(r => /^TOTALE/i.test(primo(r)));
    if (!sic || !tot) continue;
    for (const r of art) t.removeChild(r);
    voci.forEach((v, k) => {
      const testi = ["Art. III." + (k + 1) + " - " + (v.Titolo || "").trim() + (v.AMisura ? " (a misura, stimato)" : ""), "€", importo(importoVoce(v))];
      t.insertBefore(rigaCome(sic, testi), sic);
    });
    break;
  }
}

// ---------- tabelle della relazione OSP ----------
function tabelleOsp(doc, fasi) {
  const righeFasi = [], righeEl = [];
  fasi.forEach((f, i) => {
    const n = String(i + 1);
    const g = Osp.giorniFase(f);
    righeFasi.push([n, f.Descrizione || "", Osp.periodo(f), g === null ? "" : String(g), importo(Osp.mqFase(f)), importo(Osp.mqGiorniFase(f))]);
    for (const e of f.Elementi) {
      const mq = Osp.mqElemento(e);
      righeEl.push([n, e.Tipo || "", e.Lunghezza || "", e.Larghezza || "", mq === null ? "" : importo(mq)]);
    }
  });
  for (const t of discendenti(doc, "tbl")) {
    const righe = figli(t, "tr");
    if (righe.length < 2) continue;
    const intest = celle(righe[0]).map(c => testo(c).trim());
    if ((intest[0] || "").toLowerCase() !== "fase") continue;
    let nuove, totaleInFondo;
    if (/^descrizione/i.test(intest[1] || "")) { nuove = righeFasi; totaleInFondo = true; }
    else if (/^tipologia/i.test(intest[1] || "")) { nuove = righeEl; totaleInFondo = false; }
    else continue;
    const dati = righe.slice(1, totaleInFondo ? -1 : undefined);
    if (!dati.length) continue;
    const modello = dati[0];
    const dopo = totaleInFondo ? righe[righe.length - 1] : null;
    for (const r of nuove) t.insertBefore(rigaCome(modello, r), dopo);
    for (const r of dati) t.removeChild(r);
  }
}

// ---------- impostazioni: aggiorna i campi all'apertura (sommario del Capitolato) ----------
function aggiornaCampiAllApertura(xml) {
  const doc = parser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  if (figli(root, "updateFields").length) return xml;
  const u = wEl(doc, "updateFields", { val: "true" });
  // va dopo gli elementi che lo precedono nello schema: in pratica basta prima di "compat" o in fondo prima di "rsids"
  const dopo = figlio(root, "hdrShapeDefaults") || figlio(root, "footnotePr") || figlio(root, "endnotePr") || figlio(root, "compat");
  root.insertBefore(u, dopo || null);
  return serializza(doc);
}

function serializza(doc) {
  let s = serializer().serializeToString(doc);
  if (!s.startsWith("<?xml")) s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + s;
  return s;
}

function stiliCapo(stylesXml) {
  const doc = parser().parseFromString(stylesXml, "application/xml");
  let capo = "", articolo = "";
  for (const s of discendenti(doc, "style")) {
    const nome = val(figlio(s, "name")).toLowerCase();
    const id = s.getAttributeNS(W, "styleId") || s.getAttribute("w:styleId");
    if (nome === "capo 1") capo = id;
    if (nome === "aricolo") articolo = id;
  }
  return { capo, articolo };
}

/**
 * Compila un modello.
 * @param {ArrayBuffer|Uint8Array} modello  file .docx
 * @param {object} opz { valori, voci, fasi, dati, aggiornaCampi }
 *   valori: nome -> testo; voci: Capo III (solo Capitolato); fasi: relazione OSP;
 *   dati: oggetto da salvare nel documento (appalto e atto)
 * @returns {Promise<{base64:string, esito:object}>}
 */
export async function compila(modello, opz) {
  const { valori = {}, voci = null, fasi = null, dati = null, aggiornaCampi = false } = opz || {};
  const zip = await zipLib().loadAsync(modello);
  const esito = { caselle: 0, vuoti: 0, proprieta: 0, condominio: false, voci: -1, nonInScheda: new Set() };

  let props = {};
  if (zip.file("docProps/custom.xml")) {
    const r = proprieta(await zip.file("docProps/custom.xml").async("string"), valori, esito);
    zip.file("docProps/custom.xml", r.xml);
    props = r.props;
  }

  const parti = Object.keys(zip.files).filter(n => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
  const stili = zip.file("word/styles.xml") ? stiliCapo(await zip.file("word/styles.xml").async("string")) : {};
  for (const nome of parti) {
    const doc = parser().parseFromString(await zip.file(nome).async("string"), "application/xml");
    if (nome === "word/document.xml") {
      if (voci && voci.length && scriviCapo3(doc, voci, stili)) esito.voci = voci.length;
      if (fasi) tabelleOsp(doc, fasi);
    }
    caselle(doc, valori, esito);
    campi(doc, props);
    zip.file(nome, serializza(doc));
  }
  if (aggiornaCampi && zip.file("word/settings.xml"))
    zip.file("word/settings.xml", aggiornaCampiAllApertura(await zip.file("word/settings.xml").async("string")));
  if (dati) await scriviParteDati(zip, dati);

  // niente voci di cartella nello zip: Word in alcuni casi (servizi cloud) rifiuta i file che le hanno
  for (const nome of Object.keys(zip.files)) if (zip.files[nome] && zip.files[nome].dir) delete zip.files[nome];   // solo la voce della cartella, non i file
  const base64 = await zip.generateAsync({ type: "base64", compression: "DEFLATE" });
  return { base64, esito };
}

export function descriviEsito(e) {
  let s = "Caselle compilate: " + e.caselle;
  if (e.condominio) s += "\nRisposta Condominio SI/NO aggiornata";
  if (e.voci >= 0) s += "\nCapo III: " + e.voci + " articoli e riepilogo delle spese scritti dalle voci";
  if (e.vuoti > 0) s += "\nCaselle da compilare (dato vuoto nella scheda): " + e.vuoti;
  if (e.nonInScheda && e.nonInScheda.size) s += "\nCaselle con nomi che la scheda non conosce: " + Array.from(e.nonInScheda).join(", ");
  return s;
}
