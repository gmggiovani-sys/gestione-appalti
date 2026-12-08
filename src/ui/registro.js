// Registro degli atti: elenco, modifica e ricreazione, definitivo sì/no, togli dal registro, tabella nel documento.
import { h, svuota, messaggio, conferma, prova } from "./dom.js";
import { stato, salva, defAtto } from "./stato.js";
import * as R from "../core/registro.js";
import * as Doc from "../office/documento.js";

export function mostra(box, vaiAModifica) {
  svuota(box);
  const a = stato.appalto;
  box.appendChild(h("p", { class: "spiega" }, "Atti dell'appalto. Gli atti definitivi (in verde) non si modificano. Un add-in web non vede le cartelle: se elimini un documento, togli anche l'atto dal registro."));
  const elenco = R.ordinati(a);
  if (!elenco.length) box.appendChild(h("p", { class: "tenue" }, "Nessun atto registrato."));
  for (const x of elenco) {
    const nome = R.nomeContrattuale(x.Tipo) || (defAtto(x.Tipo) || {}).Nome || x.Tipo;
    const contr = R.contrattuale(x);
    box.appendChild(h("div", { class: "atto" + (x.Definitivo ? " definitivo" : "") },
      h("div", { class: "atto-testa" }, h("strong", {}, nome + (x.Numero > 0 && !contr ? " n. " + x.Numero : "")), h("span", { class: "tenue" }, x.Data || "")),
      R.sintesi(x) ? h("div", { class: "atto-sintesi" }, R.sintesi(x)) : null,
      h("div", { class: "nota" }, x.File || ""),
      h("div", { class: "barra" },
        !contr && !x.Definitivo ? h("button", { class: "piccolo", onclick: () => vaiAModifica(x.File) }, "Modifica e ricrea…") : null,
        h("button", { class: "piccolo", onclick: () => prova(async () => {
          const nuovo = !x.Definitivo;
          if (!await conferma(nuovo
            ? "Segnare " + nome + " come definitivo?\nDal pannello non si potrà più aggiornare, modificare o togliere dal registro. Per proteggere anche il file, in Word usa File > Informazioni > Proteggi documento > Segna come finale."
            : "Togliere la spunta \"definitivo\" a " + nome + "?")) return;
          x.Definitivo = nuovo; await salva(); mostra(box, vaiAModifica);
        }) }, x.Definitivo ? "✔ Definitivo (togli)" : "Segna definitivo"),
        !x.Definitivo ? h("button", { class: "piccolo pericolo", onclick: () => prova(async () => {
          let domanda = "Togliere dal registro " + nome + (x.Numero > 0 && !contr ? " n. " + x.Numero : "") + "?\nIl documento non viene cancellato: eliminalo tu dalla cartella, se serve.";
          if (x.Tipo === "VS" && a.Atti.some(v => v.Tipo === "VR" && v.Numero === x.Numero)) domanda += "\nAttenzione: c'è il verbale di ripresa collegato a questa sospensione.";
          const dopo = a.Atti.filter(v => v !== x && v.Tipo === x.Tipo && v.Numero > x.Numero);
          if (dopo.length && !contr) domanda += "\nGli atti successivi dello stesso tipo (n. " + dopo.map(v => v.Numero).join(", ") + ") restano con la loro numerazione.";
          if (!await conferma(domanda, "Togli", "Annulla")) return;
          a.Atti.splice(a.Atti.indexOf(x), 1); await salva(); mostra(box, vaiAModifica);
        }) }, "Togli dal registro") : null)));
  }
  const ins = h("button", { onclick: () => prova(async () => {
    const righe = [["Atto", "N.", "Data", "Oggetto / dati", "Documento", "Definitivo"]].concat(elenco.map(x => [
      R.nomeContrattuale(x.Tipo) || (defAtto(x.Tipo) || {}).Nome || x.Tipo, x.Numero > 0 ? String(x.Numero) : "", x.Data || "", R.sintesi(x), x.File || "", x.Definitivo ? "sì" : ""]));
    await Doc.inserisciTabella(righe);
    messaggio("Registro inserito nel documento al punto del cursore.", "ok");
  }, ins) }, "Inserisci il registro nel documento");
  if (elenco.length) box.appendChild(h("div", { class: "barra" }, ins));
}
