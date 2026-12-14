// Rubrica di questo computer: elenco, eliminazione, esporta e importa (formato rubrica.json della versione Windows).
import { h, svuota, messaggio, conferma, prova, scarica, leggiFile, chiedi } from "./dom.js";
import { rubrica, salvaRubrica } from "./stato.js";
import * as Rubrica from "../core/rubrica.js";
import { barraArchivioTesti } from "./testi.js";

export function mostra(box) {
  svuota(box);
  const r = rubrica();
  box.appendChild(h("p", { class: "spiega" }, "Soggetti salvati con \"Salva in rubrica\" nella scheda. La rubrica sta su questo computer: per usarla su un altro computer esportala e importala lì."));
  const tipi = [...Rubrica.TIPI.map(t => [t.Codice, t.Nome]), [Rubrica.PROFESSIONISTA, "Professionisti"]];
  for (const [codice, nome] of tipi) {
    const l = Rubrica.diTipo(r, codice);
    box.appendChild(h("h3", {}, nome + " (" + l.length + ")"));
    if (!l.length) continue;
    box.appendChild(h("ul", { class: "elenco" }, ...l.map(s => h("li", {}, h("span", {}, s.Nome),
      h("span", { class: "azioni" }, h("button", { class: "piccolo pericolo", onclick: async () => {
        if (!await conferma("Togliere " + s.Nome + " dalla rubrica?")) return;
        const rr = rubrica();
        const i = rr.findIndex(x => x.Tipo === s.Tipo && x.Nome === s.Nome);
        if (i >= 0) rr.splice(i, 1);
        salvaRubrica(rr); mostra(box);
      } }, "Togli"))))));
  }
  box.appendChild(h("div", { class: "barra" },
    h("button", { onclick: () => {
      const testo = JSON.stringify(rubrica(), null, 2);
      scarica("rubrica.json", testo);
      const area = h("textarea", { rows: 6, readonly: true }); area.value = testo;
      chiedi("Se il file non si è scaricato, copia il testo e salvalo come rubrica.json.", ["Chiudi"], { contenuto: area });
    } }, "Esporta rubrica.json"),
    h("button", { onclick: () => prova(async () => {
      const f = await leggiFile(".json");
      if (!f) return;
      const nuovi = Rubrica.normalizza(JSON.parse(f.dati));
      const rr = rubrica();
      let aggiunti = 0;
      for (const s of nuovi) {
        const i = rr.findIndex(x => x.Tipo === s.Tipo && (x.Nome || "").toLowerCase() === (s.Nome || "").toLowerCase());
        if (i >= 0) rr[i] = s; else { rr.push(s); aggiunti++; }
      }
      salvaRubrica(Rubrica.normalizza(rr));
      messaggio("Rubrica importata: " + nuovi.length + " soggetti (" + aggiunti + " nuovi).", "ok");
      mostra(box);
    }) }, "Importa rubrica.json")));
  box.appendChild(h("h3", {}, "Testi salvati"));
  box.appendChild(h("p", { class: "spiega" }, "Testi ricorrenti salvati dagli atti con \"Salva come testo tipo\" (per esempio le prime indicazioni di sicurezza della relazione OSP). " +
    "Stanno su questo computer: testi.json è lo stesso file della versione Windows, nella cartella degli appalti."));
  box.appendChild(barraArchivioTesti());
}
