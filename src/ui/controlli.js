// Controllo di coerenza: scheda, voci, registro degli atti; caselle ancora da compilare nel documento aperto.
import { h, svuota, prova } from "./dom.js";
import { stato } from "./stato.js";
import * as R from "../core/registro.js";

/* global Word */
async function caselleDaCompilare() {
  if (!stato.inWord) return [];
  const vuote = [];
  await Word.run(async ctx => {
    const cc = ctx.document.contentControls;
    cc.load("items/tag,items/text");
    await ctx.sync();
    for (const c of cc.items) {
      const t = (c.text || "").trim();
      if (c.tag && (!t || /^\[.*\]$/.test(t) || /^[_\s.…]+$/.test(t))) vuote.push(c.tag);
    }
  });
  return [...new Set(vuote)];
}

export function mostra(box) {
  svuota(box);
  const avvia = h("button", { class: "primario", onclick: () => prova(esegui, avvia) }, "Controlla");
  const esito = h("div");
  box.appendChild(h("p", { class: "spiega" }, "Controlla i dati della scheda, le voci del Capo III, la sequenza degli atti e le caselle ancora da compilare in questo documento."));
  box.appendChild(avvia);
  box.appendChild(esito);

  async function esegui() {
    svuota(esito);
    const righe = R.controlla(stato.appalto, stato.catalogo);
    const vuote = await caselleDaCompilare().catch(() => []);
    for (const t of vuote) {
      const d = stato.catalogo.campi.find(c => c.Nome === t) || stato.catalogo.atti.flatMap(a => a.Campi).find(c => c.Nome === t);
      righe.push({ livello: "Avviso", dove: "Questo documento", campo: d ? d.Etichetta : t, valore: "[da compilare]", atteso: "", nota: "Casella non compilata: manca il dato nella scheda o nell'atto, poi \"Aggiorna con i dati della scheda\"" });
    }
    const errori = righe.filter(r => r.livello === "Errore").length, avvisi = righe.length - errori;
    esito.appendChild(h("p", { class: "riepilogo" }, righe.length ? errori + " errori e " + avvisi + " avvisi." : "Nessuna incoerenza trovata."));
    for (const r of righe) esito.appendChild(h("div", { class: "controllo " + r.livello.toLowerCase() },
      h("div", {}, h("strong", {}, r.livello), " – " + r.dove + (r.campo ? " – " + r.campo : "")),
      r.valore || r.atteso ? h("div", { class: "tenue" }, (r.valore ? "Valore: " + r.valore : "") + (r.atteso ? (r.valore ? "; " : "") + "riferimento: " + r.atteso : "")) : null,
      h("div", {}, r.nota)));
  }
}
