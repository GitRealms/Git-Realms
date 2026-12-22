# GitRealms

[English documentation](README.en.md)

[![Licenza MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

La plancia locale del Game Master: una PWA per giocare in presenza con lo schermo del Master e una TV o un proiettore per i giocatori. Interfaccia e manuale in italiano e inglese, TypeScript strict, Vite, Tailwind CSS 4 ed ESLint. Nessuna dipendenza runtime, account, CDN o servizio remoto.

## Avvio

Richiede Node.js **22.18+ oppure 24+**, npm e Chrome, Edge o Brave aggiornato.

```sh
npm install
npm run dev
```

Apri **http://localhost:5173** e scegli la cartella sorgente delle tue campagne. Questo repository contiene solo il software: campagne e aree restano nei loro repository esterni. Puoi provare gli strumenti con la demo facoltativa, che include una mappa originale giorno/notte e dati di esempio e salva solo nel browser.

La demo usa le **rovine di Valdombra**, la stessa mappa mista giorno/notte mostrata sul sito: cortile all’aperto, dungeon e caverne, porte orientate, passaggi segreti, una porta con trappola e aree già esplorate. È una campagna ordinaria in `public/assets/demo/`, con JSON, mappe originali e PNG della nebbia. Non contiene dati di campagne personali. Per ripartire dalla versione aggiornata usa **⋯ → Riapri campagna dimostrativa**; le copie già salvate nel browser non vengono sostituite automaticamente.

### Prima sessione guidata

Per un primo giro completo scegli **Prima sessione guidata** nella schermata iniziale oppure nel menu **Campagna**. Carica lo scenario originale **La lanterna di Brumavia**: una mappa, una porta, un goblin collegato allo snapshot del database, appunti privati del DM e un handout. Apri gli elementi della mappa, controlla il goblin dalla finestra Master, apri la finestra Player e mostra il materiale del tabellone soltanto con **Mostra ai giocatori**. Il goblin resta riservato finché non decidi esplicitamente cosa condividere.

La sessione dura circa 15–20 minuti e non usa né modifica le campagne personali. Dopo la prova, puoi creare una cartella reale con **Nuova campagna** o aprire una cartella esistente; il salvataggio su disco resta la fonte autorevole, mentre il backup del browser è una protezione locale.

Per la versione installabile e offline:

```sh
npm run build
npm run preview
```

Apri **http://localhost:4173**, attendi il caricamento e usa l’opzione di installazione del browser. Dopo l’installazione del service worker, l’interfaccia, la demo e l’ultima campagna caricata sono disponibili senza rete. Puoi riaprire l’app installata anche quando il server locale è spento. Il service worker è abilitato nella build di produzione; durante lo sviluppo Vite non lo registra. Sviluppo (5173) e anteprima di produzione (4173) usano porte diverse per evitare che la cache installata nasconda le modifiche al codice: i loro archivi del browser sono separati.

Usa sempre lo stesso indirizzo e la stessa porta: `localhost` e `127.0.0.1` hanno archivi del browser differenti. Non aprire `index.html` con `file://`. Su un server diverso dal computer locale è necessario HTTPS: l’accesso alle cartelle e i service worker richiedono un contesto sicuro ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker)).

## Crea una nuova campagna

1. Premi **Nuova campagna** nella barra in alto o nella schermata iniziale.
2. Assegna un nome e scegli **Tavolo vuoto con griglia** (dimensioni e metri per quadretto configurabili) oppure **Importa le mie mappe**. Le varianti `_giorno`/`_notte` e `_day`/`_night` vengono abbinate; devono avere le stesse dimensioni.
3. Scegli una cartella di destinazione **esterna al software**: viene creata una sottocartella con il nome della campagna. Per un repository appena clonato e vuoto, seleziona **Usa direttamente la cartella selezionata**: README, licenza e file Git vengono conservati. Una cartella con dati di campagna non viene sovrascritta.
4. Premi **Crea campagna** e attendi **Salvato su disco**. L’app prepara `maps/`, `state/`, `handouts/`, `effects/` e `campaign.json`. Commit e push restano al tuo client Git.

Il tavolo vuoto ha griglia sovrapposta e nebbia già trasparente. Le immagini importate partono coperte dalla nebbia. Lo schermo Player parte oscurato, salvo disattivare l’opzione durante la creazione. Premi **Riapri TV** nel Master per mostrarlo: a caricamento completato, il sipario è completamente nero.

Puoi scegliere **Nel browser, con esportazione ZIP**, anche quando non è disponibile l’accesso diretto alle cartelle. **Campagne nel browser**, nella schermata iniziale o nel menu ⋯, riapre le campagne locali quando passi da una all’altra. Esporta lo ZIP per conservarne una copia permanente: cancellare i dati del sito elimina anche questo archivio.

### Aggiungi mappe a una campagna aperta

