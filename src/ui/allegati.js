// Allegati al contratto: voci da spuntare, numerate da sole nell'art. 20 del Contratto e nell'art. II.11 del Capitolato.
import { h, svuota, conferma } from "./dom.js";
import { stato, salvaPresto } from "./stato.js";
import * as A from "../core/appalto.js";
import * as Al from "../core/allegati.js";
import * as Calcoli from "../core/calcoli.js";

export function sezioneAllegati() {
  const a = stato.appalto;
  const box = h("div", { class: "allegati" });

  let ridisegnando = false;
  function disegna() {
    if (ridisegnando) return;
    ridisegnando = true;
    try { disegnaOra(); } finally { ridisegnando = false; }
  }
  function disegnaOra() {
    // un testo in modifica si salva prima di ridisegnare
    const attivo = box.contains(document.activeElement) ? document.activeElement : null;
    if (attivo && attivo.tagName === "TEXTAREA") attivo.dispatchEvent(new Event("change"));
    svuota(box);
    a.Allegati = Al.completa(a.Allegati);
    const v = Calcoli.scheda(A.valori(a), a.Atti, a.Voci, a.Allegati);
    const g = n => (v[n] ?? "").toString();
    const cambiato = () => { salvaPresto(); disegna(); };

    box.appendChild(h("p", { class: "spiega" },
      "Gli allegati spuntati compaiono, numerati, all'art. 20 del Contratto e all'art. II.11 del Capitolato. Il testo delle voci predefinite " +
      "segue la scheda (condominio o no, Coordinatore designato o no); se lo modifichi resta il tuo. I PDF si archiviano con la versione " +
      "Windows nella cartella \"" + Al.CARTELLA + "\" dell'appalto."));

    a.Allegati.forEach((x, i) => {
      const n = Al.numero(a.Allegati, x);
      const area = h("textarea", { rows: 3, class: (!Al.libero(x) && !x.Testo) ? "predefinito" : "" });
      area.value = Al.testo(x, g);
      area.addEventListener("change", () => {
        const t = area.value.trim();
        x.Testo = !Al.libero(x) && (!t || t === Al.testoStandard(x.Codice, g)) ? "" : t;
        area.classList.toggle("predefinito", !Al.libero(x) && !x.Testo);
        salvaPresto();   // solo il testo: la numerazione non cambia, niente ridisegno (il campo resta dov'è)
      });
      const sposta = d => { const j = i + d; if (j < 0 || j >= a.Allegati.length) return; [a.Allegati[i], a.Allegati[j]] = [a.Allegati[j], a.Allegati[i]]; cambiato(); };
      box.appendChild(h("div", { class: "allegato" + (x.Incluso ? "" : " escluso") },
        h("label", { class: "spunta" },
          h("input", { type: "checkbox", checked: x.Incluso, onchange: e => { x.Incluso = e.target.checked; cambiato(); } }),
          h("span", {}, n ? "allegato n. " + n : "non allegato")),
        area,
        x.File ? h("div", { class: "tenue" }, "File archiviato: " + x.File) : null,
        h("div", { class: "barra" },
          h("button", { class: "piccolo", onclick: () => sposta(-1) }, "Su"),
          h("button", { class: "piccolo", onclick: () => sposta(1) }, "Giù"),
          Al.libero(x) ? h("button", { class: "piccolo", onclick: async () => {
            if (!(await conferma("Rimuovere l'allegato \"" + (Al.testo(x, g) || "senza testo") + "\"?"))) return;
            a.Allegati.splice(i, 1); cambiato();
          } }, "Rimuovi") : null)));
    });
    box.appendChild(h("div", { class: "barra" }, h("button", { onclick: () => {
      let k = 1; while (a.Allegati.some(y => y.Codice === "L" + k)) k++;
      a.Allegati.push({ Codice: "L" + k, Testo: "", Incluso: true, File: "" });
      cambiato();
      const aree = box.querySelectorAll("textarea"); if (aree.length) aree[aree.length - 1].focus();
    } }, "Nuova voce")));
  }
  disegna();
  box.ridisegna = disegna;
  return box;
}
