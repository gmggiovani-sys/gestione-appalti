// Nuovo atto (ordine di servizio, verbali, SAL, certificati, relazione OSP) e modifica di un atto registrato.
import { h, svuota, messaggio, conferma, prova } from "./dom.js";
import { campo } from "./campi.js";
import { barraTesti, predefinito } from "./testi.js";
import { stato, defAtto, salva } from "./stato.js";
import * as A from "../core/appalto.js";
import * as F from "../core/formati.js";
import * as Calcoli from "../core/calcoli.js";
import * as R from "../core/registro.js";
import * as Osp from "../core/osp.js";
import { creaDocumento, valoriPer } from "./genera.js";

const TIPOLOGIE_OSP = ["Ponteggio", "Ponteggio con passaggio pedonale protetto", "Piattaforma aerea", "Autogru", "Area di cantiere recintata",
  "Deposito materiali", "Container / baracca di cantiere", "Cassone per macerie", "Mezzo d'opera in sosta"];

let scelto = "OdS";

// opz.modifica = File dell'atto registrato da modificare
export function mostra(box, opz = {}) {
  svuota(box);
  const a = stato.appalto;
  const atti = stato.catalogo.atti;
  const vecchio = opz.modifica ? a.Atti.find(x => x.File === opz.modifica) : null;
  if (vecchio) scelto = vecchio.Tipo;
  const area = h("div");
  if (!vecchio) {
    const sel = h("select", { onchange: e => { scelto = e.target.value; prepara(); } },
      ...atti.map(d => h("option", { value: d.Codice, selected: d.Codice === scelto }, d.Nome)));
    box.appendChild(h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Atto da creare"), sel));
  } else {
    box.appendChild(h("p", { class: "spiega" }, "Modifica dell'atto registrato: il documento si ricrea dal modello con questi dati. Salvalo al posto di " + (vecchio.File || "quello vecchio") + " (le correzioni fatte a mano nel vecchio documento non passano nel nuovo)."));
  }
  box.appendChild(area);

  async function prepara() {
    svuota(area);
    messaggio("");
    const def = defAtto(scelto);
    let numero, dati, precedenti;
    if (vecchio) {
      numero = vecchio.Numero;
      dati = {};
      for (const c of def.Campi) dati[c.Nome] = "";
      Object.assign(dati, A.comeOggetto(vecchio.Dati));
      precedenti = a.Atti.filter(x => x !== vecchio);
    } else {
      const r = R.numero(a, def);
      if (r.blocco) { area.appendChild(h("p", { class: "messaggio avviso" }, r.blocco)); return; }
      for (const d of r.domande) if (!await conferma(d, "Continua", "Annulla")) { area.appendChild(h("p", { class: "spiega" }, "Creazione annullata.")); return; }
      numero = r.numero;
      dati = R.datiProposti(a, def);
      // testi salvati come predefiniti (comuni a tutti gli appalti) al posto di quelli proposti
      for (const c of def.Campi) if (c.Tipo === "testo_lungo") { const t = predefinito(c.Nome); if (t) dati[c.Nome] = t; }
      precedenti = a.Atti;
    }
    form(def, numero, dati, precedenti);
  }

  function form(def, numero, dati, precedenti) {
    const titolo = def.Nome + (def.Numerato ? " n. " + numero : "");
    area.appendChild(h("h3", {}, titolo));
    if (def.Nota && !vecchio) area.appendChild(h("p", { class: "spiega" }, def.Nota));
    const controlli = [];
    const ricalcola = () => {
      const v = { ...dati };
      Calcoli.atto(def.Codice, numero, v, R.schedaConAtto(a, def, numero, v, precedenti), precedenti);
      for (const { d, blocco } of controlli) if (d.Tipo === "calcolato") blocco.imposta(v[d.Nome] ?? "");
      if (riepilogoOsp) riepilogoOsp.textContent = testoRiepilogoOsp(v);
      return v;
    };
    let riepilogoOsp = null;
    const osp = def.Codice === "OSP";
    const campiOsp = new Set(["Atto_data", "OSP_luogo", "OSP_tariffa", "OSP_lavori", "OSP_sicurezza"]);
    const corpo = h("div", { class: "campi" });
    for (const d of def.Campi) {
      if (osp && !campiOsp.has(d.Nome)) continue;
      const blocco = campo(d, dati[d.Nome], v => { dati[d.Nome] = v; ricalcola(); });
      controlli.push({ d, blocco });
      corpo.appendChild(blocco);
      if (d.Tipo === "testo_lungo")
        corpo.appendChild(barraTesti(blocco.input, d.Nome, d.Etichetta || d.Nome, v => { blocco.input.value = v; dati[d.Nome] = v; ricalcola(); }));
    }
    area.appendChild(corpo);
    let fasi = null;
    if (osp) {
      fasi = Osp.leggi(dati);
      if (!fasi.length) fasi.push({ Descrizione: "Montaggio ponteggio ed esecuzione dei lavori", Dal: "", Al: "", Elementi: [{ Tipo: "Ponteggio", Lunghezza: "", Larghezza: "" }] });
      riepilogoOsp = h("p", { class: "riepilogo" });
      area.appendChild(editorFasi(fasi, () => { Osp.scrivi(fasi, dati); ricalcola(); }));
      area.appendChild(riepilogoOsp);
      Osp.scrivi(fasi, dati);
    }
    ricalcola();
    const crea = h("button", { class: "primario", onclick: () => prova(() => creaAtto(def, numero, dati, precedenti, fasi), crea) }, vecchio ? "Ricrea documento" : "Crea documento");
    area.appendChild(h("div", { class: "barra" }, crea));
  }

  async function creaAtto(def, numero, dati, precedenti, fasi) {
    const errori = [];
    const data = F.provaData(dati.Atto_data);
    if (!data) errori.push("La data dell'atto non è valida (gg/mm/aaaa).");
    for (const c of def.Campi) { const e = R.controllaCampo(c, dati[c.Nome]); if (e) errori.push(c.Etichetta + ": " + e); }
    let avvisi = [];
    if (fasi) { const ef = erroriFasi(fasi); errori.push(...ef.errori); avvisi = ef.avvisi; }
    if (errori.length) { messaggio("Da completare:\n" + errori.join("\n"), "errore"); return; }
    if (avvisi.length && !await conferma(avvisi.join("\n") + "\nNella relazione ogni fase resta con la sua superficie. Continuare?")) return;
    if (vecchio && vecchio.Definitivo) { messaggio("L'atto è segnato come definitivo: togli prima la spunta nel registro.", "errore"); return; }
    if (!vecchio && def.Numerato && def.Codice !== "VR" && a.Atti.some(x => x.Tipo === def.Codice && x.Numero === numero)) {
      messaggio("Nel registro c'è già " + def.Nome + " n. " + numero + ".", "errore"); return;
    }

    if (fasi) Osp.scrivi(fasi, dati);
    Calcoli.atto(def.Codice, numero, dati, R.schedaConAtto(a, def, numero, dati, precedenti), precedenti);
    const finale = R.schedaConAtto(a, def, numero, dati, precedenti);
    const atto = { Tipo: def.Codice, Numero: numero, Data: F.data(data), Oggetto: dati.Atto_oggetto || "", File: R.nomeDocumento(def, numero, data, dati.Atto_oggetto), Dati: A.daOggetto(dati), Definitivo: false };
    for (const n of R.SITUAZIONE) if (n in finale) A.imposta(atto.Dati, n, finale[n]);

    if (vecchio) a.Atti.splice(a.Atti.indexOf(vecchio), 1, atto); else a.Atti.push(atto);
    for (const n of ["Consegna_data", "Ultimazione_data"]) if (finale[n]) A.set(a, n, finale[n]);
    await salva();

    const esito = await creaDocumento({
      modello: def.Modello, valori: valoriPer(a, atto), fasi: fasi || null,
      documento: def.Codice, atto: { Tipo: def.Codice, Numero: numero },
    });
    const dove = "Salvalo nella cartella dell'appalto come:\n" + atto.File;
    messaggio(def.Nome + (def.Numerato ? " n. " + numero : "") + (vecchio ? ": documento ricreato" : ": documento creato e atto registrato") +
      ". Il documento si è aperto in Word.\n" + dove + (vecchio && vecchio.File !== atto.File ? "\nPoi elimina il vecchio " + vecchio.File + "." : "") +
      (/da compilare/.test(esito) ? "\n" + esito.split("\n").filter(r => /da compilare/.test(r)).join("\n") : ""), "ok");
    svuota(area);
    if (!vecchio) area.appendChild(h("button", { onclick: () => prepara() }, "Prepara un altro atto"));
  }

  prepara();
}

function testoRiepilogoOsp(v) {
  let s = "Periodo complessivo: " + (v.OSP_dal ? "dal " + v.OSP_dal + " al " + v.OSP_al + " (" + v.OSP_giorni + " giorni)" : "date da indicare") +
    " – Superficie massima: " + v.OSP_mq_max + " mq – Totale mq × giorni: " + v.OSP_mq_giorni;
  if (v.OSP_canone) s += " – Canone stimato: € " + v.OSP_canone;
  return s;
}

function erroriFasi(fasi) {
  const errori = [], avvisi = [];
  fasi.forEach((f, i) => {
    const n = "Fase " + (i + 1) + ": ";
    if (Osp.giorniFase(f) === null) errori.push(n + "indicare le date (la data finale non può precedere quella iniziale).");
    if (!f.Elementi.length || Osp.mqFase(f) <= 0) errori.push(n + "indicare almeno un elemento con lunghezza e larghezza.");
    if (f.Elementi.some(e => !e.Tipo)) errori.push(n + "manca la tipologia di un elemento.");
  });
  for (let i = 0; i < fasi.length; i++) for (let j = i + 1; j < fasi.length; j++) {
    const a1 = F.provaData(fasi[i].Dal), a2 = F.provaData(fasi[i].Al), b1 = F.provaData(fasi[j].Dal), b2 = F.provaData(fasi[j].Al);
    if (a1 && a2 && b1 && b2 && a1 <= b2 && b1 <= a2) avvisi.push("Le fasi " + (i + 1) + " e " + (j + 1) + " si sovrappongono nel tempo.");
  }
  if (!fasi.length) errori.push("Serve almeno una fase.");
  return { errori, avvisi };
}

// fasi dell'occupazione: ogni fase con periodo ed elementi
function editorFasi(fasi, cambiato) {
  const box = h("div", { class: "fasi" });
  const lista = h("datalist", { id: "tipologieOsp" }, ...TIPOLOGIE_OSP.map(t => h("option", { value: t })));
  function disegna() {
    svuota(box);
    box.appendChild(lista);
    box.appendChild(h("h3", {}, "Fasi dell'occupazione"));
    fasi.forEach((f, i) => box.appendChild(scheda(f, i)));
    box.appendChild(h("div", { class: "barra" },
      h("button", { onclick: () => {
        const ultima = fasi[fasi.length - 1]; const al = ultima && F.provaData(ultima.Al);
        fasi.push({ Descrizione: "", Dal: al ? F.data(F.aggiungiGiorni(al, 1)) : "", Al: "", Elementi: [{ Tipo: "Ponteggio", Lunghezza: "", Larghezza: "" }] });
        cambiato(); disegna(); box.querySelector("details.voce:last-of-type")?.setAttribute("open", "");
      } }, "Aggiungi fase")));
  }
  function scheda(f, i) {
    const info = h("span", { class: "tenue" });
    const aggiornaInfo = () => {
      const g = Osp.giorniFase(f);
      info.textContent = " – " + (g === null ? "date da indicare" : g + " giorni") + ", " + F.importo(Osp.mqFase(f)) + " mq";
    };
    const inp = (obj, k, etichetta, extra = {}) => {
      const el = h("input", { type: "text", value: obj[k] || "", ...extra });
      el.addEventListener("input", () => { obj[k] = el.value.trim(); aggiornaInfo(); cambiato(); });
      el.addEventListener("blur", () => {
        if ((k === "Dal" || k === "Al") && F.provaData(el.value)) { el.value = F.data(F.provaData(el.value)); obj[k] = el.value; cambiato(); }
      });
      return etichetta ? h("label", { class: "campo" }, h("span", { class: "etichetta" }, etichetta), el) : el;
    };
    const righe = h("div", { class: "elementi" });
    const disegnaElementi = () => {
      svuota(righe);
      righe.appendChild(h("div", { class: "elemento intestazione" }, h("span", {}, "Tipologia"), h("span", {}, "Lungh. m"), h("span", {}, "Largh. m"), h("span", {})));
      f.Elementi.forEach((e, j) => righe.appendChild(h("div", { class: "elemento" },
        inp(e, "Tipo", null, { list: "tipologieOsp" }), inp(e, "Lunghezza", null, { inputmode: "decimal" }), inp(e, "Larghezza", null, { inputmode: "decimal" }),
        h("button", { class: "piccolo pericolo", title: "Togli", onclick: () => { f.Elementi.splice(j, 1); disegnaElementi(); aggiornaInfo(); cambiato(); } }, "✕"))));
      righe.appendChild(h("button", { class: "piccolo", onclick: () => { f.Elementi.push({ Tipo: "", Lunghezza: "", Larghezza: "" }); disegnaElementi(); cambiato(); } }, "Aggiungi elemento"));
    };
    disegnaElementi();
    aggiornaInfo();
    return h("details", { class: "voce", open: fasi.length <= 2 },
      h("summary", {}, "Fase " + (i + 1) + (f.Descrizione ? " – " + f.Descrizione : ""), info),
      h("div", { class: "campi" },
        inp(f, "Descrizione", "Descrizione (lavorazione, tratto di facciata…)"),
        h("div", { class: "riga-due" }, inp(f, "Dal", "Dal", { placeholder: "gg/mm/aaaa" }), inp(f, "Al", "Al", { placeholder: "gg/mm/aaaa" })),
        righe,
        h("div", { class: "barra" },
          h("button", { class: "piccolo", onclick: () => {
            const al = F.provaData(f.Al);
            fasi.splice(i + 1, 0, { Descrizione: f.Descrizione, Dal: al ? F.data(F.aggiungiGiorni(al, 1)) : "", Al: "", Elementi: f.Elementi.map(e => ({ ...e })) });
            cambiato(); disegna();
          } }, "Duplica (dal giorno dopo)"),
          i > 0 ? h("button", { class: "piccolo", onclick: () => { [fasi[i - 1], fasi[i]] = [fasi[i], fasi[i - 1]]; cambiato(); disegna(); } }, "↑") : null,
          h("button", { class: "piccolo pericolo", onclick: async () => {
            if (fasi.length === 1) { messaggio("Serve almeno una fase.", "avviso"); return; }
            if (await conferma("Togliere la fase " + (i + 1) + "?")) { fasi.splice(i, 1); cambiato(); disegna(); }
          } }, "Rimuovi fase"))));
  }
  disegna();
  return box;
}
