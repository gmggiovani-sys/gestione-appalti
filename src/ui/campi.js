// Controllo di input per un campo del catalogo (testo, testo lungo, importo, data, scelta, calcolato).
import { h } from "./dom.js";
import { controllaCampo } from "../core/registro.js";

const SEGNAPOSTO = { data: "gg/mm/aaaa", importo: "12.500,00", percentuale: "es. 10", giorni: "giorni", numero: "" };

// def: { Nome, Etichetta, Tipo, Opzioni, Nota }; valore; onCambio(v); opz: { solaLettura, valoreCalcolato }
export function campo(def, valore, onCambio, opz = {}) {
  const id = "c_" + def.Nome + "_" + Math.random().toString(36).slice(2, 7);
  const calcolato = def.Tipo === "calcolato" || opz.solaLettura;
  let input, elenco = null;
  const fissa = ["Condominio", "Pagamento", "Amm_genere", "App_LR_genere", "Durata_tipo"].includes(def.Nome);
  if (def.Tipo === "scelta" && !calcolato && !fissa) {
    // scelta con testo libero: proposte da un elenco (come la casella combinata della versione Windows)
    elenco = h("datalist", { id: id + "_l" }, ...(def.Opzioni || []).map(o => h("option", { value: o })));
    input = h("input", { id, type: "text", value: valore || "", list: id + "_l", placeholder: "scegli o scrivi" });
  } else if (def.Tipo === "scelta" && !calcolato) {
    input = h("select", { id },
      h("option", { value: "" }, def.Nome === "Condominio" ? "—" : "(vuoto)"),
      ...(def.Opzioni || []).map(o => h("option", { value: o, selected: o === valore }, o)));
    if (valore && !(def.Opzioni || []).includes(valore)) input.appendChild(h("option", { value: valore, selected: true }, valore));
  } else if (def.Tipo === "testo_lungo" && !calcolato) {
    input = h("textarea", { id, rows: 3 });
    input.value = valore || "";
  } else {
    input = h("input", { id, type: "text", value: valore || "", placeholder: calcolato ? "si calcola" : (SEGNAPOSTO[def.Tipo] || ""),
      readonly: calcolato, inputmode: ["importo", "percentuale", "giorni", "numero"].includes(def.Tipo) ? "decimal" : null });
  }
  if (calcolato) input.classList.add("calcolato");
  const errore = h("div", { class: "errore-campo", hidden: true });
  const verifica = () => {
    const e = calcolato ? "" : controllaCampo(def, input.value);
    errore.hidden = !e; errore.textContent = e;
    input.classList.toggle("sbagliato", !!e);
  };
  if (!calcolato) input.addEventListener(input.tagName === "SELECT" ? "change" : "input", () => { verifica(); onCambio && onCambio(input.value.trim() === "" ? "" : input.value); });
  if (!calcolato && input.tagName !== "SELECT") input.addEventListener("blur", () => {
    // normalizza le date e gli importi scritti in altri modi
    const v = input.value.trim();
    if (v !== input.value) { input.value = v; onCambio && onCambio(v); }
  });
  verifica();
  const blocco = h("label", { class: "campo", for: id, "data-nome": def.Nome },
    h("span", { class: "etichetta" }, def.Etichetta || def.Nome),
    input, elenco,
    def.Nota ? h("span", { class: "nota" }, def.Nota) : null,
    errore);
  blocco.imposta = v => { if (document.activeElement !== input) input.value = v || ""; };
  blocco.input = input;
  return blocco;
}
