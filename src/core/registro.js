// Registro degli atti: numerazione, sospensioni aperte, sintesi, nomi dei documenti, controlli di coerenza.
// Come Services/AttiService.cs e Services/ControlliService.cs della versione Windows (parte sui dati).
import * as F from "./formati.js";
import * as Osp from "./osp.js";
import * as Calcoli from "./calcoli.js";
import * as Allegati from "./allegati.js";
import { attoGet, dataAtto, comeOggetto, valori, importoVoce, get } from "./appalto.js";

// campi della scheda "fotografati" nell'atto alla sua data
export const SITUAZIONE = ["Consegna_data", "Sospensioni_giorni", "Termine_ultimazione", "Ultimazione_data"];
export const CARTELLA_CONTRATTO = "01 Contratto e capitolato";

export const contrattuale = x => ["CON", "CAP", "DOC"].includes(x.Tipo);
export function nomeContrattuale(tipo) {
  return { CON: "Contratto d'appalto", CAP: "Capitolato speciale d'appalto", DOC: "Documento contrattuale" }[tipo] || null;
}

export function sospensioneAperta(a) {
  return a.Atti.filter(x => x.Tipo === "VS").find(vs => !a.Atti.some(vr => vr.Tipo === "VR" && vr.Numero === vs.Numero)) || null;
}

// numero del nuovo atto, con eventuali blocchi e domande. { numero, blocco, domande: [] }
export function numero(a, def) {
  const stessi = a.Atti.filter(x => x.Tipo === def.Codice);
  const aperta = sospensioneAperta(a);
  const r = { numero: 0, blocco: "", domande: [] };
  const max = () => stessi.length ? Math.max(...stessi.map(x => x.Numero)) + 1 : 1;
  switch (def.Codice) {
    case "VC": case "VU": case "CRE":
      if (stessi.length) r.domande.push("Nel registro c'è già: " + (stessi[stessi.length - 1].File || def.Nome) + ". Crearne un altro comunque?");
      r.numero = stessi.length + 1;
      break;
    case "VS":
      if (aperta) { r.blocco = "La sospensione n. " + aperta.Numero + " del " + aperta.Data + " non è ancora chiusa da un verbale di ripresa."; return r; }
      r.numero = max();
      break;
    case "VR":
      if (!aperta) { r.blocco = "Non c'è una sospensione aperta: prima serve il verbale di sospensione."; return r; }
      r.numero = aperta.Numero;
      break;
    default:
      r.numero = max();
  }
  if (!["VC", "OdS", "OSP"].includes(def.Codice) && !a.Atti.some(x => x.Tipo === "VC"))
    r.domande.push("Non risulta il verbale di consegna: senza la data di consegna non si calcolano termine di ultimazione e ritardi. Continuare comunque?");
  return r;
}

export function presenti(a) {
  const p = [];
  if (get(a, "DL_nome")) p.push(get(a, "DL_nome") + ", Direttore dei lavori");
  if (get(a, "App_tecnico_cantiere")) p.push(get(a, "App_tecnico_cantiere") + ", per l'Appaltatore " + get(a, "App_ragione_sociale"));
  else if (get(a, "App_ragione_sociale")) p.push("per l'Appaltatore " + get(a, "App_ragione_sociale"));
  return p.join("; ");
}

// dati proposti per un nuovo atto
export function datiProposti(a, def) {
  const d = {};
  for (const c of def.Campi) d[c.Nome] = "";
  const oggi = F.data(F.oggi());
  d.Atto_data = oggi;
  if (def.Codice === "VU") d.Atto_data_ultimazione = oggi;
  if (def.Codice === "SAL") d.Atto_data_lavori = oggi;
  if ("Atto_presenti" in d) d.Atto_presenti = presenti(a);
  if (def.Codice === "OSP") {
    d.OSP_luogo = get(a, "Immobile_indirizzo");
    d.OSP_lavori = get(a, "Lavori_descrizione");
    d.OSP_sicurezza = (get(a, "CSE_nome")
      ? "Il Coordinatore per la sicurezza in fase di esecuzione dovrà verificare l'idoneità del PiMUS. "
      : "L'Appaltatore dovrà tenere in cantiere il PiMUS redatto ai sensi dell'art. 136 del D.Lgs. 81/2008. ") +
      "Per consentire il transito pedonale sarà predisposto un passaggio protetto al di sotto del ponteggio; l'intera porzione di marciapiede " +
      "interessata sarà messa in sicurezza e il ponteggio dovrà possedere tutte le caratteristiche necessarie a garantire il passaggio in " +
      "sicurezza sin dalla fase di montaggio, durante l'esecuzione dei lavori e fino allo smontaggio.";
  }
  return d;
}

