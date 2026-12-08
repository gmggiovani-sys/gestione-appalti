# Gestione Appalti – add-in per Word (Mac, Windows, Word sul web)

Versione "Office Add-in" di Gestione Appalti. Funziona in Word per Mac, Word per Windows e Word sul web.
I file del programma e i modelli vuoti stanno su GitHub Pages; i dati degli appalti restano nei documenti
e sul computer e non passano da lì.

Contiene: **Scheda appalto** (anagrafiche, immobile, importi e pagamenti, tempi e penali, voci del Capo III,
professionisti e ruoli), **Contratto e Capitolato**, **Nuovo atto** (ordine di servizio, verbali di consegna,
sospensione e ripresa, SAL, certificati di ultimazione e di regolare esecuzione, relazione OSP per fasi),
**Registro degli atti**, **Controlla coerenza** e **Rubrica**, come la versione Windows.

## 1. Pubblicare su GitHub Pages

Il sito è `https://gmggiovani-sys.github.io/gestione-appalti/` (repository `gmggiovani-sys/gestione-appalti`,
pubblico; gli indirizzi sono già nel manifest).

- **Creare il repository**: su GitHub, **New repository** → nome `gestione-appalti`, **Public**, Create.
- **Caricare i file**: nel repository, **Add file → Upload files**, trascina il contenuto di questa cartella
  (non la cartella stessa: devono vedersi `manifest.xml`, `taskpane.html`, le cartelle `src`, `modelli`, `lib`,
  `assets`…) e **Commit changes**. I file con lo stesso nome si sostituiscono.
- **Pubblicazione**: Settings → Pages → Deploy from a branch → main, / (root) → Save. Dopo un caricamento il sito
  si aggiorna in 1–2 minuti.
- **Prova**: `https://gmggiovani-sys.github.io/gestione-appalti/taskpane.html` deve aprirsi nel browser
  (senza Word mostra solo l'aspetto del pannello, è normale).

## 2. Installare in Word per Mac

Serve Word di Microsoft 365 aggiornato.

1. Chiudi Word.
2. Nel Finder: **Vai → Vai alla cartella…** e incolla `~/Library/Containers/com.microsoft.Word/Data/Documents/`
3. Se non c'è, crea la cartella `wef`; copia lì dentro `manifest.xml`.
4. Apri Word e un documento: **Home → Componenti aggiuntivi** (o **Inserisci → Componenti aggiuntivi →
   I miei componenti aggiuntivi**) e scegli **Gestione Appalti**. Compare la scheda **Gestione Appalti**.

Se usi già Relazioni Scientifiche, il manifest va nella stessa cartella `wef`, accanto all'altro.

## 3. Installare in Word per Windows (facoltativo)

Su Windows c'è già la versione completa (VSTO). Se vuoi provare anche questa:

1. Metti `manifest.xml` in una cartella condivisa, ad esempio `\\DESKTOP-4H670LG\Install\GestioneAppaltiWeb`.
2. Word → **File → Opzioni → Centro protezione → Impostazioni Centro protezione → Cataloghi componenti
   aggiuntivi attendibili**: aggiungi il percorso della cartella, spunta **Mostra nel menu**, OK.
3. Riavvia Word: **Home → Componenti aggiuntivi → Altri componenti aggiuntivi → CARTELLA CONDIVISA**.

Con entrambe le versioni installate vedrai due schede con lo stesso nome.

## Come si lavora

- **Nuovo appalto**: apri un documento vuoto, **Scheda Appalto → Crea l'appalto in questo documento**, poi salva il
  documento nella cartella dell'appalto (ad esempio `Scheda appalto 2026-07.docx`).
- **I dati stanno nei documenti**: scheda, voci, professionisti e registro si salvano in una parte nascosta del
  documento aperto (si conserva quando salvi il file) e su questo computer. Ogni documento creato dall'add-in
  (Contratto, verbali, SAL…) porta con sé i dati dell'appalto: aprendolo, il pannello li ritrova e, se su questo
  computer c'è una versione più recente, usa quella.
- **Documenti nuovi**: Contratto, Capitolato e atti si aprono in Word come documenti nuovi; salvali tu nella
  cartella dell'appalto con il nome che il pannello suggerisce (es. `04 Verbali/Verbale consegna - 2026-12-08.docx`).
  Un add-in web non può scrivere da solo nelle cartelle del computer.
- **Capitolato**: all'apertura Word chiede se aggiornare i campi: rispondi **Sì**, così il sommario riporta i
  nuovi articoli del Capo III.
- **Aggiorna con i dati della scheda** (pannello Contratto e Capitolato): riscrive le caselle del documento aperto.
- **Altri computer**: i documenti portano i dati con sé; la rubrica e l'archivio delle voci sono su ciascun computer
  (Rubrica → Esporta / Importa).
- **Versione Windows**: *Contratto e Capitolato → Esporta appalto.json* produce un file che la versione Windows
  legge (mettilo nella cartella dell'appalto); *Importa…* legge l'`appalto.json` della versione Windows.

## Aggiornamenti

- Se cambiano i file del programma (`.js`, `.html`, `.css`) o i modelli: basta ricaricarli su GitHub
  (Add file → Upload files). Word può tenere in memoria la versione precedente per un po'; chiudere e riaprire il
  pannello di solito basta. Su Mac, se resta la vecchia: chiudi Word e svuota
  `~/Library/Containers/com.microsoft.Word/Data/Library/Caches/`.
- Se cambia `manifest.xml` (nuovi pulsanti nella scheda): ricopialo nella cartella `wef` e riavvia Word.
- I modelli sono nella cartella `modelli`: per cambiarli, modifica il `.docx` in Word e ricaricalo con lo stesso nome.

## Differenze rispetto alla versione Windows (VSTO)

- I documenti nuovi si salvano a mano (l'add-in non vede le cartelle); per la stessa ragione il registro non si
  accorge da solo dei documenti eliminati: si toglie l'atto con **Togli dal registro**.
- "Definitivo" blocca le modifiche dal pannello; per rendere il file di sola lettura usa in Word
  **File → Informazioni → Proteggi documento → Segna come finale**.
- "Modifica e ricrea" apre un documento nuovo: salvalo al posto del vecchio.
- "Aggiorna con i dati della scheda" non riscrive il Capo III del Capitolato: se cambiano le voci, ricrea il Capitolato.
- Il controllo di coerenza guarda i dati e il documento aperto, non tutti i file della cartella.

## File

| File | A cosa serve |
|---|---|
| `manifest.xml` | descrive l'add-in a Word: scheda, pulsanti, indirizzi |
| `taskpane.html`, `taskpane.css` | il pannello laterale |
| `commands.html` | richiesto da Word per i pulsanti della scheda |
| `src/app.js` | avvio del pannello e scelta dello strumento |
| `src/ui/` | pannelli: scheda, voci, professionisti, documenti, atti, registro, controlli, rubrica |
| `src/core/` | regole senza Word: formati, numeri in lettere, genere, calcoli, OSP, registro, rubrica |
| `src/docx/` | compilazione dei modelli (caselle, Condominio SI/NO, Capo III, tabelle OSP, dati nel documento) |
| `src/office/documento.js` | collegamento con Word (dati nel documento, documenti nuovi, aggiornamento caselle) |
| `modelli/` | modelli Word vuoti e cataloghi `campi.json`, `atti.json`, `voci.json` |
| `lib/jszip.min.js` | JSZip 3.10 (licenza MIT) per leggere e scrivere i `.docx` |
| `index.html` | pagina di presentazione del sito |
| `assets/` | icone |
