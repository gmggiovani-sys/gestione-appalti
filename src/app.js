/* global Office */
// Pannello di Gestione Appalti: sceglie lo strumento e carica i dati dell'appalto dal documento aperto.
import { $, h, svuota, messaggio } from "./ui/dom.js";
import { stato, caricaCatalogo, carica, alCambio, quando } from "./ui/stato.js";
import * as A from "./core/appalto.js";
import * as R from "./core/registro.js";
import * as Scheda from "./ui/scheda.js";
import * as Documenti from "./ui/documenti.js";
import * as Atti from "./ui/atti.js";
import * as Registro from "./ui/registro.js";
import * as Controlli from "./ui/controlli.js";
import * as RubricaUI from "./ui/rubrica.js";

const PANNELLI = [
  ["scheda", "Scheda appalto"],
  ["documenti", "Contratto, Capitolato e dati"],
  ["atti", "Nuovo atto"],
  ["registro", "Registro degli atti"],
  ["controlli", "Controlla coerenza"],
  ["rubrica", "Rubrica"],
];
let corrente = new URLSearchParams(location.search).get("pannello") || "scheda";
if (!PANNELLI.some(([k]) => k === corrente)) corrente = "scheda";

function intestazione() {
  const t = $("appalto");
  svuota(t);
  const a = stato.appalto;
  if (!a) { t.appendChild(h("span", { class: "tenue" }, "Nessun appalto in questo documento")); return; }
  const ruolo = stato.documento ? (R.nomeContrattuale(stato.documento) || ((stato.catalogo.atti.find(x => x.Codice === stato.documento) || {}).Nome) || "") : "";
  t.appendChild(h("strong", {}, A.titolo(a) || "(appalto senza nome)"));
  t.appendChild(h("span", { class: "tenue" }, (ruolo ? " · " + ruolo + (stato.atto && stato.atto.Numero ? " n. " + stato.atto.Numero : "") : "") +
    (a.Salvato ? " · salvato " + quando(a.Salvato) : "")));
}

function disegna(opz = {}) {
  const main = $("contenuto");
  messaggio(opz.messaggio || "", opz.tipo || "");
  if (!stato.appalto && corrente !== "rubrica") { Documenti.senzaAppalto(main); return; }
  switch (corrente) {
    case "scheda": Scheda.mostra(main); break;
    case "documenti": Documenti.mostra(main); break;
    case "atti": Atti.mostra(main, opz); break;
    case "registro": Registro.mostra(main, file => { vai("atti", { modifica: file }); }); break;
    case "controlli": Controlli.mostra(main); break;
    case "rubrica": RubricaUI.mostra(main); break;
  }
}

function vai(pannello, opz) {
  corrente = pannello;
  $("pannello").value = pannello;
  disegna(opz);
  window.scrollTo(0, 0);
}

async function avvio(inWord) {
  stato.inWord = inWord;
  const sel = $("pannello");
  for (const [k, n] of PANNELLI) sel.appendChild(h("option", { value: k, selected: k === corrente }, n));
  sel.addEventListener("change", () => vai(sel.value));
  try {
    await caricaCatalogo();
    await carica();
  } catch (e) {
    console.error(e);
    messaggio("Impossibile leggere i dati: " + (e && e.message ? e.message : e), "errore");
  }
  let ultimoId = stato.appalto ? stato.appalto.Id : null;
  alCambio(() => {
    intestazione();
    // appalto creato, importato o sostituito: si ridisegna il pannello
    const id = stato.appalto ? stato.appalto.Id : null;
    if (id !== ultimoId) { ultimoId = id; disegna({ messaggio: $("messaggio").textContent, tipo: $("messaggio").className.replace("messaggio", "").trim() }); }
  });
  intestazione();
  disegna(stato.nota ? { messaggio: stato.nota, tipo: "ok" } : {});
  if (!inWord) messaggio("Il pannello funziona dentro Word: qui si vede solo l'aspetto.", "avviso");
}

if (typeof Office !== "undefined" && Office.onReady) {
  Office.onReady(info => avvio(info.host === Office.HostType.Word));
} else {
  avvio(false);
}
