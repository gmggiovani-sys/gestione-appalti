// Professionisti dell'appalto e ruoli: un professionista può avere più ruoli.
import { h, svuota, messaggio, conferma, scegli } from "./dom.js";
import { stato, salvaPresto, rubrica, salvaRubrica } from "./stato.js";
import * as A from "../core/appalto.js";
import * as P from "../core/professionisti.js";
import * as Rubrica from "../core/rubrica.js";
import * as Genere from "../core/genere.js";

export function sezioneProfessionisti() {
  const a = stato.appalto;
  const box = h("div", { class: "professionisti" });
  const cambiato = () => { P.applica(a); salvaPresto(); };

  function ruoli() {
    const g = n => A.get(a, n);
    return h("div", { class: "campi ruoli" },
      h("p", { class: "spiega" }, "Scegli chi ricopre ogni ruolo. I dati del professionista finiscono nei documenti con il ruolo (Direttore dei lavori, Coordinatore…)."),
      ...P.RUOLI.map(r => {
        const id = P.assegnato(a, r.Codice);
        const sel = h("select", { onchange: e => { A.imposta(a.Ruoli, r.Codice, e.target.value); a.Ruoli = a.Ruoli.filter(x => x.Testo); cambiato(); disegna(); } },
          h("option", { value: "" }, r.Riserva ? "(come il Direttore dei lavori)" : "(nessuno)"),
          r.AncheCommittente ? h("option", { value: P.ID_COMMITTENTE, selected: id === P.ID_COMMITTENTE }, P.nomeCommittente(g)) : null,
          ...a.Professionisti.map(p => h("option", { value: p.Id, selected: id === p.Id }, P.nomeCompleto(p) || "(senza nome)")));
        return h("label", { class: "campo" }, h("span", { class: "etichetta" }, r.Nome), sel, r.Nota ? h("span", { class: "nota" }, r.Nota) : null);
      }));
  }

  function scheda(p) {
    const ruoliP = P.ruoliDi(a, p).map(r => r.Codice).join(", ");
    const testa = h("span", {}, P.nomeCompleto(p) || "(senza nome)", ruoliP ? h("span", { class: "tenue" }, " – " + ruoliP) : null);
    const genere = h("span", { class: "nota" });
    const aggiornaGenere = () => {
      const f = Genere.femminile(P.pGet(p, "Genere"), P.pGet(p, "Titolo"), P.pGet(p, "Nome"));
      genere.textContent = "Nei documenti: " + (f ? "la sottoscritta, iscritta, della…" : "il sottoscritto, iscritto, del…") + (P.pGet(p, "Genere") ? "" : " (dal nome)");
    };
    const campi = P.CAMPI.map(([k, et]) => {
      if (k === "Genere") {
        const sel = h("select", { onchange: e => { P.pSet(p, k, e.target.value); aggiornaGenere(); cambiato(); } },
          h("option", { value: "", selected: !P.pGet(p, k) }, "Automatico (dal nome)"),
          h("option", { value: "M", selected: P.pGet(p, k) === "M" }, "Maschile"),
          h("option", { value: "F", selected: P.pGet(p, k) === "F" }, "Femminile"));
        return h("label", { class: "campo" }, h("span", { class: "etichetta" }, et), sel, genere);
      }
      const i = h("input", { type: "text", value: P.pGet(p, k) });
      i.addEventListener("input", () => {
        P.pSet(p, k, i.value.trim());
        if (k === "Titolo" || k === "Nome") { testa.firstChild.textContent = P.nomeCompleto(p) || "(senza nome)"; aggiornaGenere(); }
        cambiato();
      });
      return h("label", { class: "campo" }, h("span", { class: "etichetta" }, et), i);
    });
    aggiornaGenere();
    return h("details", { class: "voce" },
      h("summary", {}, testa),
      h("div", { class: "campi" }, ...campi,
        h("div", { class: "barra" },
          h("button", { class: "piccolo", onclick: () => {
            const r = rubrica(); const nuovo = Rubrica.registraProfessionista(r, p);
            if (nuovo === null) { messaggio("Manca il nome del professionista.", "avviso"); return; }
            salvaRubrica(r); messaggio("Professionista " + (nuovo ? "aggiunto alla" : "aggiornato nella") + " rubrica.", "ok");
          } }, "Salva in rubrica"),
          h("button", { class: "piccolo pericolo", onclick: async () => {
            const rr = P.ruoliDi(a, p);
            if (!await conferma("Togliere " + (P.nomeCompleto(p) || "il professionista") + " dall'appalto?" + (rr.length ? "\nPerde i ruoli: " + rr.map(r => r.Nome).join(", ") + "." : ""))) return;
            a.Professionisti = a.Professionisti.filter(x => x !== p);
            a.Ruoli = a.Ruoli.filter(x => x.Testo !== p.Id);
            cambiato(); disegna();
          } }, "Rimuovi"))));
  }

  function disegna() {
    svuota(box);
    box.appendChild(ruoli());
    box.appendChild(h("h3", {}, "Professionisti dell'appalto"));
    for (const p of a.Professionisti) box.appendChild(scheda(p));
    box.appendChild(h("div", { class: "barra" },
      h("button", { onclick: () => { const p = P.nuovoProfessionista(); a.Professionisti.push(p); cambiato(); disegna(); box.querySelector("details.voce:last-of-type")?.setAttribute("open", ""); } }, "Nuovo professionista"),
      h("button", { onclick: async () => {
        const r = Rubrica.diTipo(rubrica(), Rubrica.PROFESSIONISTA);
        if (!r.length) { messaggio("Nella rubrica non ci sono professionisti.", "avviso"); return; }
        const i = await scegli("Professionista dalla rubrica", r.map(x => x.Nome));
        if (i < 0) return;
        const p = Rubrica.aProfessionista(r[i]);
        if (a.Professionisti.some(x => P.nomeCompleto(x).toLowerCase() === P.nomeCompleto(p).toLowerCase())) { messaggio(P.nomeCompleto(p) + " è già nell'appalto.", "avviso"); return; }
        a.Professionisti.push(p); cambiato(); disegna();
      } }, "Dalla rubrica…")));
  }
  disegna();
  return box;
}
