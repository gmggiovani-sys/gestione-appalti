// Campi calcolati della scheda e degli atti (come Services/Calcoli.cs della versione Windows):
// importi in lettere, clausole, carta intestata, termine di ultimazione, sospensioni, SAL, penali, conto finale.
import * as F from "./formati.js";
import * as L from "./lettere.js";
import * as Genere from "./genere.js";
import * as Osp from "./osp.js";
import { importoVoce, attoGet, dataAtto } from "./appalto.js";
import * as Allegati from "./allegati.js";

const imp = F.importo;

// valori della scheda (oggetto nome -> testo) con i campi calcolati
export function scheda(campi, atti = [], voci = [], allegati = null) {
  const v = { ...campi };
  const g = n => (v[n] ?? "").toString().trim();

  const sicurezza = F.importoDa(g("Oneri_sicurezza"));
  let corpo, misura;
  if (voci && voci.length) {
    corpo = voci.filter(x => !x.AMisura).reduce((s, x) => s + importoVoce(x), 0);
    misura = voci.filter(x => x.AMisura).reduce((s, x) => s + importoVoce(x), 0);
    v.Importo_lavori = imp(corpo + misura + sicurezza);
  } else {
    corpo = Math.max(0, F.importoDa(g("Importo_lavori")) - sicurezza);
    misura = 0;
  }
  v.Importo_corpo = imp(corpo);
  v.Importo_misura = imp(misura);

  const condominio = g("Condominio").toUpperCase() === "SI";
  v.Committente_denominazione = condominio ? (g("Cond_indirizzo") ? "Condominio di " + g("Cond_indirizzo") : "") : g("Comm_nome");

  const il = F.provaImporto(g("Importo_lavori"));
  v.Importo_lavori_lettere = il !== null ? L.euro(il) : "";
  const dg = F.provaIntero(g("Durata_giorni"));
  v.Durata_giorni_lettere = dg !== null ? L.intero(dg) : "";

  const importo = F.importoDa(g("Importo_lavori"));

  // Penali (art. 126 D.Lgs. 36/2023): da 0,5 a 1,5 per mille al giorno, massimo 10%
  const pm = F.provaImporto(g("Penale_per_mille"));
  if (pm !== null && pm > 0 && importo > 0) v.Penale_giornaliera = imp(F.r2(importo * pm / 1000));
  v.Penale_max_perc = "10";
  const pg = F.provaImporto(g("Penale_giornaliera"));
  v.Penale_giornaliera_lettere = pg !== null ? L.euro(pg) : "";

  // Rate di pari importo
  const rate = g("Pagamento").toLowerCase() === "rate";
  const anticipo = F.provaImporto(g("Anticipo_perc")) || 0;
  const nRate = F.provaIntero(g("Rate_numero"));
  v.Rata_importo = rate && nRate && nRate > 0 && importo > 0 ? imp(F.r2(importo * (1 - anticipo / 100) / nRate)) : "";

  clausole(v, g, corpo, misura, rate);

  if (anticipo > 0) {
    const pari = importo > 0 ? ", pari a euro " + imp(F.r2(importo * anticipo / 100)) : "";
    v.Clausola_anticipo = "Anticipo alla firma del contratto del " + imp(anticipo).replace(",00", "") + "% dell'importo contrattuale" + pari +
      (rate ? ", già dedotto dall'importo delle rate;" : ", recuperato in proporzione sull'importo di ciascun S.A.L.;");
  } else v.Clausola_anticipo = "Nessun anticipo alla firma del contratto;";
  v.Acconto_ritardo = rate ? "di una rata" : "di un S.A.L.";

  // Coordinatore per la sicurezza: può non esserci (un'unica impresa esecutrice, art. 90 commi 3-5 D.Lgs. 81/2008)
  const dl = g("DL_nome"), cse = g("CSE_nome");
  const conCse = cse.length > 0;
  v.Intestazione_tecnici = "Direttore dei lavori: " + (dl || "___") + (conCse ? " – Coordinatore per la sicurezza in fase di esecuzione: " + cse : "");
  v.Corrispettivo_modo = misura > 0 && corpo > 0 ? "a corpo e a misura" : misura > 0 ? "a misura" : "a corpo";
  v.Sicurezza_POS = conCse
    ? "l'Appaltatore ha trasmesso al Coordinatore per la sicurezza in fase di esecuzione " + cse + " il proprio Piano operativo di " +
      "sicurezza (art. 101, comma 3, D.Lgs. 81/2008) e si impegna a rispettare il Piano di sicurezza e coordinamento;"
    : "non essendo prevista la presenza di più imprese esecutrici, non è stato designato il Coordinatore per la sicurezza " +
      "(art. 90, commi 3 e 4, D.Lgs. 81/2008); l'Appaltatore ha consegnato al Committente il proprio Piano operativo di sicurezza " +
      "(art. 96, comma 1, lett. g, D.Lgs. 81/2008) e si impegna a comunicare preventivamente l'eventuale intervento di altre imprese, " +
      "anche in subappalto, che comporta la designazione dei coordinatori (art. 90, comma 5, D.Lgs. 81/2008);";

  // Carta intestata del Direttore dei lavori
  const rec = [];
  if (g("DL_studio")) rec.push(g("DL_studio"));
  if (g("DL_tel")) rec.push("tel. " + g("DL_tel"));
  if (g("DL_email")) rec.push("e-mail " + g("DL_email"));
  if (g("DL_PEC")) rec.push("PEC " + g("DL_PEC"));
  v.Intestazione_DL_nome = dl || "Direzione dei lavori";
  v.Intestazione_DL_recapiti = rec.length ? rec.join(" – ") : "Direzione dei lavori";
  let albo = g("DL_albo");
  const isc = g("DL_iscritto") || "iscritto";
  if (/^(ordine|collegio)/i.test(albo)) albo = (/^ordine/i.test(albo) ? "all'" : "al ") + albo;
  else if (albo) albo = (/geometr|periti/i.test(albo) ? "al Collegio " : "all'Ordine ") + albo;
  v.Intestazione_DL_albo = albo
    ? isc[0].toUpperCase() + isc.slice(1) + " " + albo + (g("DL_albo_sede") ? " di " + g("DL_albo_sede") : "") + (g("DL_albo_numero") ? " n. " + g("DL_albo_numero") : "")
    : "Direttore dei lavori";
  const proprio = g("DL_nome_proprio") || dl;
  const prof = professione(g("DL_titolo"), g("DL_genere") === "F");
  v.Intestazione_DL_firma = proprio ? proprio + (prof ? " " + prof : "") : "Direzione dei lavori";
  const righe = g("DL_studio").split(", ").map(x => x.trim()).filter(Boolean);
  if (g("DL_tel")) righe.push("tel. " + g("DL_tel"));
  if (g("DL_email")) righe.push(g("DL_email"));
  if (g("DL_PEC")) righe.push("PEC " + g("DL_PEC"));
  if (g("DL_albo")) {
    const a2 = v.Intestazione_DL_albo.replace(/^Iscritt[oa] (all'|al )/, "");
    righe.push(a2 ? a2[0].toUpperCase() + a2.slice(1) : a2);
  }
  v.Intestazione_DL_righe = righe.length ? righe.join("\n") : "Direttore dei lavori";
  v.OdS_copia = "Il presente ordine è trasmesso in copia al Committente" + (conCse ? " e al Coordinatore per la sicurezza in fase di esecuzione." : ".");
  v.Amm_nato = Genere.femminile(g("Amm_genere"), "", g("Amm_nome")) ? "nata" : "nato";
  v.App_LR_nato = Genere.femminile(g("App_LR_genere"), "", g("App_LR_nome")) ? "nata" : "nato";
  v.Committente_estesa = committenteEsteso(g, condominio);
  clausoleContratto(v, g, conCse);
  enti(v, g);
  v.Allegati_elenco = Allegati.elencoDocumento(allegati, g);

  // Dagli atti: consegna, sospensioni, ultimazione
  atti = atti || [];
  const vc = [...atti].reverse().find(a => a.Tipo === "VC");
  if (vc && attoGet(vc, "Atto_data")) v.Consegna_data = attoGet(vc, "Atto_data");
  const vu = [...atti].reverse().find(a => a.Tipo === "VU");
  if (vu && attoGet(vu, "Atto_data_ultimazione")) v.Ultimazione_data = attoGet(vu, "Atto_data_ultimazione");
  const sosp = giorniSospensione(atti);
  v.Sospensioni_giorni = String(sosp);
  const t = termine(v, sosp);
  v.Termine_ultimazione = t ? F.data(t) : "";
  return v;
}

// Enti e amministrazioni: intestazione della relazione OSP, notifica preliminare nel verbale di consegna
function enti(v, g) {
  // intestazione in due blocchi: ente e amministrazione (in grassetto), poi ufficio e recapiti
  const capo = [];
  if (g("Ente_OSP_nome")) capo.push(g("Ente_OSP_nome").toLocaleUpperCase("it-IT"));
  if (g("Ente_OSP_comune")) capo.push(g("Ente_OSP_comune"));
  v.Ente_OSP_capo = capo.join("\n");
  const righe = [];
  righe.push(...g("Ente_OSP_ufficio").replace(/\r/g, "").split("\n").map(x => x.trim()).filter(Boolean));
  if (g("Ente_OSP_indirizzo")) righe.push(g("Ente_OSP_indirizzo"));
  if (g("Ente_OSP_PEC")) righe.push("PEC " + g("Ente_OSP_PEC"));
  if (g("Ente_OSP_tel")) righe.push("Telefono " + g("Ente_OSP_tel"));
  v.Ente_OSP_recapiti = righe.join("\n");
  if (g("Notifica_data") && v.Sicurezza_POS != null) {
    const d = [g("Ente_ASL_nome"), g("Ente_ITL_nome")].filter(Boolean);
    v.Sicurezza_POS = v.Sicurezza_POS.replace(/;+$/, "") + "; la notifica preliminare (art. 99 D.Lgs. 81/2008) è stata trasmessa il " + g("Notifica_data") +
      (g("Notifica_protocollo") ? " (" + g("Notifica_protocollo") + ")" : "") + (d.length ? " (destinatari: " + d.join(" e ") + ")" : "") +
      " e copia ne è affissa in cantiere;";
  }
}

// Testi del contratto che dipendono dalle scelte della scheda (allineamento al contratto tipo della Camera di Commercio)
function clausoleContratto(v, g, conCse) {
  const o = x => x || "___";
  let nasc = "";
  if (g("Amm_luogo_nascita")) nasc += " a " + g("Amm_luogo_nascita");
  if (g("Amm_data_nascita")) nasc += " il " + g("Amm_data_nascita");
  v.Amm_nome_nascita = g("Amm_nome") ? g("Amm_nome") + (nasc ? ", " + g("Amm_nato") + nasc : "") : "";
  v.Clausola_immobile = o(g("Immobile_comune")) + ", " + o(g("Immobile_indirizzo")) + (g("Immobile_catasto") ? ", identificato al Catasto " + g("Immobile_catasto") : "");
  v.Clausola_titolo = g("Titolo_tipo").toLowerCase() === "attività edilizia libera"
    ? "i lavori rientrano nell'attività edilizia libera (art. 6 del D.P.R. 380/2001) e non richiedono un titolo abilitativo edilizio"
    : "per i lavori è stato presentato il titolo abilitativo edilizio " + o(g("Titolo_tipo")) + " n. " + o(g("Titolo_numero")) +
      " del " + o(g("Titolo_data")) + " presso il Comune di " + o(g("Titolo_comune"));
  const pat = g("App_patente_numero");
  v.Clausola_patente = /soa/i.test(pat)
    ? "di essere in possesso dell'attestazione " + pat + ", in luogo della patente a crediti (art. 27, comma 15, D.Lgs. 81/2008)"
    : "di essere titolare della patente a crediti n. " + o(pat) + " con punteggio non inferiore a 15 crediti (art. 27 D.Lgs. 81/2008)";
  let coord = conCse
    ? "Ricorrendo i presupposti dell'art. 90, commi 3 e 4, del D.Lgs. 81/2008, il Coordinatore per la progettazione e per l'esecuzione dei lavori è " +
      g("CSE_nome") + "; le variazioni e i subappalti sono comunicati anche al Coordinatore, per quanto di sua competenza."
    : "Non essendo prevista la presenza di più imprese esecutrici, non è designato il Coordinatore per la sicurezza (art. 90, commi 3 e 4, " +
      "del D.Lgs. 81/2008); l'Appaltatore comunica preventivamente per iscritto l'eventuale intervento di altre imprese, anche in subappalto, " +
      "che comporta la designazione dei coordinatori (art. 90, comma 5).";
  if (g("RL_nome"))
    coord += " Il Responsabile dei lavori (art. 89, comma 1, lett. c, D.Lgs. 81/2008) è " + g("RL_nome") + (g("RL_qualita") ? ", " + g("RL_qualita") : "") + ".";
  v.Clausola_coordinamento = coord;
  v.Clausola_beni = g("Beni_committente")
    ? "L'Appaltatore può inoltre utilizzare i seguenti beni e servizi del Committente, con le modalità indicate: " + g("Beni_committente").replace(/[.; ]+$/, "") +
      ". Tali beni sono utilizzati nella misura strettamente necessaria all'esecuzione dei lavori e nel rispetto della normativa vigente."
    : "L'Appaltatore utilizza i beni del Committente solo nella misura strettamente necessaria all'esecuzione dei lavori e nel rispetto della normativa vigente.";
  const fid = F.provaImporto(g("Fideiussione_perc"));
  v.Clausola_fideiussione = fid != null && fid > 0
    ? "A garanzia dell'esatto adempimento l'Appaltatore costituisce, alla firma del contratto, una fideiussione bancaria o assicurativa pari al " +
      imp(fid).replace(",00", "") + "% del corrispettivo, svincolata all'approvazione del certificato di regolare esecuzione."
    : "Non è richiesta la costituzione di una garanzia fideiussoria.";
}

function clausole(v, g, corpo, misura, rate) {
  const soloMisura = misura > 0 && corpo === 0, misto = misura > 0 && corpo > 0;
  const o = n => g(n) || "___";
  v.Corrispettivo_dettaglio = misto
    ? "di cui euro " + imp(corpo) + " per lavori a corpo ed euro " + imp(misura) + " per lavori a misura, quest'ultimo stimato sulla base delle quantità presunte"
    : soloMisura ? "a misura, stimato sulla base delle quantità presunte" : "a corpo";
  const oneri = "I prezzi comprendono ogni onere previsto dal Capitolato (art. I.6) e non sono soggetti a revisione, anche in deroga all'art. 1664 c.c.";
  v.Clausola_corrispettivo = misto
    ? "Il corrispettivo dei lavori a corpo è fisso e invariabile; quello dei lavori a misura è determinato applicando i prezzi unitari dell'offerta " +
      "alle quantità effettivamente eseguite, accertate in contraddittorio dal Direttore dei lavori. " + oneri
    : soloMisura
      ? "Il corrispettivo è determinato applicando i prezzi unitari dell'offerta alle quantità effettivamente eseguite, accertate in contraddittorio " +
        "dal Direttore dei lavori. " + oneri
      : "Il corrispettivo è fisso e invariabile, comprende ogni onere previsto dal Capitolato (art. I.6) e non è soggetto a revisione, anche in deroga all'art. 1664 c.c.";
  const verifica = "ciascun operatore economico, prima di presentare l'offerta, è tenuto a verificarle con i sopralluoghi che ritiene necessari.";
  v.Clausola_quantita = misto
    ? "L'appalto è in parte a corpo e in parte a misura, come indicato per ciascuna lavorazione del Capo III. Per le lavorazioni a corpo le quantità " +
      "indicate sono indicative e servono solo a descrivere la natura e l'entità dei lavori; per quelle a misura le quantità sono presunte e il compenso " +
      "è determinato sulle quantità effettivamente eseguite. In entrambi i casi " + verifica
    : soloMisura
      ? "L'appalto è a misura. Le quantità indicate nel presente capitolato sono presunte e il compenso è determinato sulle quantità effettivamente " +
        "eseguite; " + verifica
      : "L'appalto è a corpo. Le quantità indicate nel presente capitolato sono indicative e servono solo a descrivere la natura e l'entità dei lavori: " + verifica;
  v.Clausola_prezzi = misto
    ? "Per le lavorazioni a corpo i prezzi sono forfettari, fissi e invariabili; per quelle a misura i prezzi unitari dell'offerta sono fissi e " +
      "invariabili e si applicano alle quantità effettivamente eseguite. In entrambi i casi i prezzi compensano tutte le opere, le prestazioni e gli " +
      "oneri necessari per dare i lavori completamente finiti."
    : soloMisura
      ? "L'appalto è a misura: i prezzi unitari dell'offerta sono fissi e invariabili, si applicano alle quantità effettivamente eseguite e compensano " +
        "tutte le opere, le prestazioni e gli oneri necessari per dare i lavori completamente finiti."
      : "L'appalto è a corpo: i prezzi sono forfettari, fissi e invariabili e compensano tutte le opere, le prestazioni e gli oneri necessari per " +
        "dare i lavori completamente finiti.";
  let pag = rate
    ? "Pagamenti in acconto in n. " + o("Rate_numero") + " rate di pari importo, di euro " + o("Rata_importo") + " ciascuna, con cadenza di " +
      o("Rate_intervallo_giorni") + " giorni a decorrere dalla data del verbale di consegna, da corrispondersi entro " + o("SAL_giorni_pagamento") +
      " giorni dall'emissione del relativo certificato di pagamento da parte della Direzione dei lavori, che ne verifica la coerenza con " +
      "l'avanzamento dei lavori"
    : "Pagamenti in acconto per stati di avanzamento lavori (S.A.L.) al raggiungimento di ogni importo netto di euro " + o("SAL_importo") +
      ", da corrispondersi entro " + o("SAL_giorni_pagamento") + " giorni dall'emissione del relativo certificato da parte della Direzione dei lavori";
  if (misura > 0) pag += "; le lavorazioni a misura sono conguagliate in sede di saldo sulla base delle quantità effettivamente eseguite";
  v.Clausola_pagamenti = pag + ";";
}

export function professione(titolo, femminile) {
  const t = String(titolo || "").trim().toLowerCase().replace(/ /g, "");
  if (!t) return "";
  if (t.startsWith("arch")) return "Architetto";
  if (t.startsWith("ing")) return "Ingegnere";
  if (t.startsWith("geom")) return "Geometra";
  if (t.startsWith("p.i") || t.startsWith("per.ind") || t.startsWith("perito")) return "Perito industriale";
  if (t.startsWith("p.a") || t.startsWith("agr")) return "Perito agrario";
  if (t.startsWith("dott")) return femminile || t.includes("ssa") ? "Dottoressa" : "Dottore";
  return String(titolo).trim();
}

function committenteEsteso(g, condominio) {
  const p = [];
  const add = (pre, c) => { if (g(c)) p.push(pre + g(c)); };
  if (condominio) {
    if (!g("Cond_indirizzo")) return "";
    p.push("dal Condominio di " + g("Cond_indirizzo"));
    add("C.F. ", "Cond_CF");
    if (g("Amm_nome")) {
      let amm = "nella persona dell'amministratore pro tempore " + g("Amm_nome");
      if (g("Amm_CF")) amm += ", C.F. " + g("Amm_CF");
      if (g("Amm_luogo_nascita")) amm += ", " + g("Amm_nato") + " a " + g("Amm_luogo_nascita");
      if (g("Amm_data_nascita")) amm += " il " + g("Amm_data_nascita");
      if (g("Amm_studio")) amm += ", con studio in " + g("Amm_studio");
      if (g("Amm_tel")) amm += ", tel. " + g("Amm_tel");
      p.push(amm);
    }
  } else {
    if (!g("Comm_nome")) return "";
    p.push("da " + g("Comm_nome"));
    add("C.F./P. IVA ", "Comm_CF_PIVA");
    add("", "Comm_residenza_sede");
  }
  return p.join(", ");
}

export const totaleVoci = voci => (voci || []).reduce((s, x) => s + importoVoce(x), 0);

export function termine(v, giorniSospensione) {
  const consegna = F.provaData(v.Consegna_data), durata = F.provaIntero(v.Durata_giorni);
  if (!consegna || durata === null) return null;
  const lavorativi = /lavorativ/i.test(v.Durata_tipo || "");
  return F.aggiungiGiorni(F.termine(consegna, durata, lavorativi), giorniSospensione);
}

// sospensioni chiuse da un verbale di ripresa (stesso numero)
export function giorniSospensione(atti) {
  let tot = 0;
  for (const vr of atti.filter(a => a.Tipo === "VR")) {
    const vs = atti.find(a => a.Tipo === "VS" && a.Numero === vr.Numero);
    if (!vs || !dataAtto(vs) || !dataAtto(vr)) continue;
    tot += Math.max(0, F.differenzaGiorni(dataAtto(vr), dataAtto(vs)));
  }
  return tot;
}

// Campi calcolati di un atto (oggetto modificato sul posto). "precedenti" = atti registrati, escluso questo.
export function atto(tipo, numero, a, s, precedenti) {
  const g = n => (a[n] ?? "").toString().trim();
  const sg = n => (s[n] ?? "").toString().trim();
  if ("Atto_numero" in a) a.Atto_numero = String(numero);
  switch (tipo) {
    case "VR": {
      const vs = [...precedenti].reverse().find(x => x.Tipo === "VS" && x.Numero === numero);
      a.Atto_data_sospensione = vs ? vs.Data : "";
      const dr = F.provaData(g("Atto_data"));
      a.Atto_giorni_sospensione = vs && dataAtto(vs) && dr ? String(Math.max(0, F.differenzaGiorni(dr, dataAtto(vs)))) : "";
      break;
    }
    case "SAL": {
      const prec = precedenti.filter(x => x.Tipo === "SAL" && x.Numero < numero).reduce((t, x) => t + F.importoDa(attoGet(x, "Atto_importo_sal")), 0);
      const prog = F.importoDa(g("Atto_importo_progressivo")), det = F.importoDa(g("Atto_detrazioni"));
      const sal = prog - prec, pagare = sal - det, c = g("Atto_importo_progressivo") !== "";
      a.Atto_importo_precedenti = imp(prec);
      a.Atto_importo_sal = c ? imp(sal) : "";
      a.Atto_importo_pagare = c ? imp(pagare) : "";
      a.Atto_importo_pagare_lettere = c ? L.euro(pagare) : "";
      if (!g("Atto_detrazioni")) a.Atto_detrazioni = imp(0);
      break;
    }
    case "VU": {
      const ult = F.provaData(g("Atto_data_ultimazione")), t = F.provaData(sg("Termine_ultimazione"));
      if (ult && t) {
        const ritardo = F.differenzaGiorni(ult, t);
        let penale = 0;
        if (ritardo > 0) {
          penale = ritardo * F.importoDa(sg("Penale_giornaliera"));
          const perc = F.provaImporto(sg("Penale_max_perc"));
          if (perc && perc > 0) penale = Math.min(penale, F.importoDa(sg("Importo_lavori")) * perc / 100);
        }
        a.Atto_esito_tempi = ritardo > 0
          ? "lavori ultimati con " + ritardo + (ritardo === 1 ? " giorno" : " giorni") + " di ritardo rispetto al termine"
          : "lavori ultimati entro il termine";
        a.Atto_penale = imp(penale);
      } else { a.Atto_esito_tempi = ""; a.Atto_penale = ""; }
      break;
    }
    case "OSP":
      Osp.calcola(a);
      break;
    case "CRE": {
      const sal = precedenti.filter(x => x.Tipo === "SAL").sort((x, y) => x.Numero - y.Numero);
      a.Atto_sal_emessi = sal.length === 0 ? "nessuno"
        : sal.map(x => "n. " + x.Numero + " del " + x.Data + " (euro " + attoGet(x, "Atto_importo_sal") + ")").join("; ");
      if (!g("Atto_acconti")) a.Atto_acconti = imp(sal.reduce((t, x) => t + F.importoDa(attoGet(x, "Atto_importo_pagare")), 0));
      const acconti = F.importoDa(a.Atto_acconti);
      if (!g("Atto_importo_finale")) a.Atto_importo_finale = sg("Importo_lavori");
      if (!g("Atto_penali")) {
        const vu = [...precedenti].reverse().find(x => x.Tipo === "VU");
        a.Atto_penali = vu && attoGet(vu, "Atto_penale") ? attoGet(vu, "Atto_penale") : imp(0);
      }
      const credito = F.importoDa(a.Atto_importo_finale) - acconti - F.importoDa(a.Atto_penali);
      a.Atto_credito = imp(credito);
      a.Atto_credito_lettere = L.euro(credito);
      break;
    }
  }
}
