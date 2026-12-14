// Testi ricorrenti (es. "Prime indicazioni di sicurezza" della relazione OSP): si salvano da un campo e si ripropongono negli altri appalti.
// Stanno su questo computer, nello stesso formato del testi.json della versione Windows: [{ Campo, Titolo, Testo, Predefinito }]
import { h, chiedi, messaggio, scarica, leggiFile } from "./dom.js";
import { testiTipo, salvaTestiTipo } from "./stato.js";

const stesso = (a, b) => (a || "").localeCompare(b || "", "it", { sensitivity: "base" }) === 0;
const di = (l, campo) => l.filter(x => x.Campo === campo)
  .sort((x, y) => (y.Predefinito ? 1 : 0) - (x.Predefinito ? 1 : 0) || (x.Titolo || "").localeCompare(y.Titolo || "", "it", { sensitivity: "base" }));

export function predefinito(campo) {
  const x = testiTipo().find(y => y.Campo === campo && y.Predefinito);
  return x ? x.Testo || "" : null;
}

// pulsanti sotto un campo di testo; imposta(v) scrive il nuovo testo nel campo e nei dati
export function barraTesti(input, campo, etichetta, imposta) {
  const scegli = async () => {
    for (;;) {
      const l = testiTipo(), voci = di(l, campo);
      if (!voci.length) { await chiedi("Nessun testo salvato per \"" + etichetta + "\": scrivi il testo e usa \"Salva come testo tipo\".", ["Chiudi"]); return; }
      const sel = h("select", { size: Math.min(6, voci.length + 1), style: "width:100%" },
        ...voci.map((x, i) => h("option", { value: i, selected: i === 0 }, (x.Predefinito ? "★ " : "") + x.Titolo)));
      const ante = h("textarea", { rows: 6, readonly: true, style: "width:100%;box-sizing:border-box" });
      const mostra = () => { ante.value = (voci[+sel.value] || {}).Testo || ""; };
      sel.addEventListener("change", mostra); mostra();
      const r = await chiedi("Testi salvati – " + etichetta + "\nIl predefinito (★) si propone da solo quando il campo è vuoto.",
        ["Usa al posto del testo", "Aggiungi in fondo", "Predefinito sì/no", "Elimina", "Chiudi"],
        { contenuto: h("div", {}, sel, ante) });
      const x = voci[+sel.value];
      if (r < 0 || r === 4 || !x) return;
      if (r === 0 || r === 1) {
        const t = x.Testo || "";
        imposta(r === 1 && input.value.trim() ? input.value.trimEnd() + "\n" + t : t);
        return;
      }
      if (r === 2) { const era = x.Predefinito; for (const y of l) if (y.Campo === campo) y.Predefinito = false; x.Predefinito = !era; }
      if (r === 3) {
        if ((await chiedi("Eliminare il testo \"" + x.Titolo + "\"?", ["Elimina", "Annulla"])) !== 0) continue;
        l.splice(l.indexOf(x), 1);
      }
      salvaTestiTipo(l);
    }
  };
  const salvaTesto = async () => {
    const testo = input.value.trim();
    if (!testo) { messaggio("Il campo è vuoto: scrivi prima il testo da salvare.", "errore"); return; }
    const l = testiTipo();
    const titolo = h("input", { type: "text", placeholder: "es. Ponteggio su marciapiede con passaggio protetto", style: "width:100%;box-sizing:border-box" });
    const pred = h("input", { type: "checkbox", checked: !di(l, campo).length });
    const r = await chiedi("Salva come testo tipo – " + etichetta, ["Salva", "Annulla"],
      { contenuto: h("div", {}, titolo, h("label", { class: "spunta" }, pred, " Predefinito: proporlo da solo quando il campo è vuoto")) });
    const t = titolo.value.trim();
    if (r !== 0 || !t) return;
    let x = l.find(y => y.Campo === campo && stesso(y.Titolo, t));
    if (x && (await chiedi("Esiste già un testo \"" + t + "\": sostituirlo?", ["Sostituisci", "Annulla"])) !== 0) return;
    if (!x) l.push(x = { Campo: campo, Titolo: t, Testo: "", Predefinito: false });
    x.Testo = testo;
    if (pred.checked) { for (const y of l) if (y.Campo === campo) y.Predefinito = false; x.Predefinito = true; }
    salvaTestiTipo(l);
    messaggio("Testo salvato: lo ritrovi negli altri appalti con \"Testi salvati\".", "ok");
  };
  return h("div", { class: "barra" },
    h("button", { class: "piccolo", type: "button", onclick: scegli }, "Testi salvati…"),
    h("button", { class: "piccolo", type: "button", onclick: salvaTesto }, "Salva come testo tipo"));
}

// esporta e importa testi.json (scambio con la versione Windows e con altri computer)
export function barraArchivioTesti() {
  return h("div", { class: "barra" },
    h("button", { onclick: () => scarica("testi.json", JSON.stringify(testiTipo(), null, 2)) }, "Esporta testi.json"),
    h("button", { onclick: async () => {
      const f = await leggiFile(".json"); if (!f) return;
      let nuovi; try { nuovi = JSON.parse(String(f.dati).replace(/^\uFEFF/, "")); } catch (e) { messaggio("Il file non è un testi.json valido.", "errore"); return; }
      if (!Array.isArray(nuovi)) { messaggio("Il file non è un testi.json valido.", "errore"); return; }
      const l = testiTipo(); let n = 0;
      for (const y of nuovi) {
        if (!y || !y.Campo || !y.Titolo) continue;
        let x = l.find(z => z.Campo === y.Campo && stesso(z.Titolo, y.Titolo));
        if (!x) { l.push(x = { Campo: y.Campo, Titolo: y.Titolo }); n++; }
        x.Testo = y.Testo || ""; x.Predefinito = !!y.Predefinito;
        if (x.Predefinito) for (const z of l) if (z !== x && z.Campo === x.Campo) z.Predefinito = false;
      }
      salvaTestiTipo(l);
      messaggio("Testi importati: " + nuovi.length + " (" + n + " nuovi).", "ok");
    } }, "Importa testi.json"));
}
