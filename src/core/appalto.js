// Dati di un appalto: stessa struttura dell'appalto.json della versione Windows,
// così si può importare ed esportare tra le due versioni.
//   { Codice, Nome, Creato, Campi:[{Nome,Testo}], Atti:[…], Voci:[…], Professionisti:[{Id,Dati:[…]}], Ruoli:[{Nome,Testo}],
//     Allegati:[{Codice,Testo,Incluso,File}] }
// La versione web aggiunge: Id (identifica l'appalto tra documenti diversi) e Salvato (data e ora dell'ultima modifica).

import { provaImporto, provaData, r2 } from "./formati.js";

export function nuovoId() {
  const a = new Uint8Array(16);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}

export function nuovo(codice, nome) {
  return {
    Codice: codice || "", Nome: nome || "", Creato: new Date().toISOString().slice(0, 10),
    Campi: [], Atti: [], Voci: [], Professionisti: [], Ruoli: [], Allegati: [],
    Id: nuovoId(), Salvato: new Date().toISOString(),
  };
}

// completa un oggetto letto da JSON (versione Windows o documenti precedenti)
export function normalizza(a) {
  a = a || {};
  for (const k of ["Campi", "Atti", "Voci", "Professionisti", "Ruoli", "Allegati"]) if (!Array.isArray(a[k])) a[k] = [];
  a.Allegati = a.Allegati.filter(Boolean).map(x => ({ Codice: x.Codice || "", Testo: x.Testo || "", Incluso: !!x.Incluso, File: (x.File || "").replace(/\\/g, "/") }));
  for (const p of a.Professionisti) { if (!Array.isArray(p.Dati)) p.Dati = []; if (!p.Id) p.Id = nuovoId(); }
  for (const x of a.Atti) { if (!Array.isArray(x.Dati)) x.Dati = []; x.Numero = Number(x.Numero) || 0; x.Definitivo = !!x.Definitivo; x.File = (x.File || "").replace(/\\/g, "/"); }
  // appalti della versione Windows: Id stabile ricavato da codice e data di creazione (stesso appalto, stesso Id)
  if (!a.Id) a.Id = (a.Codice || a.Creato) ? "win-" + String((a.Codice || "") + "-" + (a.Creato || "")).replace(/[^\w-]/g, "_") : nuovoId();
  if (!a.Salvato) a.Salvato = "";
  a.Codice = a.Codice || ""; a.Nome = a.Nome || "";
  return a;
}

export const titolo = a => ((a.Codice || "") + " " + (a.Nome || "")).trim();

// ----- liste {Nome, Testo} -----
export function leggi(elenco, nome) {
  const v = (elenco || []).find(c => c.Nome === nome);
  return v ? (v.Testo ?? "") : "";
}
export function imposta(elenco, nome, testo) {
  const v = elenco.find(c => c.Nome === nome);
  if (v) v.Testo = testo ?? ""; else elenco.push({ Nome: nome, Testo: testo ?? "" });
}
export function comeOggetto(elenco) {
  const d = {};
  for (const v of elenco || []) if (v && v.Nome) d[v.Nome] = v.Testo ?? "";
  return d;
}
export function daOggetto(d) {
  return Object.keys(d).map(k => ({ Nome: k, Testo: d[k] ?? "" }));
}

export const get = (a, nome) => leggi(a.Campi, nome);
export const set = (a, nome, testo) => imposta(a.Campi, nome, testo);
export const valori = a => comeOggetto(a.Campi);

// ----- atti -----
export const attoGet = (x, nome) => leggi(x.Dati, nome);
export const dataAtto = x => provaData(x.Data);

// ----- voci del Capo III -----
export function importoVoce(v) {
  const q = provaImporto(v.Quantita), p = provaImporto(v.PrezzoUnitario);
  if (q !== null && p !== null) return r2(q * p);
  const t = provaImporto(v.Totale);
  return t === null ? 0 : t;
}
export function voceCalcolata(v) {
  return provaImporto(v.Quantita) !== null && provaImporto(v.PrezzoUnitario) !== null;
}
export function nuovaVoce() {
  return { AMisura: false, Descrizione: "", Materiali: "", Prescrizioni: "", PrezzoUnitario: "", Quantita: "", Titolo: "", Totale: "", Um: "" };
}

export function copia(o) { return JSON.parse(JSON.stringify(o)); }

// JSON con le chiavi nell'ordine che si aspetta la versione Windows (DataContract), più Id e Salvato in fondo
export function perWindows(a) {
  const ord = (o, chiavi) => { const r = {}; for (const k of chiavi) if (k in o) r[k] = o[k]; for (const k of Object.keys(o)) if (!(k in r)) r[k] = o[k]; return r; };
  const val = l => (l || []).map(v => ({ Nome: v.Nome, Testo: v.Testo ?? "" }));
  const voce = v => ord({ ...nuovaVoce(), ...v }, ["AMisura", "Descrizione", "Materiali", "Prescrizioni", "PrezzoUnitario", "Quantita", "Titolo", "Totale", "Um"]);
  return {
    Codice: a.Codice || "", Nome: a.Nome || "", Creato: a.Creato || "",
    Campi: val(a.Campi),
    Atti: (a.Atti || []).map(x => ({ Tipo: x.Tipo, Numero: x.Numero || 0, Data: x.Data || "", Oggetto: x.Oggetto || "",
      File: (x.File || "").replace(/\//g, "\\"), Dati: val(x.Dati), Definitivo: !!x.Definitivo })),
    Voci: (a.Voci || []).map(voce),
    Professionisti: (a.Professionisti || []).map(p => ({ Id: p.Id, Dati: val(p.Dati) })),
    Ruoli: val(a.Ruoli),
    Allegati: (a.Allegati || []).map(x => ({ Codice: x.Codice || "", Testo: x.Testo || "", Incluso: !!x.Incluso, File: (x.File || "").replace(/\//g, "\\") })),
    Id: a.Id, Salvato: a.Salvato,
  };
}
