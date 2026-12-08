// Contratto e Capitolato dalla scheda; aggiornamento del documento aperto; dati dell'appalto (nuovo, importa, esporta).
import { h, svuota, messaggio, conferma, prova, scarica, leggiFile, chiedi } from "./dom.js";
import { stato, salva, usa, appaltiRecenti, appaltoLocale, dimenticaLocale, quando, avvisa, defAtto } from "./stato.js";
import * as A from "../core/appalto.js";
import * as R from "../core/registro.js";
import * as F from "../core/formati.js";
import * as Doc from "../office/documento.js";
import { creaDocumento, valoriPer } from "./genera.js";
import { leggiParteDati } from "../docx/dati.js";
import { descriviEsito } from "../docx/compila.js";

const CONTRATTUALI = [
  { tipo: "CON", nome: "Contratto", modello: "MOD_ contratto.docx" },
  { tipo: "CAP", nome: "Capitolato", modello: "MOD_ capitolato.docx", voci: true },
];

export function mostra(box) {
  svuota(box);
  const a = stato.appalto;
  box.appendChild(h("h3", {}, "Contratto e Capitolato"));
  box.appendChild(h("p", { class: "spiega" }, "Si compilano con i dati della scheda; il Capitolato riceve anche le voci del Capo III. Il documento si apre in Word: salvalo nella cartella dell'appalto con il nome indicato."));
  for (const c of CONTRATTUALI) {
    const b = h("button", { class: "primario largo", onclick: () => prova(() => creaContrattuale(c), b) }, "Crea il " + c.nome);
    box.appendChild(b);
  }

  box.appendChild(h("h3", {}, "Questo documento"));
  const tipo = stato.documento ? (R.nomeContrattuale(stato.documento) || (defAtto(stato.documento) || {}).Nome || stato.documento) : "";
  box.appendChild(h("p", { class: "spiega" }, tipo ? "È: " + tipo + (stato.atto && stato.atto.Numero ? " n. " + stato.atto.Numero : "") + "." : "Documento con i dati dell'appalto (scheda)."));
  const agg = h("button", { class: "largo", onclick: () => prova(aggiornaQuesto, agg) }, "Aggiorna con i dati della scheda");
  box.appendChild(agg);
  box.appendChild(h("p", { class: "nota" }, "Riscrive le caselle del documento (anche l'intestazione). Il testo fisso del modello e il Capo III non cambiano: se sono cambiate le voci o il modello, ricrea il documento."));

  box.appendChild(h("h3", {}, "Dati dell'appalto"));
  box.appendChild(h("div", { class: "barra" },
    h("button", { onclick: esporta }, "Esporta appalto.json"),
    h("button", { onclick: () => prova(importa) }, "Importa…")));
  box.appendChild(h("p", { class: "nota" }, "appalto.json è compatibile con la versione Windows. \"Importa\" accetta un appalto.json oppure un documento .docx creato da questo add-in."));
  recenti(box, () => mostra(box));
}

async function creaContrattuale(c) {
  const a = stato.appalto;
  const esistente = a.Atti.find(x => x.Tipo === c.tipo);
  if (esistente && esistente.Definitivo && !await conferma(c.nome + " è segnato come definitivo nel registro. Crearne comunque uno nuovo?", "Crea", "Annulla")) return;
  const file = R.CARTELLA_CONTRATTO + "/" + R.pulisciNome(c.nome + " " + (a.Codice || "")) + ".docx";
  if (!esistente) {
    a.Atti.push({ Tipo: c.tipo, Numero: 0, Data: A.get(a, "Data_stipula") || F.data(F.oggi()), Oggetto: "", File: file, Dati: [], Definitivo: false });
    await salva();
  }
  const esito = await creaDocumento({ modello: c.modello, valori: valoriPer(a, null), voci: c.voci ? a.Voci : null, aggiornaCampi: !!c.voci, documento: c.tipo });
  messaggio(c.nome + " creato e aperto in Word.\nSalvalo nella cartella dell'appalto come:\n" + file + "\n\n" + esito +
    (c.voci ? "\nAll'apertura Word chiede di aggiornare i campi: rispondi Sì per aggiornare il sommario." : ""), "ok");
}

async function aggiornaQuesto() {
  const a = stato.appalto;
  let atto = null;
  if (stato.atto) {
    atto = a.Atti.find(x => x.Tipo === stato.atto.Tipo && x.Numero === stato.atto.Numero) || null;
    if (atto && atto.Definitivo) { messaggio("Questo atto è segnato come definitivo e non si aggiorna. Per cambiarlo togli la spunta nel Registro.", "avviso"); return; }
  } else if (stato.documento) {
    const c = a.Atti.find(x => x.Tipo === stato.documento);
    if (c && c.Definitivo) { messaggio("Questo documento è segnato come definitivo e non si aggiorna.", "avviso"); return; }
  }
  const esito = await Doc.aggiornaCaselle(valoriPer(a, atto));
  messaggio("Documento aggiornato.\n" + descriviEsito({ ...esito, voci: -1 }) + "\nRicordati di salvare il file.", "ok");
}

