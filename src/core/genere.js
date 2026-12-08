// Genere grammaticale di una persona, per articoli e concordanze nei documenti
// ("il sottoscritto" / "la sottoscritta", "iscritto" / "iscritta"…).
// La scelta esplicita (M/F) prevale; altrimenti si deduce dal titolo (Dott.ssa…) e dal nome di battesimo.

export const FORME = [
  ["genere", "M", "F"],
  ["il", "il", "la"],
  ["Il", "Il", "La"],
  ["del", "del", "della"],
  ["al", "al", "alla"],
  ["dal", "dal", "dalla"],
  ["un", "un", "una"],
  ["o", "o", "a"],
  ["il_sottoscritto", "il sottoscritto", "la sottoscritta"],
  ["Il_sottoscritto", "Il sottoscritto", "La sottoscritta"],
  ["sottoscritto", "sottoscritto", "sottoscritta"],
  ["iscritto", "iscritto", "iscritta"],
  ["nato", "nato", "nata"],
  ["incaricato", "incaricato", "incaricata"],
];

export function valori(femminile) {
  const d = {};
  for (const [k, m, f] of FORME) d[k] = femminile ? f : m;
  return d;
}

const insieme = arr => new Set(arr.map(x => x.toLowerCase()));

const MASCHILI_IN_A = insieme(["Andrea", "Luca", "Nicola", "Mattia", "Elia", "Enea", "Tobia", "Gianluca", "Battista",
  "Giosuè", "Bonaventura", "Evangelista", "Leonida", "Geremia", "Isaia", "Zaccaria", "Mosè", "Gianmaria", "Pieromaria",
  "Barnaba", "Saba", "Misha", "Sasha", "Nikita", "Ilya", "Joshua"]);

const FEMMINILI_NON_IN_A = insieme(["Beatrice", "Alice", "Adele", "Irene", "Agnese", "Ester", "Esther", "Rachele",
  "Matilde", "Clotilde", "Carmen", "Noemi", "Nicole", "Ines", "Miriam", "Ingrid", "Dolores", "Geltrude", "Penelope",
  "Selene", "Iris", "Isabel", "Abigail", "Elisabeth", "Desirée", "Desiree", "Chloe", "Zoe", "Zoé", "Nives", "Ivonne",
  "Yvonne", "Margot", "Ruth", "Judith", "Consuelo", "Mercedes", "Annamarie", "Marie", "Anne", "Sophie", "Danielle",
  "Michelle", "Rachel", "Sarah", "Deborah", "Lorraine", "Jasmine", "Lucie", "Céline", "Celine", "Rose", "Grace",
  "Ellen", "Helen", "Karin", "Kristin", "Dagmar", "Gudrun", "Inès"]);

const PREFISSI_MASCHILI = insieme(["Gian", "Pier", "Gianni", "Giovan", "Gianpaolo"]);

export function femminile(scelta, titolo, nome) {
  const s = String(scelta || "").trim().toUpperCase();
  if (s.startsWith("F")) return true;
  if (s.startsWith("M")) return false;
  const t = String(titolo || "").trim().toLowerCase();
  if (t.includes("ssa") || t.includes("sig.ra") || t.includes("signora")) return true;
  const primo = primoNome(nome).toLowerCase();
  if (!primo) return false;
  if (PREFISSI_MASCHILI.has(primo) || MASCHILI_IN_A.has(primo)) return false;
  if (FEMMINILI_NON_IN_A.has(primo)) return true;
  return primo.endsWith("a");
}

// Primo nome di battesimo, saltando i titoli scritti nel nome ("Arch. Maria Rossi" -> "Maria")
function primoNome(nome) {
  for (const parola of String(nome || "").split(/[\s,]+/)) {
    if (!parola || parola.endsWith(".")) continue;
    return parola.replace(/^['"]+|['"]+$/g, "");
  }
  return "";
}
