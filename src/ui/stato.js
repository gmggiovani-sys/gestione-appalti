// Stato del pannello: catalogo (campi, atti, voci tipo), appalto aperto, salvataggio nel documento
// e nella memoria di questo computer (l'ultima versione di ogni appalto, per i documenti aperti dopo).
import * as Doc from "../office/documento.js";
import * as A from "../core/appalto.js";
import * as Prof from "../core/professionisti.js";
import * as Rubrica from "../core/rubrica.js";

export const stato = {
  catalogo: null,         // { campi, atti, vociTipo }
  appalto: null,          // appalto aperto
  documento: "",          // ruolo di questo documento: "CON", "CAP", codice dell'atto, "" (scheda)
  atto: null,             // { Tipo, Numero } se il documento è un atto
  nota: "",               // come sono stati caricati i dati
  inWord: false,
};

const ascoltatori = [];
export const alCambio = fn => ascoltatori.push(fn);
export const avvisa = () => ascoltatori.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

// ----- catalogo -----
const json = async nome => { const r = await fetch("modelli/" + nome, { cache: "no-cache" }); if (!r.ok) throw new Error("Manca modelli/" + nome); return r.json(); };

export async function caricaCatalogo() {
  if (stato.catalogo) return stato.catalogo;
  const [campi, atti, voci] = await Promise.all([json("campi.json"), json("atti.json"), json("voci.json").catch(() => [])]);
  for (const d of campi.concat(atti.flatMap(a => a.Campi))) if (!Array.isArray(d.Opzioni)) d.Opzioni = [];
  stato.catalogo = { campi, atti, vociTipo: voci };
  return stato.catalogo;
}
export const defAtto = codice => stato.catalogo.atti.find(a => a.Codice.toLowerCase() === String(codice).toLowerCase());

export async function modello(nomeFile) {
  const r = await fetch("modelli/" + encodeURIComponent(nomeFile), { cache: "no-cache" });
  if (!r.ok) throw new Error("Manca il modello " + nomeFile);
  return r.arrayBuffer();
}

// ----- memoria di questo computer -----
const MEM = "ga.";
function memLeggi(k, def) { try { const v = localStorage.getItem(MEM + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
function memScrivi(k, v) { try { localStorage.setItem(MEM + k, JSON.stringify(v)); return true; } catch (e) { return false; } }

export function appaltiRecenti() {
  const indice = memLeggi("indice", {});
  return Object.entries(indice).map(([Id, x]) => ({ Id, ...x })).sort((p, q) => (q.Salvato || "").localeCompare(p.Salvato || ""));
}
export const appaltoLocale = id => { const a = memLeggi("appalto." + id, null); return a ? A.normalizza(a) : null; };
function salvaLocale(a) {
  memScrivi("appalto." + a.Id, a);
  const indice = memLeggi("indice", {});
  indice[a.Id] = { Codice: a.Codice, Nome: a.Nome, Salvato: a.Salvato };
  memScrivi("indice", indice);
}
export function dimenticaLocale(id) {
  try { localStorage.removeItem(MEM + "appalto." + id); } catch (e) { /* niente */ }
  const indice = memLeggi("indice", {}); delete indice[id]; memScrivi("indice", indice);
}

export const rubrica = () => Rubrica.normalizza(memLeggi("rubrica", []));
export const salvaRubrica = r => memScrivi("rubrica", r);
export const testiTipo = () => (memLeggi("testi", []) || []).filter(x => x && x.Campo);
export const salvaTestiTipo = l => memScrivi("testi", l);
export const vociTipoLocali = () => memLeggi("vociTipo", []);
export const salvaVociTipoLocali = v => memScrivi("vociTipo", v);
export const preferenza = (k, def) => memLeggi("pref." + k, def);
export const salvaPreferenza = (k, v) => memScrivi("pref." + k, v);

// ----- appalto del documento -----
export async function carica() {
  stato.appalto = null; stato.documento = ""; stato.atto = null; stato.nota = "";
  if (!stato.inWord) return;
  const d = await Doc.leggiDati();
  if (!d) return;
  let a = A.normalizza(d.appalto);
  stato.documento = d.documento || ""; stato.atto = d.atto || null;
  const locale = appaltoLocale(a.Id);
  if (locale && (locale.Salvato || "") > (a.Salvato || "")) {
    a = locale;
    stato.nota = "Dati aggiornati con l'ultima versione salvata su questo computer (" + quando(a.Salvato) + ").";
    await scriviNelDocumento(a);
  } else if (!locale || (a.Salvato || "") > (locale.Salvato || "")) salvaLocale(a);
  Prof.migra(a);
  stato.appalto = a;
}

export function quando(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("it-IT") + " " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

async function scriviNelDocumento(a) {
  if (!stato.inWord) return;
  await Doc.scriviDati({ appalto: a, documento: stato.documento, atto: stato.atto });
}

let timer = null, inCorso = Promise.resolve();
// salva subito (nel documento e su questo computer)
export function salva() {
  clearTimeout(timer); timer = null;
  const a = stato.appalto;
  if (!a) return Promise.resolve();
  Prof.applica(a);
  a.Salvato = new Date().toISOString();
  salvaLocale(a);
  inCorso = inCorso.then(() => scriviNelDocumento(a)).catch(e => { console.error(e); throw e; });
  avvisa();
  return inCorso;
}
// salva poco dopo l'ultima modifica (mentre si scrive nei campi)
export function salvaPresto() {
  clearTimeout(timer);
  timer = setTimeout(() => { salva().catch(() => {}); }, 900);
}

// usa nel documento un appalto (nuovo, importato o dai recenti)
export async function usa(a, documento) {
  stato.appalto = A.normalizza(a);
  if (documento !== undefined) stato.documento = documento;
  Prof.migra(stato.appalto);
  await salva();
}

// valori per compilare: scheda calcolata (+ dati dell'atto), con tutti i campi del catalogo
export function campiVuoti() {
  const d = {};
  for (const c of stato.catalogo.campi) d[c.Nome] = "";
  for (const a of stato.catalogo.atti) for (const c of a.Campi) d[c.Nome] = "";
  return d;
}
