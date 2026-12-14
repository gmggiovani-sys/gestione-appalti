// Allegati al contratto (art. 20 del Contratto, art. II.11 del Capitolato): come Model/Allegati.cs della versione Windows.
// Voci standard con codice e testo predefinito; voci libere con codice "L…" e testo scritto.
// File: copia archiviata nella cartella dell'appalto ("02 Allegati\…") dalla versione Windows; qui si mostra soltanto.

export const CARTELLA = "02 Allegati";

export const ELENCO = [
  { Codice: "DEL", Nome: "Delibera assembleare / documento d'identità del Committente", Predefinito: true },
  { Codice: "TIT", Nome: "Titolo abilitativo edilizio e autorizzazioni", Predefinito: true },
  { Codice: "OFF", Nome: "Offerta dell'Appaltatore", Predefinito: true },
  { Codice: "PRG", Nome: "Programma di esecuzione dei lavori", Predefinito: true },
  { Codice: "CAP", Nome: "Capitolato ed elaborati grafici", Predefinito: true },
  { Codice: "CME", Nome: "Computo metrico estimativo ed elenco prezzi", Predefinito: false },
  { Codice: "SIC", Nome: "Piani di sicurezza (PSC e POS)", Predefinito: true },
  { Codice: "IDO", Nome: "Idoneità tecnico-professionale (visura, DURC, patente)", Predefinito: true },
  { Codice: "RCT", Nome: "Polizza R.C.T./R.C.O.", Predefinito: false },
  { Codice: "NOT", Nome: "Notifica preliminare", Predefinito: false },
];

export const standard = codice => ELENCO.find(v => v.Codice === codice) || null;
export const libero = x => !standard(x.Codice);

export function testoStandard(codice, g) {
  const cond = (g("Condominio") || "").trim().toUpperCase() === "SI";
  const cse = !!(g("CSE_nome") || "").trim();
  switch (codice) {
    case "DEL": return cond ? "copia della delibera assembleare di approvazione dei lavori e di affidamento dell'appalto"
                            : "documento di identità del Committente o, per le società, visura camerale con indicazione dei poteri di firma";
    case "TIT": return "copia del titolo abilitativo edilizio (CILA, SCIA o permesso di costruire), ove necessario, e delle eventuali autorizzazioni di altri Enti";
    case "OFF": return "l'offerta dell'Appaltatore";
    case "PRG": return "il programma di esecuzione dei lavori concordato tra il Committente e l'Appaltatore";
    case "CAP": return "il Capitolato speciale d'appalto e tutti gli eventuali elaborati grafici previsti e/o necessari";
    case "CME": return g("Corrispettivo_modo") === "a corpo"
      ? "il computo metrico estimativo, con valore indicativo ai soli fini della descrizione delle opere, e l'elenco dei prezzi unitari"
      : "il computo metrico estimativo e l'elenco dei prezzi unitari";
    case "SIC": return cse ? "il Piano di Sicurezza e Coordinamento e il Piano Operativo di Sicurezza dell'Appaltatore, controfirmati dalle Parti"
                           : "il Piano Operativo di Sicurezza dell'Appaltatore, controfirmato dalle Parti";
    case "IDO": return "la documentazione di idoneità tecnico-professionale dell'Appaltatore di cui all'art. I.4, punto 5), del Capitolato " +
                       "(visura camerale, DURC, patente a crediti o attestazione SOA, dichiarazione dell'organico medio annuo e del contratto collettivo applicato)";
    case "RCT": return "copia della polizza di responsabilità civile verso terzi e verso prestatori d'opera (R.C.T./R.C.O.) dell'Appaltatore";
    case "NOT": return "copia della notifica preliminare di cui all'art. 99 del D.Lgs. 81/2008" +
      (g("Notifica_data") ? ", trasmessa il " + g("Notifica_data") + (g("Notifica_protocollo") ? " (" + g("Notifica_protocollo") + ")" : "") : "");
  }
  return "";
}

