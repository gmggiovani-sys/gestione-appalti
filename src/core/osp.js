// Occupazione di suolo pubblico per fasi: ogni fase ha periodo ed elementi (ponteggio, area di cantiere…).
// Nei dati dell'atto le fasi sono campi semplici: OSPF1_descr, OSPF1_dal, OSPF1_al, OSPF1E1_tipo, OSPF1E1_lung…
import { provaImporto, provaIntero, provaData, importo, data, differenzaGiorni, r2 } from "./formati.js";

export const NUMERO = "OSP_fasi_numero";

export function mqElemento(e) {
  const l = provaImporto(e.Lunghezza), w = provaImporto(e.Larghezza);
  return l !== null && w !== null ? r2(l * w) : null;
}
export function giorniFase(f) {
  const d = provaData(f.Dal), a = provaData(f.Al);
  return d && a && a >= d ? differenzaGiorni(a, d) + 1 : null;
}
export const mqFase = f => r2(f.Elementi.reduce((s, e) => s + (mqElemento(e) || 0), 0));
export const mqGiorniFase = f => r2(mqFase(f) * (giorniFase(f) || 0));
export const periodo = f => (!f.Dal && !f.Al) ? "" : "dal " + f.Dal + " al " + f.Al;

export function leggi(d) {
  const g = k => (d[k] ?? "").toString().trim();
  const fasi = [];
  const n = provaIntero(g(NUMERO));
  if (n && n > 0) {
    for (let f = 1; f <= n; f++) {
      const p = "OSPF" + f;
      const fase = { Descrizione: g(p + "_descr"), Dal: g(p + "_dal"), Al: g(p + "_al"), Elementi: [] };
      const ne = provaIntero(g(p + "_elementi")) || 0;
      for (let e = 1; e <= ne; e++) {
        const q = p + "E" + e + "_";
        fase.Elementi.push({ Tipo: g(q + "tipo"), Lunghezza: g(q + "lung"), Larghezza: g(q + "larg") });
      }
      fasi.push(fase);
    }
    return fasi;
  }
  // relazioni create prima delle fasi: una sola fase con le tre righe
  const vecchia = { Descrizione: "", Dal: g("OSP_dal"), Al: g("OSP_al"), Elementi: [] };
  for (let r = 1; r <= 3; r++) {
    const q = "OSP" + r + "_";
    if (!g(q + "tipo") || g(q + "tipo") === "–") continue;
    vecchia.Elementi.push({ Tipo: g(q + "tipo"), Lunghezza: g(q + "lung"), Larghezza: g(q + "larg") });
  }
  if (vecchia.Dal || vecchia.Elementi.length) fasi.push(vecchia);
  return fasi;
}

export function scrivi(fasi, d) {
  for (const k of Object.keys(d)) if (k.startsWith("OSPF")) delete d[k];
  d[NUMERO] = String(fasi.length);
  fasi.forEach((fase, i) => {
    const p = "OSPF" + (i + 1);
    d[p + "_descr"] = fase.Descrizione || "";
    d[p + "_dal"] = fase.Dal || "";
    d[p + "_al"] = fase.Al || "";
    d[p + "_elementi"] = String(fase.Elementi.length);
    fase.Elementi.forEach((e, j) => {
      const q = p + "E" + (j + 1) + "_";
      d[q + "tipo"] = e.Tipo || ""; d[q + "lung"] = e.Lunghezza || ""; d[q + "larg"] = e.Larghezza || "";
    });
  });
}

export function calcola(d) {
  const fasi = leggi(d);
  fasi.forEach((f, i) => {
    const p = "OSPF" + (i + 1);
    const g = giorniFase(f);
    d[p + "_giorni"] = g === null ? "" : String(g);
    d[p + "_mq"] = importo(mqFase(f));
    d[p + "_mqgg"] = importo(mqGiorniFase(f));
  });
  const date = [];
  for (const f of fasi) for (const t of [f.Dal, f.Al]) { const x = provaData(t); if (x) date.push(x); }
  if (date.length) {
    const dal = new Date(Math.min(...date)), al = new Date(Math.max(...date));
    d.OSP_dal = data(dal); d.OSP_al = data(al);
    d.OSP_giorni = String(differenzaGiorni(al, dal) + 1);
  } else { d.OSP_dal = ""; d.OSP_al = ""; d.OSP_giorni = ""; }
  d.OSP_fasi_n = String(fasi.length);
  d.OSP_giorni_fasi = String(fasi.reduce((s, f) => s + (giorniFase(f) || 0), 0));
  d.OSP_mq_max = importo(fasi.length ? Math.max(...fasi.map(mqFase)) : 0);
  d.OSP_totale_mq = d.OSP_mq_max;
  const tot = fasi.reduce((s, f) => s + mqGiorniFase(f), 0);
  d.OSP_mq_giorni = importo(tot);
  d.OSP_mq_tabella = superficieFasi(fasi);
  const t = provaImporto(d.OSP_tariffa || "");
  d.OSP_canone = t && t > 0 ? importo(r2(tot * t)) : "";
  d.OSP_fasi = fasi.length <= 1
    ? "L'occupazione avviene in un'unica fase."
    : "L'occupazione si svolge in " + fasi.length + " fasi successive, con superfici e durate diverse, come riportato nella tabella seguente.";
}

// superficie nella riga "Occupazione complessiva": uguale in tutte le fasi, oppure "da … a …"
function superficieFasi(fasi) {
  if (!fasi.length) return "";
  const mq = fasi.map(mqFase), min = Math.min(...mq), max = Math.max(...mq);
  return min === max ? importo(max) : "da " + importo(min) + " a " + importo(max);
}

export function riepilogo(d) {
  const fasi = leggi(d);
  const g = k => d[k] || "";
  let s = (g("OSP_luogo") ? g("OSP_luogo") + ", " : "") + "dal " + g("OSP_dal") + " al " + g("OSP_al");
  s += fasi.length > 1 ? ", " + fasi.length + " fasi, " + superficieFasi(fasi) + " mq" : ", " + g("OSP_totale_mq") + " mq";
  return s;
}