// scheda calcolata come se l'atto fosse già registrato
export function schedaConAtto(a, def, numero, dati, precedenti) {
  const provv = { Tipo: def.Codice, Numero: numero, Data: dati.Atto_data || "", Dati: Object.keys(dati).map(k => ({ Nome: k, Testo: dati[k] })) };
  return Calcoli.scheda(valori(a), (precedenti || a.Atti).concat([provv]), a.Voci, a.Allegati);
}

// nome suggerito per il documento (come nella versione Windows)
export function pulisciNome(s) { return String(s).replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim(); }
export function nomeDocumento(def, numero, data, oggetto) {
  let nome = def.Prefisso + (def.Numerato ? " " + String(numero).padStart(2, "0") : "") + " - " + F.dataFile(data);
  if (oggetto && oggetto.trim()) nome += " - " + oggetto.trim().slice(0, 50);
  return def.Cartella + "/" + pulisciNome(nome) + ".docx";
}

export function sintesi(x) {
  const g = n => attoGet(x, n);
  switch (x.Tipo) {
    case "OdS": return x.Oggetto || "";
    case "VC": return "Termine ultimazione: " + g("Termine_ultimazione");
    case "VS": return g("Atto_motivo");
    case "VR": return g("Atto_giorni_sospensione") + " giorni di sospensione; nuovo termine " + g("Termine_ultimazione");
    case "SAL": return "A tutto il " + g("Atto_data_lavori") + ": progressivo euro " + g("Atto_importo_progressivo") +
      ", SAL euro " + g("Atto_importo_sal") + ", da pagare euro " + g("Atto_importo_pagare");
    case "VU": return "Ultimazione " + g("Atto_data_ultimazione") + " – " + g("Atto_esito_tempi");
    case "CRE": return "Credito residuo euro " + g("Atto_credito");
    case "OSP": return Osp.riepilogo(comeOggetto(x.Dati));
    case "CON": case "CAP": case "DOC": return "Dati dalla Scheda appalto";
  }
  return x.Oggetto || "";
}

export function ordinati(a) {
  const t = x => { const d = dataAtto(x); return d ? d.getTime() : Infinity; };
  return [...a.Atti].sort((x, y) => (contrattuale(x) ? 0 : 1) - (contrattuale(y) ? 0 : 1) || t(x) - t(y) || x.Tipo.localeCompare(y.Tipo) || x.Numero - y.Numero);
}

