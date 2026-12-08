// Importi, numeri e date nel formato italiano; termini in giorni naturali o lavorativi.
// Stesse regole della versione Windows (Services/Formati.cs).

// "12.500,00", "12500", "12500,5", "12500.50" (un solo punto con 1-2 decimali = separatore decimale)
export function provaImporto(testo) {
  if (testo === null || testo === undefined) return null;
  let s = String(testo).trim().replace(/€/g, "").replace(/euro/gi, "").replace(/[\s ]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

export function importoDa(testo) {
  const v = provaImporto(testo);
  return v === null ? 0 : v;
}

// arrotondamento al centesimo, a metà verso l'esterno (come MidpointRounding.AwayFromZero)
export function r2(x) {
  const s = Math.sign(x);
  return s * Math.round((Math.abs(x) + 1e-9) * 100) / 100;
}

// 12500 -> "12.500,00"
export function importo(valore) {
  const v = r2(valore || 0);
  const neg = v < 0;
  const [int, dec] = Math.abs(v).toFixed(2).split(".");
  const conPunti = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + conPunti + "," + dec;
}

export function provaIntero(testo) {
  const d = provaImporto(testo);
  if (d === null || Math.floor(d) !== d) return null;
  return d;
}

// ----- date (oggetti Date a mezzanotte UTC, così non c'entrano ora legale e fusi) -----

export function giorno(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }

// "27/11/2026", "27.11.2026", "27-11-2026", "2026-11-27", "27/11/26"
export function provaData(testo) {
  if (!testo) return null;
  const t = String(testo).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  let y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(t);
    if (!m) return null;
    d = +m[1]; mo = +m[2]; y = +m[3];
    if (m[3].length === 2) y += y < 50 ? 2000 : 1900;
  }
  const dt = giorno(y, mo, d);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

const due = n => String(n).padStart(2, "0");
export function data(dt) { return `${due(dt.getUTCDate())}/${due(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()}`; }
export function dataFile(dt) { return `${dt.getUTCFullYear()}-${due(dt.getUTCMonth() + 1)}-${due(dt.getUTCDate())}`; }
export function oggi() { const n = new Date(); return giorno(n.getFullYear(), n.getMonth() + 1, n.getDate()); }
export function aggiungiGiorni(dt, n) { return new Date(dt.getTime() + n * 86400000); }
export function differenzaGiorni(a, b) { return Math.round((a.getTime() - b.getTime()) / 86400000); }   // a - b

// "entro N giorni dalla consegna". Lavorativi = esclusi sabati, domeniche e festività nazionali.
export function termine(inizio, giorni, lavorativi) {
  if (!lavorativi) return aggiungiGiorni(inizio, giorni);
  let d = inizio, contati = 0;
  while (contati < giorni) {
    d = aggiungiGiorni(d, 1);
    if (lavorativo(d)) contati++;
  }
  return d;
}

export function lavorativo(d) {
  const w = d.getUTCDay();
  if (w === 0 || w === 6) return false;
  return !festivo(d);
}

export function festivo(d) {
  const fisse = [[1, 1], [1, 6], [4, 25], [5, 1], [6, 2], [8, 15], [11, 1], [12, 8], [12, 25], [12, 26]];
  const m = d.getUTCMonth() + 1, g = d.getUTCDate();
  if (fisse.some(([fm, fg]) => fm === m && fg === g)) return true;
  return d.getTime() === aggiungiGiorni(pasqua(d.getUTCFullYear()), 1).getTime();   // Lunedì dell'Angelo
}

// Meeus/Jones/Butcher
export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), gg = ((h + l - 7 * m + 114) % 31) + 1;
  return giorno(anno, mese, gg);
}

// Testo ancora da compilare: "[___]", "[nome e cognome]", "___"
export function segnaposto(testo) {
  if (!testo || !String(testo).trim()) return true;
  const t = String(testo).trim();
  if (t.startsWith("[") && t.endsWith("]")) return true;
  return /^[_\s.…]+$/.test(t);
}

export function normalizza(testo) {
  return String(testo || "").replace(/[\v\r\n ]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}
