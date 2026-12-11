// Crea un documento nuovo da un modello: compila il .docx, ci mette i dati dell'appalto e lo apre in Word.
import { stato, modello, campiVuoti } from "./stato.js";
import * as A from "../core/appalto.js";
import * as Calcoli from "../core/calcoli.js";
import * as P from "../core/professionisti.js";
import { compila, descriviEsito } from "../docx/compila.js";
import * as Doc from "../office/documento.js";

// valori per i documenti: scheda calcolata e, per un atto, i suoi dati
export function valoriPer(a, atto) {
  P.applica(a);
  const v = Object.assign(campiVuoti(), Calcoli.scheda(A.valori(a), a.Atti, a.Voci, a.Allegati));
  if (atto) for (const d of atto.Dati) v[d.Nome] = d.Testo ?? "";
  return v;
}

/**
 * @param {object} o { modello, valori, voci, fasi, aggiornaCampi, documento, atto: {Tipo, Numero} }
 * @returns {Promise<string>} esito da mostrare
 */
export async function creaDocumento(o) {
  const buf = await modello(o.modello);
  const r = await compila(buf, {
    valori: o.valori, voci: o.voci || null, fasi: o.fasi || null, aggiornaCampi: !!o.aggiornaCampi,
    dati: { appalto: stato.appalto, documento: o.documento || "", atto: o.atto || null },
  });
  if (stato.inWord) await Doc.apriNuovoDocumento(r.base64);
  return descriviEsito(r.esito);
}