Premi **Carica mappe** sopra la mappa oppure nel catalogo miniature. Funziona anche sul tavolo vuoto. Assegna un nome e scegli una versione **Giorno**, **Notte** oppure entrambe: sono facoltative singolarmente, ma serve almeno un’immagine. Se presenti entrambe, devono avere le stesse dimensioni. Sono supportati PNG, JPEG, WebP, AVIF e SVG.

La mappa importata si apre subito coperta dalla nebbia; il tavolo vuoto e le mappe precedenti restano nel selettore. Le immagini vengono copiate in `maps/` con nomi univoci per evitare sovrascritture, salvate con la campagna e incluse nello ZIP. Puoi usare **Rivela tutto** per renderla visibile ai giocatori.

## Drawer del Master

Creazione, modifica, database, importazione e conferme usano pannelli a destra, come le schede del taccuino: testo a 16 px, espansione facoltativa, intestazione e azioni sempre visibili. Scorre soltanto il contenuto. X e Annulla sono comandi espliciti; i clic sullo sfondo ed Esc non scartano le bozze. Le trappole e le animazioni hanno un unico modulo di modifica. Ridisegna/Rimuovi area restano nella barra della mappa dopo la selezione della trappola.

## Inserimento di pin e aree

Sotto Immagini e animazioni, **Aggiungi pin (+)** contiene NPC, Creatura, Porta, Tesoro, Pericolo e Info; **Aggiungi area** contiene Trappola e Area incantesimo. Tesoro si piazza con un clic e mostra un piccolo scrigno solo al Master. Le trappole si disegnano come poligoni, senza convertirle in pin di altro tipo.

I pin NPC e creatura usano l’atteggiamento: ostile = teschio con bordo rosso, neutrale = omino con bordo azzurro, amichevole = omino con bordo verde. I ritratti restano nelle schede e non vengono usati nei pin. Le opzioni di condivisione si applicano solo al salvataggio della scheda e si possono revocare. La X o Annulla chiudono i modal: clic sullo spazio vuoto, sfondo ed Esc conservano la bozza aperta.

## Lingua e manuale

Il selettore **IT / EN** in alto cambia interfaccia e manuale senza ricaricare. La preferenza viene ricordata e condivisa con la finestra Player; entrambe le lingue funzionano offline. Nomi, titoli e appunti della campagna non vengono tradotti. Il manuale si apre dal pulsante **?** nella barra laterale o da **Manuale d’uso** in basso.

## Configura la cartella sorgente

1. Clona o scarica i repository delle campagne con il tuo client Git.
2. Premi **Apri campagna** o **Scegli cartella sorgente** alla prima apertura.
3. Indica la cartella di una campagna oppure la cartella principale che contiene più campagne o aree.
4. Se l’app trova più cartelle con mappe, scegli quella da aprire dall’elenco.

La sorgente viene ricordata nel browser. **Apri campagna** consulta nuovamente quella sorgente; **menu ⋯ → Cambia cartella sorgente** permette di cambiarla. Il nome della sorgente è visibile sopra il nome della campagna. Il browser fornisce il nome della cartella e il suo handle, senza esporre il percorso assoluto del sistema operativo.

La ricerca scende fino a quattro livelli (massimo 500 cartelle), escludendo `.git`, cartelle nascoste, `node_modules`, `dist`, `state`, `handouts` ed `effects`. Una cartella con immagini nella root o in `maps/` è una campagna/area: la ricerca si ferma lì. I suoi metadati e PNG di stato vengono salvati in quella stessa cartella, mai nel repository del software.

```text
RepositoryCampagne/                 ← sorgente, fuori da GitRealms
├── Valdombra/                       ← campagna selezionabile
│   ├── maps/
│   ├── campaign.json
│   └── state/
└── AreeSingole/
    ├── Taverna/                     ← area selezionabile, immagini nella root
    │   ├── 01_taverna_giorno.png
    │   └── 01_taverna_notte.png
    └── Cripta/                      ← un’altra area selezionabile
        └── maps/
```

Per un’unica campagna con molte mappe scegli direttamente la sua root: le aree appariranno nel selettore mappa. Per archivi con cartelle autonome scegli la sorgente che le contiene. GitRealms non esegue clone, pull, commit o push: queste operazioni restano al tuo client Git.

## Assistente AI tramite MCP

Il repository include un server MCP sperimentale per collegare un client AI alla campagna aperta nel Master. L’assistente può cercare informazioni e preparare modifiche al mondo; GitRealms valida la bozza e richiede sempre la conferma del Master prima di applicarla.

La configurazione è locale e non fa parte del sito pubblicato. Consulta [la guida al World API e al bridge MCP](docs/world-mcp.md) per avviare il server e collegarlo all’app.

## La cartella della campagna

```text
Valdombra/
├── campaign.json
├── handouts/                        # Ritratti, lettere e indizi
│   └── lettera_abate.png
├── effects/                         # SVG animate ambientali
│   └── portale.svg
├── maps/
│   ├── 01_taverna_giorno.png
│   ├── 01_taverna_notte.png
│   ├── 02_cripta_day.webp
│   └── 02_cripta_night.webp
└── state/
    ├── 01_taverna_fow.png
    └── 02_cripta_fow.png
```

