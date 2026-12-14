// Rubrica comune a tutti gli appalti: condomini, amministratori, committenti, imprese, professionisti.
// Stesso formato del rubrica.json della versione Windows: [{ Tipo, Nome, Dati: [{Nome, Testo}] }]
import { leggi } from "./appalto.js";
import { CAMPI as CAMPI_PROF, nomeCompleto, pGet, pSet, nuovoProfessionista } from "./professionisti.js";

export const TIPI = [
  { Codice: "Condominio", Nome: "Condominio", Gruppo: "1. Committente", Mostra: "Condominio=SI", CampoNome: "Cond_indirizzo",
    Campi: ["Cond_indirizzo", "Cond_CF"] },
  { Codice: "Amministratore", Nome: "Amministratore", Gruppo: "1. Committente", Mostra: "Condominio=SI", CampoNome: "Amm_nome",
    Campi: ["Amm_nome", "Amm_genere", "Amm_CF", "Amm_luogo_nascita", "Amm_data_nascita", "Amm_studio", "Amm_tel", "Committente_PEC"] },
  { Codice: "Committente", Nome: "Committente", Gruppo: "1. Committente", Mostra: "Condominio=NO", CampoNome: "Comm_nome",
    Campi: ["Comm_nome", "Comm_nascita_costituzione", "Comm_CF_PIVA", "Comm_residenza_sede", "Comm_legale_rappr", "Committente_PEC"] },
  { Codice: "Impresa", Nome: "Impresa", Gruppo: "2. Appaltatore", CampoNome: "App_ragione_sociale",
    Campi: ["App_ragione_sociale", "App_sede", "App_CF_PIVA", "App_CCIAA", "App_REA_numero", "App_LR_nome", "App_LR_genere",
      "App_LR_luogo_nascita", "App_LR_data_nascita", "App_patente_numero", "App_CCNL", "App_IBAN", "App_PEC", "App_tecnico_cantiere"] },
  // enti e amministrazioni, da riproporre negli altri appalti
  { Codice: "Ente suolo pubblico", Nome: "Ente per il suolo pubblico", Gruppo: "6. Enti e amministrazioni", CampoNome: "Ente_OSP_nome",
    Campi: ["Ente_OSP_nome", "Ente_OSP_comune", "Ente_OSP_ufficio", "Ente_OSP_indirizzo", "Ente_OSP_PEC", "Ente_OSP_tel"] },
  { Codice: "Ente edilizia", Nome: "Ufficio per l'edilizia", Gruppo: "6. Enti e amministrazioni", CampoNome: "Ente_SUE_nome",
    Campi: ["Ente_SUE_nome", "Ente_SUE_indirizzo", "Ente_SUE_PEC"] },
  { Codice: "ASL", Nome: "Azienda sanitaria", Gruppo: "6. Enti e amministrazioni", CampoNome: "Ente_ASL_nome", Campi: ["Ente_ASL_nome", "Ente_ASL_PEC"] },
  { Codice: "Ispettorato", Nome: "Ispettorato del lavoro", Gruppo: "6. Enti e amministrazioni", CampoNome: "Ente_ITL_nome", Campi: ["Ente_ITL_nome", "Ente_ITL_PEC"] },
];
export const PROFESSIONISTA = "Professionista";

const ordina = l => l.sort((x, y) => (x.Tipo || "").localeCompare(y.Tipo || "") || (x.Nome || "").localeCompare(y.Nome || "", "it", { sensitivity: "base" }));
const stesso = (a, b) => (a || "").localeCompare(b || "", "it", { sensitivity: "base" }) === 0;

export function normalizza(r) {
  const l = Array.isArray(r) ? r : [];
  for (const s of l) if (!Array.isArray(s.Dati)) s.Dati = [];
  migraProfessionisti(l);
  return ordina(l);
}

export const diTipo = (r, tipo) => r.filter(s => s.Tipo === tipo);

// aggiunge o aggiorna (stesso tipo e nome). true se nuovo
export function registra(r, tipo, valore) {
  const nome = (valore(tipo.CampoNome) || "").trim();
  if (!nome) return null;
  let s = r.find(x => x.Tipo === tipo.Codice && stesso(x.Nome, nome));
  const nuovo = !s;
  if (nuovo) { s = { Tipo: tipo.Codice, Nome: nome, Dati: [] }; r.push(s); }
  s.Dati = tipo.Campi.map(c => ({ Nome: c, Testo: (valore(c) || "").trim() }));
  ordina(r);
  return nuovo;
}

export function daProfessionista(p) {
  return { Tipo: PROFESSIONISTA, Nome: nomeCompleto(p), Dati: CAMPI_PROF.map(([k]) => ({ Nome: k, Testo: pGet(p, k) })) };
}
export function aProfessionista(s) {
  const p = nuovoProfessionista();
  for (const [k] of CAMPI_PROF) pSet(p, k, leggi(s.Dati, k));
  if (!nomeCompleto(p)) pSet(p, "Nome", s.Nome);
  return p;
}
export function registraProfessionista(r, p) {
  if (!nomeCompleto(p)) return null;
  const i = r.findIndex(x => x.Tipo === PROFESSIONISTA && stesso(x.Nome, nomeCompleto(p)));
  if (i >= 0) r.splice(i, 1);
  r.push(daProfessionista(p));
  ordina(r);
  return i < 0;
}

// voci "DL" e "CSE" della prima versione: diventano professionisti
function migraProfessionisti(r) {
  for (const vecchio of r.filter(x => x.Tipo === "DL" || x.Tipo === "CSE")) {
    const pre = vecchio.Tipo + "_";
    r.splice(r.indexOf(vecchio), 1);
    const esistente = r.find(x => x.Tipo === PROFESSIONISTA && stesso(x.Nome, vecchio.Nome));
    const p = esistente ? aProfessionista(esistente) : nuovoProfessionista();
    if (!esistente) pSet(p, "Nome", vecchio.Nome);
    for (const [k, , suf] of CAMPI_PROF) if (suf && !pGet(p, k)) pSet(p, k, leggi(vecchio.Dati, pre + suf));
    if (esistente) r.splice(r.indexOf(esistente), 1);
    r.push(daProfessionista(p));
  }
}