// ===== controlli di coerenza (dati della scheda e del registro) =====
// righe: { livello: "Errore" | "Avviso", dove, campo, valore, atteso, nota }
export function controlla(a, catalogo) {
  const out = [];
  const add = (livello, dove, campo, valore, atteso, nota) => out.push({ livello, dove, campo, valore: valore || "", atteso: atteso || "", nota });
  const s = Calcoli.scheda(valori(a), a.Atti, a.Voci, a.Allegati);
  const g = n => (s[n] ?? "").toString().trim();
  const etichetta = n => (catalogo.campi.find(c => c.Nome === n) || {}).Etichetta || n;

  const obbl = ["Condominio", "App_ragione_sociale", "App_CF_PIVA", "Lavori_descrizione", "Immobile_comune", "Immobile_indirizzo",
    "Importo_lavori", "Oneri_sicurezza", "Durata_giorni", "Durata_tipo", "Penale_giornaliera", "DL_nome"];
  if (g("Condominio").toUpperCase() === "SI") obbl.push("Cond_indirizzo", "Cond_CF", "Amm_nome", "Delibera_data");
  else obbl.push("Comm_nome", "Comm_CF_PIVA");
  if (g("Pagamento").toLowerCase() === "rate") obbl.push("Rate_numero", "Rate_intervallo_giorni", "SAL_giorni_pagamento");
  else obbl.push("SAL_importo", "SAL_giorni_pagamento");

  const pm = F.provaImporto(g("Penale_per_mille"));
  if (pm !== null && (pm < 0.5 || pm > 1.5))
    add("Avviso", "Scheda appalto", etichetta("Penale_per_mille"), g("Penale_per_mille"), "0,5–1,5", "Fuori dall'intervallo 0,5–1,5 per mille dell'art. 126 D.Lgs. 36/2023");
  for (const n of obbl) if (!g(n)) add("Avviso", "Scheda appalto", n === "DL_nome" ? "Direttore dei lavori (Professionisti e ruoli)" : etichetta(n), "(vuoto)", "", "Dato essenziale da compilare");
  for (const d of catalogo.campi) {
    const err = controllaCampo(d, g(d.Nome));
    if (err) add("Errore", "Scheda appalto", d.Etichetta, g(d.Nome), "", err);
  }
  const imp = F.provaImporto(g("Importo_lavori")), oneri = F.provaImporto(g("Oneri_sicurezza"));
  if (imp !== null && oneri !== null && oneri > imp)
    add("Errore", "Scheda appalto", "Oneri della sicurezza", g("Oneri_sicurezza"), g("Importo_lavori"), "Superiori all'importo dei lavori: gli oneri sono compresi nell'importo");

  for (const c of Allegati.controlla(a.Allegati, g)) add("Avviso", "Scheda appalto – Allegati", c.voce, "", "", c.nota);
  if (!a.Voci.length) add("Avviso", "Scheda appalto", "Capitolato: voci (Capo III)", "(nessuna)", "", "Nessuna voce: il Capo III del Capitolato resta quello del modello e l'importo è scritto a mano");
  a.Voci.forEach((v, i) => {
    const art = "Art. III." + (i + 1) + " " + (v.Titolo || "");
    if (importoVoce(v) <= 0) add("Errore", "Scheda appalto", art, "", "", "Voce senza importo: indicare quantità e prezzo unitario oppure il totale a corpo");
    if (!(v.Descrizione || "").trim()) add("Avviso", "Scheda appalto", art, "", "", "Voce senza descrizione delle lavorazioni");
  });

  // atti
  for (const x of a.Atti) if (!contrattuale(x) && !dataAtto(x)) add("Errore", x.File || x.Tipo, "Data", x.Data, "", "Data dell'atto non valida");
  for (const tipo of ["OdS", "VS", "SAL"]) {
    const num = a.Atti.filter(x => x.Tipo === tipo).map(x => x.Numero).sort((p, q) => p - q);
    if (num.some((n, i) => n !== i + 1)) add("Avviso", "Registro", tipo, num.join(", "), "", "Numerazione non progressiva");
  }
  const aperta = sospensioneAperta(a);
  if (aperta) add("Avviso", aperta.File || "Registro", "Sospensione n. " + aperta.Numero, aperta.Data, "", "Sospensione non ancora chiusa da un verbale di ripresa");
  const ultima = tipo => a.Atti.filter(x => x.Tipo === tipo).map(dataAtto).filter(Boolean).sort((p, q) => p - q).pop() || null;
  const consegna = F.provaData(g("Consegna_data"));
  if (consegna)
    for (const x of a.Atti.filter(x => !["VC", "OdS", "OSP"].includes(x.Tipo) && !contrattuale(x) && dataAtto(x) && dataAtto(x) < consegna))
      add("Errore", x.File || x.Tipo, "Data", x.Data, F.data(consegna), "Atto con data precedente alla consegna dei lavori");
  const cre = ultima("CRE"), vu = ultima("VU");
  if (cre && !vu) add("Avviso", "Registro", "Certificato di regolare esecuzione", "", "", "Manca il certificato di ultimazione");
  if (cre && vu && cre < vu) add("Errore", "Registro", "Certificato di regolare esecuzione", F.data(cre), F.data(vu), "Precede il certificato di ultimazione");
  for (const vr of a.Atti.filter(x => x.Tipo === "VR")) {
    const vs = a.Atti.find(x => x.Tipo === "VS" && x.Numero === vr.Numero);
    if (vs && dataAtto(vs) && dataAtto(vr) && dataAtto(vr) < dataAtto(vs))
      add("Errore", vr.File || "VR", "Ripresa n. " + vr.Numero, vr.Data, vs.Data, "Ripresa con data precedente alla sospensione");
  }
  const t = F.provaData(g("Termine_ultimazione")), u = F.provaData(g("Ultimazione_data"));
  if (t && u && u > t) add("Avviso", "Scheda appalto", "Ultimazione", F.data(u), F.data(t), "Lavori ultimati " + F.differenzaGiorni(u, t) + " giorni dopo il termine");
  const importo = F.importoDa(g("Importo_lavori"));
  for (const sal of a.Atti.filter(x => x.Tipo === "SAL")) {
    const prog = F.importoDa(attoGet(sal, "Atto_importo_progressivo"));
    if (importo > 0 && prog > importo) add("Avviso", sal.File || "SAL", "SAL n. " + sal.Numero, attoGet(sal, "Atto_importo_progressivo"), F.importo(importo), "Progressivo superiore all'importo del contratto");
  }
  return out;
}

export function controllaCampo(d, v) {
  if (!v || !String(v).trim()) return "";
  switch (d.Tipo) {
    case "importo": case "numero": case "percentuale":
      return F.provaImporto(v) !== null ? "" : "Scrivere un numero, es. 12.500,00";
    case "giorni":
      return F.provaIntero(v) !== null ? "" : "Scrivere un numero intero di giorni";
    case "data":
      return F.provaData(v) ? "" : "Scrivere la data come gg/mm/aaaa";
  }
  return "";
}