Le immagini possono stare nella root oppure in `maps/`. Formati: PNG, JPEG, WebP, AVIF e SVG. I suffissi `_giorno`, `_notte`, `_day`, `_night` (anche con spazi o trattini) vengono abbinati; è ammessa anche una sola variante. L’elenco è ordinato numericamente. A parità di nome, `maps/` ha precedenza sulla root. Le due varianti devono avere le stesse dimensioni naturali.

**Apri campagna** usa `showDirectoryPicker({ mode: 'readwrite' })`. Il salvataggio automatico parte un secondo dopo l’ultima modifica. **Salva ora** forza il completamento. Aspetta **Salvato su disco** prima di fare un commit.

`campaign.json` è indentato con due spazi, senza immagini Base64 né timestamp che sporchino i diff. Conserva fase giorno/notte, viewport, rotazione Player, calibrazione, porte, creature con PF residui, segnalini, pin, aree e appunti. Ogni nebbia viene codificata come PNG binario separato. `fogInitialized: false` indica una mappa mai visitata, ancora interamente coperta e senza necessità di un PNG; diventa `true` quando viene salvata la prima nebbia.

Gli aggiornamenti sono serializzati: un autosave successivo attende quello precedente. I PNG modificati vengono scritti prima dei metadati; i PNG invariati non vengono riscritti. Un errore lascia lo stato **Salvataggio non riuscito** e permette di riprovare. Le scritture dei singoli file vengono chiuse prima di mostrare la conferma; il gruppo JSON + PNG non è una transazione atomica del filesystem.

Una copia locale in IndexedDB conserva immagini, metadati e nebbia dell’ultima campagna. Alla riapertura questa copia è disponibile immediatamente. **Menu ⋯ → Ricollega cartella campagna** riapre lo stato sul disco, inclusi eventuali cambiamenti fatti con Git, e riattiva le scritture dopo la richiesta di permesso. Se la copia nel browser contiene modifiche che vuoi conservare, esportala prima di ricollegare una cartella modificata esternamente. Non modificare la stessa campagna su disco da due applicazioni contemporaneamente.

Non ridimensionare le immagini di una mappa già giocata: la nebbia PNG e la calibrazione si basano sui pixel originali. Se un PNG già salvato manca o ha dimensioni incompatibili, l’app segnala il problema invece di azzerare silenziosamente l’esplorazione. I metadati delle mappe assenti da un checkout vengono conservati.

### Browser senza accesso diretto alle cartelle

Il selettore `<input webkitdirectory>` importa immagini, JSON e PNG e permette di scegliere tra più campagne nella cartella importata. L’autosave conserva la copia nel browser. Dal menu ⋯ puoi scaricare:

- **Campagna completa (.zip)**: mappe, `campaign.json` e `state/*.png`, da estrarre nella cartella della campagna.
- **Solo metadati (.json)**: file leggibile e versionabile; la nebbia è inclusa solo nello ZIP.

Lo ZIP è creato localmente senza librerie e conserva i byte PNG originali. La persistenza nel browser dipende dallo spazio disponibile e può essere cancellata dal browser: per un archivio duraturo usa la cartella o l’esportazione.

## Taccuino della campagna e schede collegate

Il libro nella barra laterale, oppure **Ctrl/⌘ K**, apre il taccuino con ricerca su nomi, luoghi, descrizioni e fatti. Le schede **NPC, Luogo, Oggetto ed Evento** esistono a livello di campagna, indipendentemente dalle mappe: più pin possono collegare la stessa scheda. I vecchi appunti di NPC e pin sono consultabili senza una migrazione manuale; il primo salvataggio crea la scheda condivisa.

Il drawer occupa circa metà finestra, usa testo principale a 16 px ed è espandibile. Si sovrappone all’area di lavoro senza cambiare l’inquadratura; finché è aperto gli oggetti della mappa non si spostano. Contiene quattro tab:

- **Scheda:** ritratto, descrizione, ruolo, allineamento e statistiche in accordion. Gli NPC possono essere amichevoli (verde, ✦), neutrali (azzurro, ●) oppure ostili (rosso, ◆), sempre solo nella vista Master.
- **Situazione:** posizione attuale e fatti concreti, anche improvvisati durante la sessione. Scrivi in **Aggiungi un fatto al volo**, poi salva.
- **Materiali:** carica immagini/PDF oppure collega un file già presente in `handouts/`. Lo stesso file può essere associato a più schede. Ritratto e materiali si presentano direttamente dalla scheda con **Mostra ai giocatori**; **Chiudi immagine** resta raggiungibile sopra l’area di lavoro.
- **Legami:** collega altre schede e descrivi la relazione. Apri un riferimento e usa **Indietro** per tornare alla scheda precedente.