function esporta() {
  const a = stato.appalto;
  const testo = JSON.stringify(A.perWindows(a), null, 2);
  scarica("appalto.json", testo);
  const area = h("textarea", { rows: 6, readonly: true });
  area.value = testo;
  chiedi("Se il file non si è scaricato, copia il testo qui sotto e salvalo come appalto.json nella cartella dell'appalto.", ["Chiudi"], { contenuto: area });
  setTimeout(() => area.select(), 50);
}

async function importa() {
  const f = await leggiFile(".json,.docx");
  if (!f) return;
  let dati;
  if (/\.docx$/i.test(f.nome)) {
    const zip = await globalThis.JSZip.loadAsync(f.dati);
    const d = await leggiParteDati(zip);
    if (!d || !d.appalto) throw new Error("Il documento non contiene dati di Gestione Appalti.");
    dati = d.appalto;
  } else dati = JSON.parse(f.dati);
  const nuovo = A.normalizza(dati);
  const a = stato.appalto;
  if (a && a.Id !== nuovo.Id && !await conferma("In questo documento c'è già l'appalto " + A.titolo(a) + ". Sostituirlo con " + A.titolo(nuovo) + "?", "Sostituisci", "Annulla")) return;
  if (a && a.Id === nuovo.Id && (a.Salvato || "") > (nuovo.Salvato || "") &&
      !await conferma("I dati importati sono più vecchi di quelli del documento (" + quando(a.Salvato) + "). Importarli comunque?", "Importa", "Annulla")) return;
  await usa(nuovo);
  messaggio("Appalto " + A.titolo(nuovo) + " importato nel documento.", "ok");
  avvisa();
}

function recenti(box, ridisegna) {
  const elenco = appaltiRecenti();
  if (!elenco.length) return;
  box.appendChild(h("h3", {}, "Appalti su questo computer"));
  const ul = h("ul", { class: "elenco" });
  for (const x of elenco) {
    ul.appendChild(h("li", {},
      h("span", {}, (x.Codice + " " + x.Nome).trim() || "(senza nome)", h("span", { class: "tenue" }, " – " + quando(x.Salvato))),
      h("span", { class: "azioni" },
        stato.appalto && stato.appalto.Id === x.Id ? h("span", { class: "tenue" }, "aperto") :
          h("button", { class: "piccolo", onclick: () => prova(async () => {
            const a = appaltoLocale(x.Id);
            if (!a) throw new Error("Dati non trovati.");
            if (stato.appalto && !await conferma("Mettere in questo documento l'appalto " + A.titolo(a) + " al posto di " + A.titolo(stato.appalto) + "?", "Sì", "Annulla")) return;
            await usa(a, "");
            messaggio("Appalto " + A.titolo(a) + " aperto in questo documento.", "ok");
            avvisa();
          }) }, "Apri qui"),
        h("button", { class: "piccolo pericolo", title: "Toglie solo la copia su questo computer: i documenti dell'appalto conservano i loro dati", onclick: async () => {
          if (!await conferma("Dimenticare " + ((x.Codice + " " + x.Nome).trim()) + " su questo computer?\nI documenti dell'appalto conservano i loro dati.")) return;
          dimenticaLocale(x.Id); ridisegna();
        } }, "Dimentica"))));
  }
  box.appendChild(ul);
}

// pannello per un documento senza appalto
export function senzaAppalto(box) {
  svuota(box);
  box.appendChild(h("p", {}, "In questo documento non ci sono dati di un appalto."));
  const codice = h("input", { type: "text", placeholder: "es. 2026-07" });
  const nome = h("input", { type: "text", placeholder: "es. Facciate via Roma 1" });
  box.appendChild(h("h3", {}, "Nuovo appalto"));
  box.appendChild(h("div", { class: "campi" },
    h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Codice"), codice),
    h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Nome"), nome)));
  const crea = h("button", { class: "primario", onclick: () => prova(async () => {
    if (!codice.value.trim() && !nome.value.trim()) { messaggio("Scrivi almeno il codice o il nome dell'appalto.", "avviso"); return; }
    const a = A.nuovo(codice.value.trim(), nome.value.trim());
    A.set(a, "Durata_tipo", "naturali e consecutivi");
    A.set(a, "Pagamento", "SAL");
    A.set(a, "Penale_per_mille", "1");
    await usa(a, "");
    messaggio("Appalto creato. I dati stanno in questo documento: salvalo nella cartella dell'appalto, ad esempio come \"Scheda appalto " + (a.Codice || a.Nome) + ".docx\".", "ok");
    avvisa();
  }, crea) }, "Crea l'appalto in questo documento");
  box.appendChild(crea);
  box.appendChild(h("h3", {}, "Oppure"));
  box.appendChild(h("button", { onclick: () => prova(importa) }, "Importa appalto.json o un documento…"));
  recenti(box, () => senzaAppalto(box));
}