const copia = x => ({ Codice: x.Codice || "", Testo: x.Testo || "", Incluso: !!x.Incluso, File: x.File || "" });

// elenco completo: quelli salvati e, se non ce ne sono, i predefiniti; le voci standard mancanti si aggiungono non incluse
export function completa(salvati) {
  const l = (salvati || []).filter(Boolean).map(copia);
  if (!l.length) return ELENCO.map(v => ({ Codice: v.Codice, Testo: "", Incluso: v.Predefinito, File: "" }));
  ELENCO.forEach((v, i) => {
    if (l.some(x => x.Codice === v.Codice)) return;
    let dopo = -1;
    for (let j = i - 1; j >= 0 && dopo < 0; j--) dopo = l.findIndex(x => x.Codice === ELENCO[j].Codice);
    l.splice(dopo + 1, 0, { Codice: v.Codice, Testo: "", Incluso: false, File: "" });
  });
  return l;
}

export const testo = (x, g) => (x.Testo || "").trim() || testoStandard(x.Codice, g);

export function elencoDocumento(salvati, g) {
  const t = completa(salvati).filter(x => x.Incluso).map(x => testo(x, g).replace(/[ ;.]+$/, "") || "___");
  if (!t.length) return "nessun allegato.";
  return t.map((s, i) => "allegato n. " + (i + 1) + " – " + s + (i === t.length - 1 ? "." : ";")).join("\n");
}

export function numero(elenco, x) {
  let n = 0;
  for (const y of elenco) { if (!y.Incluso) continue; n++; if (y === x) return n; }
  return 0;
}

// coerenza degli allegati con il Contratto e il Capitolato: [{ voce, nota }] da segnalare come avviso
export function controlla(salvati, g) {
  const l = completa(salvati), r = [];
  const incluso = c => l.some(x => x.Codice === c && x.Incluso);
  const segnala = (c, nota) => r.push({ voce: standard(c).Nome, nota });
  const cond = (g("Condominio") || "").trim().toUpperCase() === "SI";
  const tit = (g("Titolo_tipo") || "").trim(), libera = tit.toLowerCase() === "attività edilizia libera";
  if (cond && !incluso("DEL")) segnala("DEL", "Non allegata: il contratto richiama la delibera assembleare (epigrafe e premessa b)");
  if (libera && incluso("TIT")) segnala("TIT", "Allegato, ma nella scheda i lavori sono in attività edilizia libera (premessa c): nessun titolo da allegare");
  if (!libera && tit && !incluso("TIT")) segnala("TIT", "Non allegato: la premessa c) del contratto richiama il titolo " + tit);
  if (!incluso("OFF")) segnala("OFF", "Non allegata: il contratto vi rinvia (premessa d, artt. 1 e 4)");
  if (!incluso("CAP")) segnala("CAP", "Non allegato: il Capitolato è parte del contratto (artt. 1 e 2) e ne disciplina l'esecuzione");
  if (!incluso("PRG")) segnala("PRG", "Non allegato: il Capitolato (art. I.3) chiede il programma prima dell'inizio dei lavori");
  if (!incluso("SIC")) segnala("SIC", "Non allegati: il contratto (art. 8) richiede il POS" + ((g("CSE_nome") || "").trim() ? " e il PSC" : ""));
  if (!incluso("IDO")) segnala("IDO", "Non allegata: la consegna dei lavori (art. 5) è subordinata a questi documenti (art. I.4, punto 5, del Capitolato)");
  if ((g("Notifica_data") || "").trim() && !incluso("NOT")) segnala("NOT", "Non allegata, ma nella scheda (Enti e amministrazioni) è indicata la data di trasmissione");
  for (const x of l) if (x.Incluso && libero(x) && !(x.Testo || "").trim()) r.push({ voce: "Allegato libero", nota: "Voce senza testo: scriverlo o toglierla" });
  return r;
}