Tutte le tab condividono una bozza e un solo **Salva**. **Annulla** scarta anche i nuovi allegati; chiudendo o cambiando contesto con modifiche pendenti puoi salvare, scartare o continuare. La presentazione sulla TV è un’azione esplicita e trasmette soltanto il file scelto, mai nome, atteggiamento, statistiche o appunti dell’NPC. I PDF vengono mostrati in un pop-up sopra la mappa. File, schede e collegamenti restano disponibili offline e nell’esportazione ZIP.

Con lo strumento **+ → NPC** crei un nuovo pin e la sua scheda; con **+ → Info** puoi collegare una scheda già esistente. Per una porta o una trappola selezionata usa **Scheda e materiali** nella barra sotto la mappa. Rimuovere un pin conserva la scheda nel taccuino. **Gestione scheda → Elimina scheda** scollega i pin e le altre schede, conserva i file nell’archivio ed è annullabile. Una modifica più recente effettuata altrove deve essere annullata prima di una precedente sulla stessa scheda.

Le campagne del formato 1 continuano a essere lette. Il salvataggio di schede o PDF usa il **formato 2**, che richiede GitRealms 0.2.0 o successivo; mappe e nebbia precedenti vengono conservate. La versione del formato dei dati è distinta dalla versione dell’app.

## Al tavolo

Personaggi, nemici e PNG sono statuette fisiche appoggiate sullo schermo. Le schede delle creature e i promemoria di NPC, tesori e pericoli sono strumenti riservati al Master per PF, CA, bottino e appunti. Le trappole condividono simbolo e area soltanto con un comando esplicito; i vecchi flag di visibilità non le rendono pubbliche.

La visibilità è controllata interamente dal Master: nebbia a pennello o per poligono e comandi sulle porte. I token non hanno coni visivi e non rivelano automaticamente stanze, luci o passaggi quando vengono spostati.

Il pulsante **Manuale d’uso** in fondo alla schermata (oppure l’icona **?** nella barra laterale) apre il manuale interno. È consultabile anche prima di collegare una campagna e funziona offline nella build installata. Contiene sette capitoli brevi e le scorciatoie da tastiera.

**Apri Schermo Player** apre `/index.html?view=player`. Quando disponibile, Window Management API tenta di spostarla sul monitor secondario. In caso di permessi negati, API assente o restrizioni del sistema (ad esempio Wayland), trascina la finestra sulla TV. Il browser deve consentire i popup. Doppio clic sulla mappa Player per entrare o uscire dallo schermo intero: il browser richiede un gesto esplicito.

La finestra Player mostra solo la mappa, su nero puro, senza barre né pannelli. All’avvio invia `REQUEST_FULL_SYNC`. Mappa, giorno/notte, pan, zoom, rotazione, nebbia, porte, laser, righello, aree, atmosfera e sipario si sincronizzano via BroadcastChannel. Le pennellate viaggiano come segmenti, senza ricodificare PNG a ogni movimento. Una coda mantiene l’ordine fra snapshot completi e modifiche successive.

Il messaggio Player contiene solo una lista esplicita di campi pubblici: mai PF, CA, nomi delle creature, bottino, requisiti, pin o note. I passaggi segreti restano esclusi finché non vengono aperti. Creature e NPC sono esclusi per impostazione predefinita: la checkbox **Mostra il pin sulla mappa dei giocatori** nella scheda, seguita da Salva, condivide soltanto posizione e omino neutrale sotto la nebbia; non trasmette ritratti. Nome, atteggiamento e statistiche rimangono privati. I tesori e gli altri segnalini comuni restano esclusi dal payload Player; per le trappole condivise sono inclusi solo ID, posizione, stato e geometria; la nebbia copre le porte nelle zone inesplorate. Non è un sistema di autenticazione: entrambe le finestre appartengono allo stesso browser e alla stessa origine.

| Comando                                      | Azione                                         |
| -------------------------------------------- | ---------------------------------------------- |
| Rotellina                                    | Zoom centrato sul cursore                      |
| Tasto destro + trascina / Spazio + trascina  | Pan                                            |
| V                                            | Seleziona; trascina gli elementi per spostarli |
| R / C                                        | Rivela / copri nebbia                          |
| D / N / T / P                                | Porta / creatura / segnalino / pin             |
| H                                            | Trappola: poligono, poi configurazione         |
| M / A                                        | Righello / area incantesimo                    |
| F                                            | Adatta allo schermo                            |
| Shift + clic                                 | Puntatore laser per due secondi                |
| Ctrl/⌘ + S                                   | Salva ora                                      |
| Ctrl/⌘ + Z                                   | Annulla modifica alla mappa                    |
| Ctrl/⌘ + Shift + Z / Ctrl/⌘ + Y              | Ripristina modifica                            |
| Esc                                          | Chiudi pannello / cancella righello            |
| Tasto destro senza trascinare su un elemento | Modifica o elimina                             |

Il pennello ha diametro regolabile e forma circolare o quadrata. **Rivela tutto** e **Copri tutto** richiedono conferma. La nebbia ha opacità 0,55 per il Master e 1 per i giocatori.

