// Scheda appalto: dati divisi per gruppo (sezioni apribili), voci del Capo III, professionisti e ruoli.
import { h, svuota, messaggio, scegli } from "./dom.js";
import { campo } from "./campi.js";
import { stato, salvaPresto, salva, rubrica, salvaRubrica, avvisa } from "./stato.js";
import * as A from "../core/appalto.js";
import * as Calcoli from "../core/calcoli.js";
import * as Rubrica from "../core/rubrica.js";
import { RUOLI } from "../core/professionisti.js";
import { sezioneVoci } from "./voci.js";
import { sezioneProfessionisti } from "./professionisti.js";
import { sezioneAllegati } from "./allegati.js";

const prefissiRuoli = RUOLI.map(r => r.Prefisso);
const diRuolo = d => prefissiRuoli.some(p => (d.Nome || "").startsWith(p));

export function visibile(def, g) {
  if (!def.Mostra) return true;
  const i = def.Mostra.indexOf("=");
  if (i < 0) return true;
  return (g(def.Mostra.slice(0, i)) || "").trim().toUpperCase() === def.Mostra.slice(i + 1).trim().toUpperCase();
}

let aperti = null;   // sezioni aperte, ricordate mentre si lavora

export function mostra(box) {
  svuota(box);
  const a = stato.appalto;
  const cat = stato.catalogo;
  if (!aperti) aperti = new Set(["1. Committente"]);
  const g = n => A.get(a, n);
  const controlli = [];   // { def, blocco }

  // codice e nome dell'appalto
  box.appendChild(h("div", { class: "riga-due" },
    h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Codice"),
      h("input", { type: "text", value: a.Codice, oninput: e => { a.Codice = e.target.value; salvaPresto(); avvisa(); } })),
    h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Nome dell'appalto"),
      h("input", { type: "text", value: a.Nome, oninput: e => { a.Nome = e.target.value; salvaPresto(); avvisa(); } }))));

  const ricalcola = () => {
    const v = Calcoli.scheda(A.valori(a), a.Atti, a.Voci, a.Allegati);
    const sv = box.querySelector(".voci"); if (sv && sv.aggiornaTotali) sv.aggiornaTotali();
    for (const { def, blocco } of controlli) {
      blocco.hidden = !visibile(def, n => v[n] ?? "");
      // importo dalle voci e penale dal per mille: calcolati quando ci sono i dati da cui derivano
      const auto = def.Nome === "Importo_lavori" ? a.Voci.length > 0 : def.Nome === "Penale_giornaliera" ? !!g("Penale_per_mille") : false;
      if (blocco.auto !== auto && (def.Nome === "Importo_lavori" || def.Nome === "Penale_giornaliera")) {
        blocco.auto = auto;
        blocco.input.readOnly = auto;
        blocco.input.classList.toggle("calcolato", auto);
        if (!auto) blocco.input.value = g(def.Nome);
      }
      if (def.Tipo === "calcolato" || blocco.auto) blocco.imposta(v[def.Nome] ?? "");
    }
  };

  const gruppi = [...new Set(cat.campi.filter(d => !diRuolo(d)).map(d => d.Gruppo || ""))]
    .filter(gr => !gr.startsWith("0.") && !/direzione lavori/i.test(gr)).sort((x, y) => x.localeCompare(y, "it", { numeric: true }));

  const sezione = (titolo, contenuto) => {
    const d = h("details", { class: "sezione", open: aperti.has(titolo) }, h("summary", {}, titolo.replace(/^\d+\.\s*/, "")), contenuto);
    d.addEventListener("toggle", () => { if (d.open) aperti.add(titolo); else aperti.delete(titolo); });
    return d;
  };

  for (const gr of gruppi) {
    const corpo = h("div", { class: "campi" });
    // rubrica per i soggetti di questo gruppo
    for (const t of Rubrica.TIPI.filter(t => t.Gruppo === gr)) corpo.appendChild(barraRubrica(t, () => mostra(box)));
    for (const def of cat.campi.filter(d => (d.Gruppo || "") === gr && !diRuolo(d))) {
      const d2 = def.Nome === "Importo_lavori" ? { ...def, Nota: "Con le voci del Capo III: somma delle voci e dei costi della sicurezza" }
        : def.Nome === "Penale_giornaliera" ? { ...def, Nota: "Con la penale per mille: si calcola dall'importo" } : def;
      const blocco = campo(d2, g(def.Nome), v => {
        A.set(a, def.Nome, v);
        if (def.Nome === "Condominio") aggiornaTipiRubrica();
        ricalcola(); salvaPresto();
      });
      blocco.auto = false;
      controlli.push({ def, blocco });
      corpo.appendChild(blocco);
    }
    box.appendChild(sezione(gr, corpo));
    if (gr.startsWith("3.")) box.appendChild(sezione("Capitolato: voci (Capo III)", sezioneVoci(() => { ricalcola(); salvaPresto(); })));
    if (gr.startsWith("5.")) box.appendChild(sezione("Professionisti e ruoli", sezioneProfessionisti()));
  }
  if (!gruppi.some(x => x.startsWith("5."))) box.appendChild(sezione("Professionisti e ruoli", sezioneProfessionisti()));
  const allegati = sezioneAllegati();
  const secAllegati = sezione("Allegati al contratto", allegati);
  secAllegati.addEventListener("toggle", () => { if (secAllegati.open) allegati.ridisegna(); });   // il testo segue la scheda
  box.appendChild(secAllegati);

  box.appendChild(h("p", { class: "spiega" }, "I dati si salvano da soli nel documento e su questo computer. Ricordati di salvare il file in Word."));
  box.appendChild(h("button", { class: "primario", onclick: async e => { e.target.disabled = true; try { await salva(); messaggio("Scheda salvata nel documento.", "ok"); } finally { e.target.disabled = false; } } }, "Salva ora"));

  function aggiornaTipiRubrica() {
    for (const b of box.querySelectorAll("[data-mostra]")) b.hidden = !visibile({ Mostra: b.getAttribute("data-mostra") }, g);
  }
  ricalcola();
  aggiornaTipiRubrica();
}

