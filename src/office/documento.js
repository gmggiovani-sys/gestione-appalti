/* global Office, Word */
// Collegamento con Word (Office.js): dati dell'appalto nel documento aperto, nuovi documenti dai modelli,
// aggiornamento delle caselle del documento aperto, tabelle inserite nel documento.
import { NS, xmlDati, leggiXmlDati } from "../docx/dati.js";

const promessa = (fn) => new Promise((ok, ko) => fn(r => r.status === Office.AsyncResultStatus.Succeeded ? ok(r.value) : ko(r.error)));

function parti() {
  return promessa(cb => Office.context.document.customXmlParts.getByNamespaceAsync(NS, cb));
}

// { appalto, atto, documento } salvati in questo documento, oppure null
export async function leggiDati() {
  const elenco = await parti();
  for (const p of elenco) {
    const xml = await promessa(cb => p.getXmlAsync(cb));
    const d = leggiXmlDati(xml);
    if (d && d.appalto) return d;
  }
  return null;
}

// sostituisce i dati salvati nel documento (Word li conserva quando il file si salva)
export async function scriviDati(dati) {
  const vecchie = await parti();
  await promessa(cb => Office.context.document.customXmlParts.addAsync(xmlDati(dati), cb));
  for (const p of vecchie) await promessa(cb => p.deleteAsync(cb));
}

export const supporta = (versione) => Office.context.requirements.isSetSupported("WordApi", versione);

// apre un nuovo documento Word con il .docx compilato (base64)
export async function apriNuovoDocumento(base64) {
  if (!supporta("1.3")) throw new Error("Questa versione di Word non permette di aprire documenti nuovi dall'add-in (serve WordApi 1.3).");
  await Word.run(async ctx => {
    const d = ctx.application.createDocument(base64);
    d.open();
    await ctx.sync();
  });
}

// Aggiorna le caselle del documento aperto con i valori indicati (testo, intestazioni e piè di pagina).
// Restituisce { caselle, vuoti, nonInScheda:Set, definitivo:false }
export async function aggiornaCaselle(valori) {
  const esito = { caselle: 0, vuoti: 0, nonInScheda: new Set(), condominio: false };
  await Word.run(async ctx => {
    const insiemi = [ctx.document.contentControls];
    const sezioni = ctx.document.sections;
    sezioni.load("items");
    await ctx.sync();
    for (const s of sezioni.items)
      for (const tipo of ["Primary", "FirstPage", "EvenPages"]) {
        insiemi.push(s.getHeader(tipo).contentControls);
        insiemi.push(s.getFooter(tipo).contentControls);
      }
    const letti = [];
    for (const c of insiemi) {
      try { c.load("items/tag,items/text"); await ctx.sync(); letti.push(c); }
      catch (e) { /* intestazione o piè di pagina non presente */ }
    }
    for (const c of letti) {
      for (const cc of c.items) {
        const tag = (cc.tag || "").trim();
        if (!tag) continue;
        if (!(tag in valori)) { esito.nonInScheda.add(tag); continue; }
        const v = String(valori[tag] ?? "");
        if (!v.trim()) { esito.vuoti++; continue; }
        const testo = v.replace(/\r\n|\r|\n/g, "\v");
        if (cc.text !== testo) cc.insertText(testo, "Replace");
        esito.caselle++;
      }
    }
    await ctx.sync();

    // Condominio SI/NO e altre proprietà usate nei campi del documento
    if (supporta("1.3")) {
      const props = ctx.document.properties.customProperties;
      props.load("items/key,items/value");
      await ctx.sync();
      for (const p of props.items) {
        let v = valori[p.key];
        if (v === undefined || !String(v).trim()) continue;
        if (p.key === "Condominio") { v = "[" + String(v).trim().replace(/^\[|\]$/g, "").toUpperCase() + "]"; esito.condominio = true; }
        if (String(p.value) !== v) props.add(p.key, v);
      }
      await ctx.sync();
    }
    // campi IF/DOCPROPERTY: si aggiornano dove Word lo permette all'add-in
    if (supporta("1.5")) {
      try {
        const campi = ctx.document.body.fields;
        campi.load("items");
        await ctx.sync();
        for (const f of campi.items) f.updateResult();
        await ctx.sync();
      } catch (e) { /* aggiornamento dei campi non disponibile */ }
    }
  });
  return esito;
}

// inserisce una tabella al punto del cursore
export async function inserisciTabella(righe) {
  await Word.run(async ctx => {
    const sel = ctx.document.getSelection();
    const t = sel.insertTable(righe.length, righe[0].length, "After", righe);
    t.headerRowCount = 1;
    await ctx.sync();
  });
}

// nome del file aperto (se Word lo fornisce), per suggerire dove si trova
export function nomeFile() {
  try { return Office.context.document.url || ""; } catch (e) { return ""; }
}