Con **Seleziona (V)** un clic seleziona senza aprire schede: trascina per spostare e usa le maniglie per regolare le estremità delle porte. Doppio clic, **Modifica** o Invio aprono la scheda di configurazione; le modifiche allo stato si applicano con Salva. Nebbia e schede aperte impediscono spostamenti accidentali degli oggetti. Un doppio clic su una creatura apre il drawer: espandi **Statistiche e caratteristiche**, modifica PF o stato **Sconfitto / bottino**, poi premi **Salva**. Creature, NPC, tesori e pericoli restano privati; il pannello delle trappole permette la condivisione esplicita di simbolo e area. I pin numerati sono sempre riservati al Master.

**Menu ⋯ → Calibra griglia**: trascina una linea sul lato di un quadretto e assegna il valore in metri (default 1,5 m). Il righello mostra metri e quadretti. Le aree circolari o a cono usano questa calibrazione; un clic sul centro rimuove un’area. Il pulsante di rotazione agisce solo sulla vista Player, a passi di 90°.

### Griglia, nebbia e ricerca mappe

**Menu ⋯ → Regola griglia** permette di impostare pixel e metri per quadretto, allineamento X/Y, colore e opacità. L’anteprima riguarda solo il Master finché premi **Applica**; **Annulla** scarta la modifica. Per una mappa già quadrettata puoi nascondere la griglia sovrapposta conservando le misure.

Con **Rivela nebbia (R)** e **Copri nebbia (C)** scegli **Poligono / Pennello** nella barra delle impostazioni sotto la mappa. Il pennello mantiene diametro e forma circolare/quadrata. Con Poligono clicca i vertici, poi premi **Invio**, **Completa** o fai doppio clic: l’area viene applicata alla nebbia e inviata ai giocatori con una sola operazione annullabile. Backspace elimina l’ultimo vertice; Esc, un cambio di metodo o di strumento annulla il disegno. Non vengono creati elementi stanza. Le campagne precedenti restano leggibili e conservano i dati delle stanze, senza visualizzarne più i contorni. La nebbia già salvata resta invariata.

L’icona accanto al selettore mappa e il pulsante Mappe nella barra laterale aprono il catalogo con miniature e ricerca per nome/file. Le anteprime vengono ridimensionate localmente, decodificando al massimo due originali alla volta.

In **Configurazione della porta**, **Colori personalizzati** permette di scegliere riempimento e bordo. Le nuove porte propongono gli ultimi colori salvati e quelli già presenti nella campagna. Disattiva la checkbox per ripristinare i colori automatici. Le preferenze di colore non cambiano la visibilità di porte segrete e trappole.

### Trappole: prima il poligono, poi la configurazione

Con **Trappola (H)** clicca i vertici dell’area e termina con Invio, doppio clic o Completa. Solo allora si apre il drawer per nome, innesco, scoperta/CD, disinnesco/CD, effetto e note. Salva crea un unico elemento con la sua area; Annulla scarta tutto. Lo strumento Porta crea sempre una porta, con trappola facoltativa: per una trappola autonoma usa Trappola. Il drawer di modifica gestisce **Armata, Scoperta, Disinnescata, Scattata**, applicati con Salva: cambiare lo stato non esegue tiri, applica danni o condivide automaticamente la trappola.

Le nuove aree sono sempre poligoni: **Ridisegna area** permette di posizionare nuovi vertici e completare con Invio/doppio clic. Le aree rettangolari e circolari delle vecchie campagne rimangono compatibili. Backspace corregge un vertice ed Esc annulla. L’area colorata segue il pin quando trascini uno dei due con Seleziona. **Ridisegna area** permette di cambiarne forma e dimensioni; **Rimuovi area** mantiene il solo pin.

**Mostra ai giocatori** è indipendente dallo stato e condivide soltanto simbolo, stato e geometria nelle zone esplorate, sotto la nebbia. Nome, innesco, CD, effetti e note non entrano nel messaggio Player. **Nascondi ai giocatori** interrompe la condivisione. NPC, tesori e pericoli restano promemoria privati.

Le campagne precedenti mantengono ID, nomi e appunti dei segnalini trappola; i nuovi campi partono vuoti, con stato Armata e condivisione disattivata, anche se il vecchio campo `visible` era attivo. Salvataggi, ZIP e cronologia includono le estensioni della trappola.

### Immagini e indizi da mostrare sulla TV

**Immagini e animazioni**, accanto a Salva ora (oppure l’icona immagine nella barra laterale), apre una galleria privata del Master. Nella scheda **Immagini per la TV** compaiono i file della cartella `handouts/`, anche in sottocartelle fino a quattro livelli. Sono supportati PNG, JPEG, WebP, AVIF e SVG. Puoi usare **Aggiungi file…** per importarli dal computer: con accesso alla cartella vengono copiati in `handouts/`; altrimenti restano nella copia del browser e nello ZIP esportato.