// "Dalla rubrica" / "Salva in rubrica" per un tipo di soggetto
function barraRubrica(tipo, ridisegna) {
  const a = stato.appalto;
  const barra = h("div", { class: "barra rubrica", "data-mostra": tipo.Mostra || "" },
    h("span", { class: "tenue" }, tipo.Nome + ":"),
    h("button", { class: "piccolo", onclick: async () => {
      const r = Rubrica.diTipo(rubrica(), tipo.Codice);
      if (!r.length) { messaggio("Nella rubrica non ci sono voci di tipo " + tipo.Nome + ". Compila i dati e usa \"Salva in rubrica\".", "avviso"); return; }
      const s = await scegli("Scegli " + tipo.Nome.toLowerCase(), r.map(x => x.Nome));
      if (s < 0) return;
      for (const v of r[s].Dati) A.set(a, v.Nome, v.Testo);
      salvaPresto(); ridisegna();
      messaggio(tipo.Nome + " preso dalla rubrica: " + r[s].Nome, "ok");
    } }, "Dalla rubrica…"),
    h("button", { class: "piccolo", onclick: () => {
      const r = rubrica();
      const nuovo = Rubrica.registra(r, tipo, n => A.get(a, n));
      if (nuovo === null) { messaggio("Manca il nome (" + tipo.CampoNome + "): niente da salvare.", "avviso"); return; }
      salvaRubrica(r);
      messaggio(tipo.Nome + (nuovo ? " aggiunto alla rubrica." : " aggiornato nella rubrica."), "ok");
    } }, "Salva in rubrica"));
  return barra;
}

