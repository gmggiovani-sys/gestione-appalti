// Professionisti dell'appalto (anagrafica) e ruoli (DL, RL, CSE, CSP, Progettista, Tecnico delle pratiche).
// Un professionista può avere più ruoli. I dati finiscono nei campi dei modelli: prefisso del ruolo + suffisso
// (DL_nome, CSE_PEC, Tec_iscritto…). Come Model/Professionisti.cs della versione Windows.

import { leggi, imposta, get, set, nuovoId } from "./appalto.js";
import * as Genere from "./genere.js";

// chiave, etichetta, suffisso nei modelli
export const CAMPI = [
  ["Titolo", "Titolo (Arch., Ing., Geom., Dott.…)", ""],
  ["Nome", "Nome e cognome", ""],
  ["Genere", "Genere (articoli e concordanze)", ""],
  ["Albo", "Ordine/Collegio (es. degli Architetti P.P.C.)", "albo"],
  ["AlboSede", "Ordine/Collegio di (provincia)", "albo_sede"],
  ["AlboNumero", "Numero di iscrizione", "albo_numero"],
  ["CF", "Codice fiscale", "CF"],
  ["PIVA", "Partita IVA", "PIVA"],
  ["Studio", "Indirizzo dello studio", "studio"],
  ["Tel", "Telefono", "tel"],
  ["Email", "E-mail", "email"],
  ["PEC", "PEC", "PEC"],
];

export const pGet = (p, k) => leggi(p.Dati, k);
export const pSet = (p, k, v) => imposta(p.Dati, k, v);
export const nomeCompleto = p => (pGet(p, "Titolo") + " " + pGet(p, "Nome")).trim();
export function nuovoProfessionista() { return { Id: nuovoId(), Dati: [] }; }

// Valori per i modelli: "nome" = titolo + nome e cognome; forme del genere
export function perModelli(p) {
  const d = {};
  d.nome = p ? nomeCompleto(p) : "";
  d.titolo = p ? pGet(p, "Titolo") : "";
  d.nome_proprio = p ? pGet(p, "Nome") : "";
  for (const [k, , suf] of CAMPI) if (suf) d[suf] = p ? pGet(p, k) : "";
  const f = !!p && Genere.femminile(pGet(p, "Genere"), pGet(p, "Titolo"), pGet(p, "Nome"));
  Object.assign(d, Genere.valori(f));
  return d;
}

export const RUOLI = [
  { Codice: "DL", Nome: "Direttore dei lavori", Prefisso: "DL_" },
  { Codice: "RL", Nome: "Responsabile dei lavori (art. 89 D.Lgs. 81/2008)", Prefisso: "RL_", AncheCommittente: true,
    Nota: "Un professionista oppure il Committente (per il condominio: l'amministratore pro tempore)" },
  { Codice: "CSE", Nome: "Coordinatore per la sicurezza in fase di esecuzione", Prefisso: "CSE_" },
  { Codice: "CSP", Nome: "Coordinatore per la sicurezza in fase di progettazione", Prefisso: "CSP_" },
  { Codice: "PROG", Nome: "Progettista", Prefisso: "Prog_" },
  { Codice: "TEC", Nome: "Tecnico delle pratiche (OSP, asseverazioni)", Prefisso: "Tec_", Riserva: "DL",
    Nota: "Se non assegnato: il Direttore dei lavori" },
];
export const ruolo = codice => RUOLI.find(r => r.Codice === codice);
export const ID_COMMITTENTE = "COMMITTENTE";

export const assegnato = (a, codice) => leggi(a.Ruoli, codice);
export function professionistaDi(a, codice) {
  const id = assegnato(a, codice);
  return id ? a.Professionisti.find(p => p.Id === id) || null : null;
}
export const ruoliDi = (a, p) => RUOLI.filter(r => a.Ruoli.some(v => v.Nome === r.Codice && v.Testo === p.Id));
export const condominio = a => get(a, "Condominio").trim().replace(/^\[|\]$/g, "").toUpperCase() === "SI";

// Scrive nei campi dell'appalto i dati dei professionisti secondo i ruoli
export function applica(a) {
  for (const r of RUOLI) {
    let d;
    if (r.AncheCommittente && assegnato(a, r.Codice) === ID_COMMITTENTE) d = dalCommittente(a);
    else {
      let p = professionistaDi(a, r.Codice);
      if (!p && r.Riserva) p = professionistaDi(a, r.Riserva);
      d = perModelli(p);
      if (r.AncheCommittente) d.qualita = p ? "professionista " + d.incaricato + " dal Committente" : "";
    }
    for (const k of Object.keys(d)) set(a, r.Prefisso + k, d[k]);
  }
}

// Il Committente come titolare del ruolo: per il condominio l'amministratore pro tempore
export function dalCommittente(a) {
  const d = perModelli(null);
  const cond = condominio(a);
  const nome = cond ? get(a, "Amm_nome") : get(a, "Comm_nome");
  d.nome = nome; d.nome_proprio = nome;
  d.CF = cond ? get(a, "Amm_CF") : get(a, "Comm_CF_PIVA");
  d.studio = cond ? get(a, "Amm_studio") : get(a, "Comm_residenza_sede");
  d.tel = cond ? get(a, "Amm_tel") : "";
  d.PEC = get(a, "Committente_PEC");
  const f = !!nome && Genere.femminile(cond ? get(a, "Amm_genere") : "", "", nome);
  Object.assign(d, Genere.valori(f));
  d.qualita = cond ? "amministratore pro tempore del Condominio di " + get(a, "Cond_indirizzo") + ", Committente" : "Committente";
  return d;
}

export function nomeCommittente(g) {
  const cond = String(g("Condominio")).trim().replace(/^\[|\]$/g, "").toUpperCase() === "SI";
  const n = cond ? g("Amm_nome") : g("Comm_nome");
  if (cond) return "Il Committente – amministratore pro tempore" + (n ? " " + n : "");
  return "Il Committente" + (n ? " – " + n : "");
}

// Appalti precedenti: DL e CSE scritti nei campi diventano professionisti con il loro ruolo
export function migra(a) {
  if (a.Professionisti.length > 0) return false;
  let fatto = false;
  for (const r of [ruolo("DL"), ruolo("CSE")]) {
    const nome = get(a, r.Prefisso + "nome").trim();
    if (!nome) continue;
    let p = a.Professionisti.find(x => nomeCompleto(x).toLowerCase() === nome.toLowerCase());
    if (!p) {
      p = nuovoProfessionista();
      pSet(p, "Nome", nome);
      for (const [k, , suf] of CAMPI) if (suf) pSet(p, k, get(a, r.Prefisso + suf));
      a.Professionisti.push(p);
    }
    imposta(a.Ruoli, r.Codice, p.Id);
    fatto = true;
  }
  return fatto;
}