Selezionare una miniatura mostra solo l’anteprima Master. **Mostra sulla TV** presenta l’immagine su fondo nero, mantenendone le proporzioni, e apre il sipario se era attivo. **Torna alla mappa TV** chiude l’immagine senza resettare nebbia, zoom, rotazione, scala fisica o elementi della scena. Il Master può continuare a preparare la mappa dietro l’immagine; al ritorno si vedrà lo stato aggiornato. **Oscura TV** copre anche l’immagine presentata.

Se riapri la finestra Player mentre un’immagine è mostrata, riceve immediatamente la stessa immagine. Riavviare il Master termina invece la presentazione: nessun indizio viene riproposto automaticamente all’avvio. Le immagini già caricate sono disponibili offline nella copia locale e vengono incluse nello ZIP. Dopo aver aggiunto file direttamente a un repository esterno, riapri la campagna per aggiornare la galleria.

Per rimuovere un’immagine dalla galleria, selezionala e premi **Elimina file**. Dopo la conferma viene eliminata dalla campagna e dalla cartella collegata. Se era sulla TV, torna la mappa. La cancellazione del file è definitiva.

### SVG animate sotto la nebbia

Trascina un file **SVG** dal computer sulla mappa Master. Verrà copiato in `effects/` e posizionato nel punto di rilascio. Puoi anche usare la scheda **Animazioni sulla mappa** della galleria, importare SVG con **Aggiungi file…**, quindi **Piazza sulla mappa**. Le SVG presenti in `effects/` e nelle sue sottocartelle vengono caricate insieme alla campagna.

Con **Seleziona (V)**, clicca un’animazione per selezionarla, trascinala per spostarla e usa il quadratino in basso a destra per ridimensionarla mantenendo le proporzioni. Un doppio clic apre il drawer di modifica: configura la visibilità e la rotazione, poi Salva, oppure elimina l’animazione. Il modulo regola nome riservato al Master, larghezza, opacità, rotazione e visibilità. Le operazioni sulla mappa supportano annulla/ripristina. Un’animazione nascosta resta visibile attenuata al Master.

Il rendering ha livelli distinti: **mappa → SVG → griglia/nebbia → strumenti**. Il browser riproduce le SVG native; la nebbia Player nera le copre nelle zone inesplorate e il Master le vede attraverso la nebbia semitrasparente. Pan, zoom, rotazione e scala fisica usano la stessa trasformazione per tutti i livelli. Quando la TV è bloccata, muovere la vista Master non sposta le animazioni sulla TV.

Usa SVG autonome, con dimensioni o `viewBox`, animate con CSS o SMIL: script JavaScript e risorse esterne non vengono eseguiti o caricati nel livello immagine. Le nuove importazioni accettano SVG; le GIF delle campagne precedenti restano compatibili. **Elimina** sulla mappa rimuove solo l’istanza; **Elimina file** in galleria cancella l’originale, ma è bloccato se usato in una mappa o nella cronologia. Per liberarlo, elimina le istanze, salva e riapri la campagna.

In `campaign.json` vengono salvati soltanto percorso, posizione e dimensioni normalizzate, rotazione, opacità e visibilità. La SVG rimane un file originale, mai Base64. I file importati vengono scritti prima dei metadati; un errore non produce una falsa conferma di salvataggio. Lo ZIP contiene le SVG referenziate da tutte le mappe. Eliminare un’animazione dalla scena non cancella il file originale: resta riutilizzabile dalla galleria e disponibile per annullare l’eliminazione.

La riproduzione segue le animazioni CSS o SMIL definite nella SVG; le due finestre riproducono il file localmente, senza sincronizzazione al singolo fotogramma. Giorno/notte e pennellate non riavviano continuamente le animazioni. Personaggi e nemici restano statuette fisiche: questo livello serve per fuoco, portali, fumo e altri effetti ambientali.

### Inquadratura indipendente e scala fisica della TV

Il **lucchetto nella barra mappa** blocca l’inquadratura Player attuale. Pan, zoom e Adatta allo schermo agiscono allora solo sul Master; nebbia, porte, giorno/notte ed effetti continuano ad aggiornarsi. **Invia inquadratura alla TV** copia la vista Master nella proiezione e la blocca. Per tornare alla navigazione condivisa premi di nuovo il lucchetto (**Segui vista Master**). La rotazione resta un comando esplicito sulla TV.

Per le statuette: apri il Player sulla TV e portalo a schermo intero, poi scegli **⋯ → Scala fisica TV**. Una linea appare sulla TV, anche sopra il sipario nero. Misurala fisicamente con un righello e inserisci i millimetri letti; imposta poi il lato desiderato del quadretto, ad esempio **25 mm**. Premi Applica. La scala viene calcolata in pixel CSS per millimetro dalla misura reale: nessuna stima delle dimensioni del monitor.

La scala fisica mantiene costante il quadretto quando cambi zoom nel Master. **Invia inquadratura** aggiorna il centro senza alterare i millimetri impostati. **Segui vista Master** disattiva la scala fisica; puoi anche disattivarla dal relativo dialogo. Le impostazioni sono salvate per mappa in `playerView`. Ripeti la misura se cambi TV, zoom del browser o impostazioni del display. La griglia della mappa deve essere calibrata correttamente prima della scala fisica.

