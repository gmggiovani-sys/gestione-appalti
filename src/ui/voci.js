// Voci del Capo III del Capitolato: categorie di lavoro a corpo o a misura; archivio delle voci tipo.
import { h, svuota, messaggio, conferma, scegli } from "./dom.js";
import { stato, vociTipoLocali, salvaVociTipoLocali } from "./stato.js";
import * as A from "../core/appalto.js";
import * as F from "../core/formati.js";

export function sezioneVoci(cambiato) {
  const a = stato.appalto;
  const box = h("div", { class: "voci" });
  const ridisegna = () => { disegna(); cambiato(); };

  function totali() {
    const corpo = a.Voci.filter(v => !v.AMisura).reduce((s, v) => s + A.importoVoce(v), 0);
    const misura = a.Voci.filter(v => v.AMisura).reduce((s, v) => s + A.importoVoce(v), 0);
    const sic = F.importoDa(A.get(a, "Oneri_sicurezza"));
    return h("div", { class: "totali" },
      h("div", {}, "A corpo: € " + F.importo(corpo)),
      misura > 0 ? h("div", {}, "A misura (stimato): € " + F.importo(misura)) : null,
      h("div", {}, "Costi della sicurezza: € " + F.importo(sic)),
      h("div", { class: "forte" }, "Importo dei lavori: € " + F.importo(corpo + misura + sic)));
  }

  function scheda(v, i) {
    const imp = h("span", { class: "importo" }, "€ " + F.importo(A.importoVoce(v)));
    const titolo = h("span", { class: "titolo-voce" }, "III." + (i + 1) + " " + (v.Titolo || "(senza titolo)"));
    const aggiorna = () => {
      imp.textContent = "€ " + F.importo(A.importoVoce(v)); titolo.textContent = "III." + (i + 1) + " " + (v.Titolo || "(senza titolo)");
      const t = box.querySelector(".totali"); if (t) t.replaceWith(totali());
      cambiato();
    };
    const campoV = (chiave, etichetta, tipo = "text", extra = {}) => {
      const el = tipo === "area" ? h("textarea", { rows: 4 }) : h("input", { type: "text", ...extra });
      el.value = v[chiave] || "";
      el.addEventListener("input", () => { v[chiave] = el.value; aggiorna(); });
      return h("label", { class: "campo" }, h("span", { class: "etichetta" }, etichetta), el);
    };
    const contab = h("select", { onchange: e => { v.AMisura = e.target.value === "misura"; aggiorna(); } },
      h("option", { value: "corpo", selected: !v.AMisura }, "a corpo"),
      h("option", { value: "misura", selected: !!v.AMisura }, "a misura"));
    const sposta = d => { const j = i + d; if (j < 0 || j >= a.Voci.length) return; [a.Voci[i], a.Voci[j]] = [a.Voci[j], a.Voci[i]]; ridisegna(); };
    return h("details", { class: "voce" },
      h("summary", {}, titolo, imp),
      h("div", { class: "campi" },
        campoV("Titolo", "Titolo dell'articolo"),
        h("label", { class: "campo" }, h("span", { class: "etichetta" }, "Contabilizzazione"), contab),
        h("div", { class: "riga-tre" },
          campoV("Um", "U.m."), campoV("Quantita", "Quantità", "text", { inputmode: "decimal" }), campoV("PrezzoUnitario", "Prezzo unitario €", "text", { inputmode: "decimal" })),
        campoV("Totale", "Totale € (se non ci sono quantità e prezzo)", "text", { inputmode: "decimal" }),
        campoV("Descrizione", "Descrizione delle lavorazioni (un capoverso per riga)", "area"),
        campoV("Materiali", "Materiali e prodotti", "area"),
        campoV("Prescrizioni", "Prescrizioni particolari", "area"),
        h("div", { class: "barra" },
          h("button", { class: "piccolo", title: "Sposta su", onclick: () => sposta(-1) }, "↑"),
          h("button", { class: "piccolo", title: "Sposta giù", onclick: () => sposta(1) }, "↓"),
          h("button", { class: "piccolo", onclick: () => { a.Voci.splice(i + 1, 0, A.copia(v)); ridisegna(); } }, "Duplica"),
          h("button", { class: "piccolo", onclick: () => salvaInArchivio(v) }, "Salva nell'archivio"),
          h("button", { class: "piccolo pericolo", onclick: async () => { if (await conferma("Togliere la voce \"" + (v.Titolo || "senza titolo") + "\"?")) { a.Voci.splice(i, 1); ridisegna(); } } }, "Rimuovi"))));
  }

  function disegna() {
    svuota(box);
    box.appendChild(h("p", { class: "spiega" }, "Ogni voce diventa un articolo del Capo III e una riga del riepilogo delle spese del Capitolato. L'importo dei lavori è la somma delle voci e dei costi della sicurezza."));
    a.Voci.forEach((v, i) => box.appendChild(scheda(v, i)));
    box.appendChild(totali());
    box.appendChild(h("div", { class: "barra" },
      h("button", { onclick: () => { a.Voci.push(A.nuovaVoce()); ridisegna(); box.querySelector("details.voce:last-of-type")?.setAttribute("open", ""); } }, "Aggiungi voce"),
      h("button", { onclick: dallArchivio }, "Dall'archivio…")));
  }

  function archivio() {
    const locali = vociTipoLocali();
    const titoli = new Set(locali.map(v => (v.Titolo || "").toLowerCase()));
    return locali.concat((stato.catalogo.vociTipo || []).filter(v => !titoli.has((v.Titolo || "").toLowerCase())))
      .sort((x, y) => (x.Titolo || "").localeCompare(y.Titolo || "", "it"));
  }
  async function dallArchivio() {
    const voci = archivio();
    if (!voci.length) { messaggio("L'archivio delle voci è vuoto.", "avviso"); return; }
    const i = await scegli("Voce dall'archivio", voci.map(v => v.Titolo || "(senza titolo)"));
    if (i < 0) return;
    a.Voci.push(Object.assign(A.nuovaVoce(), A.copia(voci[i])));
    ridisegna();
    messaggio("Voce aggiunta: " + voci[i].Titolo + ". Completa quantità e prezzi.", "ok");
  }
  async function salvaInArchivio(v) {
    if (!(v.Titolo || "").trim()) { messaggio("Dai un titolo alla voce prima di salvarla nell'archivio.", "avviso"); return; }
    const l = vociTipoLocali();
    const i = l.findIndex(x => (x.Titolo || "").toLowerCase() === v.Titolo.trim().toLowerCase());
    // nell'archivio vanno descrizione e prescrizioni, non quantità e prezzi dell'appalto
    const tipo = { ...A.nuovaVoce(), Titolo: v.Titolo.trim(), AMisura: !!v.AMisura, Um: v.Um || "", Descrizione: v.Descrizione || "", Materiali: v.Materiali || "", Prescrizioni: v.Prescrizioni || "" };
    if (i >= 0) l[i] = tipo; else l.push(tipo);
    salvaVociTipoLocali(l);
    messaggio("Voce " + (i >= 0 ? "aggiornata" : "salvata") + " nell'archivio di questo computer.", "ok");
  }

  box.aggiornaTotali = () => { const t = box.querySelector(".totali"); if (t) t.replaceWith(totali()); };
  disegna();
  return box;
}
