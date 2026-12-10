import { getLanguage } from './i18n.ts';
import { englishManual } from './manual-en.ts';
import { tools } from './ui.ts';

export function manualContent() {
  if (getLanguage() === 'en') return englishManual();
  return `<div class="manual"><p class="manual-intro">Dalla prima cartella alla prima sessione. Tutto quello che serve per portare il tuo mondo al tavolo.</p>
  <details open><summary>1. Crea o collega una campagna</summary><div>
    <p>Premi <strong>Nuova campagna</strong>, assegna un nome e scegli un tavolo vuoto con griglia oppure importa le tue immagini. Scegli una destinazione esterna al software: viene creata una sottocartella con <code>maps/</code>, <code>state/</code>, <code>handouts/</code>, <code>effects/</code> e <code>campaign.json</code>. Per un repository appena clonato e vuoto puoi usare direttamente la cartella selezionata: README, licenza e file Git vengono conservati. Una campagna esistente non viene sovrascritta.</p>
    <p>Puoi anche creare nel browser e poi esportare lo ZIP dal menu. <strong>Campagne nel browser</strong> permette di riprendere queste campagne quando passi da una all’altra. Il tavolo vuoto parte già visibile con griglia; le mappe importate partono sotto la nebbia. Il sipario Player è attivo inizialmente, salvo tua scelta.</p>
    <p>Il selettore <strong>IT / EN</strong> in alto cambia la lingua dell’interfaccia e del manuale e ricorda la preferenza. Non traduce nomi e appunti della campagna.</p>
    <p>Le campagne vivono in <strong>repository esterni</strong>. Clona o scarica il repository con il tuo client Git, poi premi <strong>Apri campagna</strong> e indica la cartella sorgente locale.</p>
    <p>Puoi scegliere la singola campagna oppure una cartella che ne contiene diverse: l’app cerca fino a quattro livelli e ti propone l’elenco. Una cartella con immagini nella root o in <code>maps/</code> viene trattata come una campagna/area.</p>
    <p>La sorgente viene ricordata. Dal menu <strong>⋯ → Cambia cartella sorgente</strong> puoi indicarne un’altra. GitRealms non clona né aggiorna repository: Git resta sotto il tuo controllo.</p>
  </div></details>
  <details><summary>2. Prepara la scena</summary><div>
    <p>Per aggiungere immagini a una campagna già aperta, anche partendo dal tavolo vuoto, premi <strong>Carica mappe</strong> sopra la mappa oppure nel catalogo miniature. Scegli un nome e carica la versione <strong>Giorno</strong>, <strong>Notte</strong> o entrambe: serve almeno un’immagine. Le due versioni devono avere le stesse dimensioni. La nuova mappa si apre coperta dalla nebbia, mentre le precedenti restano disponibili. Gli originali vengono copiati nella campagna con nomi univoci e inclusi nei salvataggi e nello ZIP.</p>
    <p>Scegli una mappa dal menu in alto. I file <code>01_taverna_giorno.png</code> e <code>01_taverna_notte.png</code> vengono abbinati; funzionano anche <code>_day</code> e <code>_night</code>. Le due immagini devono avere le stesse dimensioni.</p>
    <p>L’icona accanto al selettore mappa apre un catalogo con <strong>miniature e ricerca</strong>. Da <strong>⋯ → Regola griglia</strong> puoi allineare i quadretti, regolare colore e opacità, oppure nascondere la griglia se è già nell’immagine. Le modifiche restano in anteprima Master fino ad Applica.</p>
    <p><strong>Immagini ai giocatori:</strong> apri Immagini e GIF, scheda Immagini per la TV. I file vengono dalla cartella <code>handouts/</code>; puoi anche aggiungerli dal computer. Seleziona un’anteprima privata e premi Mostra sulla TV. Torna alla mappa TV ripristina la scena senza azzerare nebbia o inquadratura. Mostrare un’immagine apre il sipario; Oscura TV può coprirla di nuovo.</p>
    <p>La rotellina ingrandisce intorno al cursore. Trascina con il tasto destro o con <kbd>Spazio</kbd> premuto per muovere la mappa. <strong>Adatta allo schermo</strong> ripristina la vista.</p>
    <p>Attiva <strong>Oscura TV</strong> prima di preparare una scena: i giocatori vedranno un sipario nero mentre lavori.</p>
  </div></details>
  <details><summary>3. Rivela il mondo e prepara gli incontri</summary><div>
    <p><strong>La visibilità la decidi tu.</strong> Personaggi, nemici e PNG sono statuette fisiche sullo schermo. Le schede delle creature e i segnalini dell’app sono promemoria riservati al Master. Nessun cono visivo o rivelazione automatica della mappa.</p>
    <p>Usa <strong>Rivela nebbia</strong> per scoprire stanze e <strong>Copri nebbia</strong> per richiuderle. Regola il diametro e scegli cerchio o quadrato nella barra sotto la mappa. Il Master vede la nebbia semitrasparente; i giocatori la vedono nera.</p>
    <p><strong>Stanze:</strong> con <kbd>B</kbd> trascina un rettangolo; con <kbd>G</kbd> clicca i vertici e premi Invio o fai doppio clic. Assegna un nome e scegli se rivelare subito. Clicca poi dentro una stanza con Seleziona, o aprila da Elementi, per rivelarla o coprirla con un comando. Backspace corregge un vertice, Esc annulla il disegno. I contorni sono privati.</p>
    <p><strong>Animazioni GIF:</strong> trascina un GIF dal computer sulla mappa oppure apri Immagini e GIF → Animazioni sulla mappa. I file stanno in <code>effects/</code>. Con Seleziona puoi spostarli e ridimensionarli dal quadratino nell’angolo; il pannello rapido permette visibilità, rotazione, modifica ed eliminazione. Le animazioni sono sotto la nebbia e seguono la proiezione della TV. I personaggi restano statuette fisiche.</p>
    <p>Gli strumenti <strong>Porta</strong>, <strong>Creatura</strong>, <strong>Segnalino</strong> e <strong>Pin</strong> aggiungono elementi con un clic. Creature e segnalini restano sempre nella vista Master. I pin e i loro appunti sono sempre privati.</p>
    <p>Clicca una porta per aprirla dopo aver controllato il requisito. Un passaggio segreto resta invisibile finché non viene svelato. Clicca una creatura per togliere o aggiungere PF, consultare le note o registrare il bottino, senza proiettare un doppione della statuetta.</p>
    <p>Con <strong>Seleziona</strong> puoi trascinare gli elementi; un tasto destro senza trascinare apre la modifica o l’eliminazione. Il taccuino supporta <code>## titoli</code>, <code>**grassetto**</code>, <code>*corsivo*</code> e piccoli elenchi.</p>
  </div></details>
  <details><summary>4. Collega la TV e usa gli strumenti da tavolo</summary><div>
    <p>Premi <strong>Apri Schermo Player</strong> e consenti i popup. Se il browser lo permette, la finestra si sposta sul secondo monitor; altrimenti trascinala a mano. Un doppio clic nella finestra Player attiva o disattiva lo schermo intero.</p>
    <p>La TV mostra solo la mappa. <strong>Ruota Vista Player</strong> ruota la TV di 90° senza ruotare il Master. Giorno/notte, nebbia e strumenti di misura si aggiornano subito.</p>
    <p><strong>Inquadratura indipendente:</strong> il lucchetto blocca la TV mentre esplori la vista Master. Il pulsante con lo schermo invia l’inquadratura corrente alla TV. Premi nuovamente il lucchetto per tornare a seguire il Master.</p>
    <p><strong>Statuette e quadretti reali:</strong> da <strong>⋯ → Scala fisica TV</strong> misura con un righello la linea mostrata sulla TV e inserisci i millimetri letti. Scegli poi il lato del quadretto, ad esempio 25 mm. Lavora con la TV a schermo intero e la griglia della mappa già calibrata. Lo zoom Master non cambia la scala fisica; Segui Master la disattiva. Ripeti la misura dopo cambi di monitor, zoom browser o impostazioni display.</p>
    <p><kbd>Shift</kbd> + clic accende un laser per due secondi. Da <strong>⋯ → Calibra griglia</strong> traccia il lato di un quadretto e assegna i metri (default 1,5 m). Il righello misura metri e quadretti; le aree incantesimo possono essere cerchi o coni. Un clic sul loro centro le rimuove.</p>
  </div></details>
  <details><summary>5. Salva, fai commit e riprendi la storia</summary><div>
    <p><strong>Annulla/ripristina:</strong> usa le frecce sopra la mappa o Ctrl/⌘ + Z e Ctrl/⌘ + Shift + Z. Recuperano pennellate, stanze, PF, spostamenti, eliminazioni e altri cambiamenti della mappa. La cronologia resta in memoria per la sessione, fino a 40 operazioni per mappa e un budget PNG di 64 MiB.</p>
    <p>L’autosave parte un secondo dopo l’ultima modifica. <strong>Salva ora</strong> forza il salvataggio: prima di un commit aspetta <strong>Salvato su disco</strong>.</p>
    <p>Troverai <code>campaign.json</code> e <code>state/*_fow.png</code> nella cartella della campagna/area aperta. PF, porte, note e nebbia restano lì anche dopo mesi o un nuovo checkout Git. Non cambiare le dimensioni originali delle mappe già giocate.</p>
    <p>Alla riapertura l’app ripristina una copia nel browser. Per caricare le modifiche di Git e riattivare le scritture usa <strong>⋯ → Ricollega cartella campagna</strong> oppure apri di nuovo la campagna dalla sorgente. Se hai modifiche solo nel browser, esportale prima di ricollegare una cartella cambiata sul disco.</p>
    <p>Immagini e GIF importate vengono conservate come file originali in <code>handouts/</code> ed <code>effects/</code>. Lo ZIP completo include le immagini della galleria e le GIF usate dalle mappe. Una presentazione viene ripristinata se ricarichi il Player, ma termina se riavvii il Master. Con molte GIF grandi, limita quelle visibili insieme per mantenere fluida la TV.</p>
    <p>Se leggi <strong>Salvato nel browser</strong>, stai usando una copia locale, la demo o un browser senza accesso diretto. Usa <strong>⋯ → Esporta campagna completa (.zip)</strong> per conservare anche la nebbia. L’esportazione solo JSON contiene i metadati.</p>
    <p>In caso di errore non compare la conferma su disco: ripristina il permesso o lo spazio disponibile e premi Salva ora. I file JSON e PNG non sono una singola transazione atomica: attendi il completamento prima di chiudere.</p>
  </div></details>
  <details><summary>6. Installa e gioca offline</summary><div>
    <p>Apri una volta la build di produzione, poi scegli <strong>Installa GitRealms</strong> nel menu di Chrome, Edge o Brave. L’interfaccia, questo manuale e l’ultima campagna caricata funzionano senza rete.</p>
    <p>Usa sempre lo stesso indirizzo del server locale. La copia del browser può essere rimossa cancellando i dati del sito: il tuo archivio permanente è il repository campagna o uno ZIP esportato.</p>
  </div></details>
  <details><summary>Scorciatoie da tenere a portata di mano</summary><div class="help-grid">${tools.map((t) => `<span><kbd>${t.key}</kbd>${t.name}</span>`).join('')}<span><kbd>F</kbd>Adatta allo schermo</span><span><kbd>Ctrl/⌘ Z</kbd>Annulla modifica</span><span><kbd>Ctrl/⌘ Shift Z</kbd>Ripristina modifica</span><span><kbd>Ctrl/⌘ S</kbd>Salva ora</span><span><kbd>Esc</kbd>Chiudi / cancella righello</span></div></details>
  </div>`;
}