### Annulla e ripristina

Le frecce sopra la mappa, **Ctrl/⌘ + Z** e **Ctrl/⌘ + Shift + Z** (anche Ctrl/⌘ + Y) annullano e ripristinano nebbia a pennello o per poligono, animazioni, inserimenti, spostamenti, eliminazioni, PF, note, giorno/notte e impostazioni della griglia. Un trascinamento o una pennellata sono un unico passo; le battute consecutive degli appunti vengono raggruppate. Nei campi di testo resta disponibile l’annullamento nativo del browser.

La cronologia è separata per mappa, dura per la sessione aperta e conserva fino a 40 operazioni, con budget di 64 MiB per i PNG. Non viene scritta nel repository. Inquadratura, sipario e calibrazione fisica sono controlli di proiezione e non entrano nella cronologia. Una nuova modifica dopo un annullamento azzera i passi ripristinabili.

**Oscura TV** attiva il sipario mentre prepari la scena. Gli appunti supportano titoli `##` / `###`, `**grassetto**`, `*corsivo*`, codice inline ed elenchi di base; l’HTML viene escapato. L’atmosfera aggiunge un leggero filtro caldo o notturno animato.

## Struttura tecnica

```text
src/
├── app.ts         # Coordinamento, input, dialoghi, viste Master e Player
├── types.ts       # MapEntity<K>, estensioni e API browser opzionali
├── entities.ts    # Registri, default, campi e geometrie degli elementi
├── marker-ui.ts   # Editor generico dei segnalini e pannello trappole
├── model.ts       # Validazione, raggruppamento mappe, proiezione pubblica
├── storage.ts     # File System Access, IndexedDB, autosave e ZIP
├── library.ts     # Sorgente esterna e ricerca campagne/aree
├── renderer.ts    # Livelli DOM/Canvas, coordinate, nebbia e overlay
├── sync.ts        # BroadcastChannel ordinato e apertura monitor
├── ui.ts          # Componenti Tailwind, icone e ciclo di vita dei dialoghi
├── settings.ts    # Regolazione griglia e scala fisica della TV
├── history.ts     # Annulla/ripristina metadati e PNG
├── media.ts       # Galleria locale, importazione e presentazione immagini
├── media-paths.ts # Validazione dei percorsi handouts/ ed effects/
├── map-browser.ts # Miniature locali e ricerca mappe
├── demo.ts        # Dati di esempio facoltativi per provare gli strumenti
└── manual.ts      # Manuale d’uso integrato e disponibile offline
public/
├── assets/        # Mappa demo originale e icone
├── manifest.json
└── sw.js          # Template service worker
```

Tailwind è compilato dal plugin Vite: le utility nei template e i componenti condivisi in `styles.css` diventano CSS statico. Non viene usata una CDN e non è richiesto JavaScript Tailwind nel browser. Il CSS specifico del canvas resta nello strato componenti.

La build genera una cache con hash dei contenuti ed elenco esatto dei file. Gli aggiornamenti attendono la chiusura delle finestre della versione precedente. Nessuna chiamata a servizi esterni è necessaria. Solo due coppie di immagini decodificate rimangono in memoria; le nebbie delle mappe precedenti vengono conservate come Blob PNG. Web Locks impedisce l’apertura contemporanea di due Master sulla stessa origine.

### Estendere gli elementi senza nuove gerarchie

`MapEntity<K> = Entity & EntityExtensions[K]` è l’unico modello degli elementi. `Entity` contiene ID e posizione; `EntityExtensions` descrive i dati specifici di porte, creature, segnalini, pin, aree e animazioni. I nomi `Door`, `Marker`, ecc. sono alias leggibili dello stesso modello, senza classi o gerarchie indipendenti. Le collezioni di `MapState` sono derivate dal registro dei tipi; validazione e cronologia usano il registro condiviso.

Le trappole sono una variante di `markers`, con `kind: 'trap'` e `details` tipizzato tramite `MarkerExtensions`, non una collezione `traps` separata. Il registro `markerDefinitions` in `entities.ts` fornisce etichetta, simbolo, colore, default, validatore e descrittori dei campi. Per un nuovo tipo di segnalino privato si aggiungono la relativa estensione e la definizione nel registro: selettore, editor e salvataggio riusano lo stesso percorso. Non servono un nuovo array, un nuovo strumento o un ramo di salvataggio nell’app. Un comportamento grafico speciale o una nuova proiezione pubblica richiedono invece una scelta esplicita, mantenendo i dati privati come impostazione predefinita.

Le geometrie sono relative al pin; la stessa selezione e lo stesso trascinamento muovono tutto l’elemento. Le estensioni precedenti restano compatibili; schede e PDF usano il formato 2, mantenendo la lettura del formato 1. La proiezione Player mantiene una lista esplicita dei soli campi pubblici.

