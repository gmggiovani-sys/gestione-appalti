// Piccoli aiuti per costruire il pannello senza librerie.

export const $ = id => document.getElementById(id);

// h("div", { class: "x", onclick: fn }, figli…)
export function h(tag, props, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "value") e.value = v;
    else if (k === "checked") e.checked = !!v;
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const f of figli.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    e.appendChild(typeof f === "string" || typeof f === "number" ? document.createTextNode(String(f)) : f);
  }
  return e;
}

export function svuota(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }

// messaggio in cima al pannello (errore = rosso)
export function messaggio(testo, tipo = "") {
  const m = $("messaggio");
  m.hidden = !testo;
  m.textContent = testo || "";
  m.className = "messaggio " + tipo;
  if (testo) m.scrollIntoView({ block: "nearest" });
}

// Domanda nel pannello (alert e confirm non funzionano negli add-in di Office).
// chiedi("Testo", ["Sì", "No"]) -> Promise con l'indice del pulsante scelto (o -1 se si chiude)
export function chiedi(testo, pulsanti = ["OK"], opz = {}) {
  return new Promise(ok => {
    const velo = h("div", { class: "velo" });
    const chiudi = i => { velo.remove(); ok(i); };
    const box = h("div", { class: "dialogo", role: "dialog", "aria-modal": "true" },
      h("div", { class: "dialogo-testo" }, ...String(testo).split("\n").map(r => h("p", {}, r))),
      opz.contenuto || null,
      h("div", { class: "dialogo-pulsanti" }, ...pulsanti.map((p, i) =>
        h("button", { class: i === 0 ? "primario" : "", onclick: () => chiudi(i) }, p))));
    velo.appendChild(box);
    velo.addEventListener("keydown", e => { if (e.key === "Escape") chiudi(-1); });
    document.body.appendChild(velo);
    const b = box.querySelector("button");
    if (b) b.focus();
  });
}

export async function conferma(testo, si = "Sì", no = "No") {
  return (await chiedi(testo, [si, no])) === 0;
}

// esegue un'operazione mostrando gli errori nel pannello
export async function prova(lavoro, occupato) {
  if (occupato) occupato.disabled = true;
  try { return await lavoro(); }
  catch (e) {
    console.error(e);
    messaggio("Operazione non riuscita: " + (e && e.message ? e.message : e), "errore");
    return undefined;
  } finally { if (occupato) occupato.disabled = false; }
}

// scarica un file (dove il browser di Word lo permette) e lo propone anche da copiare
export function scarica(nome, testo, tipo = "application/json") {
  try {
    const url = URL.createObjectURL(new Blob([testo], { type: tipo }));
    const a = h("a", { href: url, download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (e) { /* si usa la casella da copiare */ }
}

export function leggiFile(accetta) {
  return new Promise((ok, ko) => {
    const i = h("input", { type: "file", accept: accetta, style: "display:none" });
    i.addEventListener("change", () => {
      const f = i.files && i.files[0];
      i.remove();
      if (!f) return ok(null);
      const r = new FileReader();
      r.onload = () => ok({ nome: f.name, dati: r.result });
      r.onerror = () => ko(r.error);
      if (/\.(docx|zip)$/i.test(f.name)) r.readAsArrayBuffer(f); else r.readAsText(f, "utf-8");
    });
    document.body.appendChild(i);
    i.click();
  });
}

// scelta da un elenco con ricerca: restituisce l'indice o -1
export async function scegli(titolo, voci) {
  const cerca = h("input", { type: "search", placeholder: "Cerca…" });
  const lista = h("select", { size: Math.min(10, Math.max(4, voci.length)), class: "lista" });
  const riempi = () => {
    svuota(lista);
    const q = cerca.value.trim().toLowerCase();
    voci.forEach((v, i) => { if (!q || v.toLowerCase().includes(q)) lista.appendChild(h("option", { value: i }, v)); });
    if (lista.options.length) lista.selectedIndex = 0;
  };
  cerca.addEventListener("input", riempi);
  riempi();
  const contenuto = h("div", { class: "campi" }, cerca, lista);
  lista.addEventListener("dblclick", () => contenuto.closest(".dialogo").querySelector("button.primario").click());
  const scelta = await chiedi(titolo, ["Scegli", "Annulla"], { contenuto });
  if (scelta !== 0 || lista.selectedIndex < 0) return -1;
  return Number(lista.value);
}

