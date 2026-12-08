// Numeri in lettere secondo l'uso italiano negli atti: 12.500,00 -> "dodicimilacinquecento/00"

const UNITA = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove",
  "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici",
  "diciassette", "diciotto", "diciannove"];
const DECINE = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];

export function euro(importo) {
  const v = Math.round(Math.abs(importo) * 100 + 1e-7);
  const interi = Math.floor(v / 100), cent = v % 100;
  return intero(interi) + "/" + String(cent).padStart(2, "0");
}

export function intero(n) {
  if (n < 0) return "meno " + intero(-n);
  if (n === 0) return "zero";
  let s = "";
  const miliardi = Math.floor(n / 1e9); n %= 1e9;
  const milioni = Math.floor(n / 1e6); n %= 1e6;
  const migliaia = Math.floor(n / 1000); n %= 1000;
  if (miliardi > 0) s += miliardi === 1 ? "unmiliardo" : centinaia(miliardi) + "miliardi";
  if (milioni > 0) s += milioni === 1 ? "unmilione" : centinaia(milioni) + "milioni";
  if (migliaia > 0) s += migliaia === 1 ? "mille" : centinaia(migliaia) + "mila";
  if (n > 0) s += centinaia(n);
  return s;
}

function centinaia(n) {
  const c = Math.floor(n / 100), r = n % 100;
  let s = "";
  if (c > 0) s = (c === 1 ? "" : UNITA[c]) + "cento";
  if (r === 0) return s;
  const resto = decine99(r);
  if (s && Math.floor(r / 10) === 8) s = s.slice(0, -1);   // centottanta
  return s + resto;
}

function decine99(n) {
  if (n < 20) return UNITA[n];
  const d = Math.floor(n / 10), u = n % 10;
  let dec = DECINE[d];
  if (u === 0) return dec;
  if (u === 1 || u === 8) dec = dec.slice(0, -1);          // ventuno, ventotto
  return dec + (u === 3 ? "tré" : UNITA[u]);                // ventitré
}