## Verifiche

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run test:e2e
```

I test browser usano Google Chrome installato. Per usare Chromium distribuito da Playwright, installalo con `npx playwright install chromium` ed esegui con `PLAYWRIGHT_CHANNEL=chromium npm run test:e2e` (su PowerShell: `$env:PLAYWRIGHT_CHANNEL='chromium'`).

I test coprono migrazione dei vecchi metadati, griglia e scala fisica, camera indipendente, poligoni di nebbia e compatibilità delle stanze precedenti, annulla/ripristina, raggruppamento e ripristino, validazione, riservatezza del payload Player, distanze, Markdown, integrità ZIP; inoltre due finestre reali, presentazione privata delle immagini, SVG animate realmente coperte dalla nebbia, salvataggio ed esportazione dei media originali, PNG binari e JSON su directory handle Chromium, errori di scrittura, responsive ed effettiva riapertura offline. La selezione di una cartella del sistema operativo e il posizionamento su un monitor fisico richiedono una verifica manuale su macOS/Windows/Linux: i test automatizzati esercitano i directory handle nativi su OPFS e non il dialogo di sistema.

La directory `dist/` è distribuibile su hosting statico HTTPS. Il progetto non include backend, multiplayer su rete o line of sight automatica: la nebbia è gestita dal Master.

## Review, architettura e test

La struttura dei moduli e i confini di responsabilità sono descritti in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Le correzioni emerse dalla review sono in [docs/CODE_REVIEW.md](docs/CODE_REVIEW.md). Per comandi, copertura funzionale e verifiche manuali consulta [docs/TESTING.md](docs/TESTING.md).

Con Node.js 24 o successivo, `npm run check` esegue tutte le verifiche: TypeScript anche sui test, ESLint, formattazione, test Node e browser. `npm run test:coverage` mostra il report dei soli test Node. `npm run test:e2e` compila prima di avviare Playwright. Il workflow GitHub esegue gli stessi controlli su push e pull request.

## Licenza

GitRealms è distribuito con [licenza MIT](LICENSE). Sono consentiti uso, modifica, redistribuzione e vendita, anche per scopi commerciali, conservando l'avviso di copyright e il testo della licenza. Il software è fornito senza garanzie, secondo i termini della licenza.

La licenza del software non modifica i diritti sulle campagne, le mappe e i media che importi. Le dipendenze e gli eventuali materiali di terze parti mantengono le rispettive licenze.

## Versioni e release

La prima versione è **0.0.1**. Il numero compare nel footer e nel manuale, anche offline. Scegli la versione nella PR con `npm version patch --no-git-tag-version` (oppure un numero esplicito): dopo il merge e i test superati su `main`, GitHub crea automaticamente il tag `vVERSIONE` e la release. Le versioni già pubblicate non vengono ricreate.

Vedi [la procedura di rilascio](docs/RELEASING.md) e le [release pubblicate](https://github.com/GitRealms/Git-Realms/releases).

## Atlante

Il link **Atlante** apre [LoreMaps — Faerûn](https://loremaps.net/maps/faerun/) in una nuova scheda. È un riferimento esterno indipendente dalla campagna e richiede Internet. GitRealms non distribuisce né genera questa cartografia.

## Database personale

Apri **Database → Carica → Scarica database completo** per ottenere creature, oggetti e incantesimi. Il primo caricamento richiede una connessione. **Importa database JSON** serve per le altre collezioni. Il selettore sulla mappa mostra solo le schede complete. Puoi creare, modificare ed esportare i tuoi modelli. Un’importazione aggiorna gli ID presenti. Il database resta nel browser e non è incluso automaticamente nello ZIP della campagna: esportalo separatamente come backup. Ogni mostro piazzato diventa un’istanza indipendente nella campagna, con ritratto e PF propri. Il software è MIT; i dati SRD sono CC BY 4.0: [attribuzione e fonti](docs/SRD-ATTRIBUTION.md).

Con **Seleziona**, Ctrl/⌘ C/V copia e incolla elementi nella stessa campagna e Canc li elimina. Le copie di NPC/luoghi riusano la scheda; i mostri hanno una nuova scheda. Entrambe le operazioni supportano annulla/ripristina. Le aree incantesimo si selezionano cliccando al loro interno. Il manuale in app spiega comandi e limiti.

Il catalogo dei contenuti è mantenuto separatamente in [GitRealms/DnD-Database](https://github.com/GitRealms/DnD-Database), con una cartella per collection e pacchetti JSON portabili. I cataloghi importati sono consultabili offline.

Usa **Database → Catalogo oggetti** per consultare equipaggiamento e oggetti magici per categoria. **Database → Carica → Importa database JSON** supporta il database completo e i cataloghi separati.

Il selettore **Collection** distingue i cataloghi caricati e i modelli personali, anche se hanno creature con lo stesso nome. Provenienza ed edizione si conservano nelle esportazioni; un ID già usato da un’altra collection blocca tutta l’importazione senza modifiche parziali.
