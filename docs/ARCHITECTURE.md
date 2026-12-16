# Organizzazione del codice

GitRealms usa TypeScript e moduli ES, senza framework applicativo. Tailwind e CSS gestiscono la presentazione. Le campagne e i loro media restano separati dal repository del software.

## Responsabilità

| Modulo                                                      | Responsabilità                                                              |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| `app.ts`                                                    | Avvio, coordinamento del Master, comandi e gesti sulla mappa                |
| `player.ts`                                                 | Vista Player e applicazione ordinata degli aggiornamenti ricevuti           |
| `model.ts`                                                  | Creazione, validazione, migrazione e proiezione pubblica della campagna     |
| `types.ts`, `entities.ts`                                   | Modello condiviso `MapEntity<K>` e registro delle varianti dei pin          |
| `renderer.ts`                                               | Trasformazioni, canvas della nebbia, griglia e livello DOM delle animazioni |
| `history.ts`                                                | Cronologia per mappa, raggruppamento delle modifiche, snapshot della nebbia |
| `sync.ts`                                                   | Trasporto BroadcastChannel e code ordinate di invio/ricezione               |
| `persistence/local-store.ts`                                | IndexedDB, campagne locali e cartella sorgente ricordata                    |
| `persistence/campaign-files.ts`                             | Lettura/scrittura delle cartelle e rimozione dei media                      |
| `persistence/save-queue.ts`                                 | Un solo writer, revisioni, salvataggi e recupero dopo errori                |
| `persistence/zip.ts`                                        | Codifica ZIP e CRC32                                                        |
| `storage.ts`                                                | Punto di ingresso compatibile per le API di persistenza e download          |
| `campaign-archive.ts`                                       | Contenuto dello ZIP completo, incluse animazioni non ancora piazzate        |
| `media-assets.ts`, `media-paths.ts`                         | Catalogo, percorsi, lettura e validazione dei media                         |
| `media.ts`                                                  | Interfaccia e comportamento della galleria                                  |
| `dialog.ts`, `ui.ts`                                        | Ciclo di vita dei dialoghi e componenti HTML                                |
| `campaign-create.ts`, `campaign-wizard.ts`, `map-import.ts` | Preparazione e interfaccia per campagne e mappe nuove                       |
| `library.ts`, `map-browser.ts`                              | Ricerca delle campagne e catalogo delle mappe                               |
| `i18n.ts`, `i18n-en.ts`, `manual*.ts`                       | Traduzioni e manuale consultabile in app                                    |
| `pwa.ts`, `public/sw.js`                                    | Registrazione e cache offline dell'applicazione                             |

## Regole da mantenere

1. Il Player riceve solo i campi elencati esplicitamente in `playerState()`. Non copiare oggetti del Master nel payload pubblico con spread o clone: anche eventuali campi aggiuntivi importati devono restare privati.
2. I pin condividono identità e posizione. Una nuova variante di segnalino si aggiunge a `MarkerExtensions` e al registro `markerDefinitions`; editor, validazione e cronologia riutilizzano il percorso comune. Eventuali nuovi comportamenti pubblici richiedono una scelta esplicita nella proiezione Player.
3. Le modifiche persistenti passano da `SaveQueue`. Gli snapshot catturano metadati e nebbia insieme; media e PNG vengono scritti prima di `campaign.json`. Un errore mantiene la revisione da salvare e consente di riprovare.
4. La cancellazione definitiva di un media attende i salvataggi precedenti, poi rimuove il file, la copia in memoria e l'asset in attesa di scrittura. Le animazioni usate sulle mappe o nella cronologia restano protette.
5. Uno snapshot completo della TV precede i gesti successivi. Le immagini di una nuova mappa sostituiscono le precedenti solo dopo il caricamento riuscito della nebbia. Un errore di sincronizzazione non interrompe la coda.
6. Le SVG vengono usate come immagini, senza iniezione del loro markup nel DOM. Le nuove importazioni di effetti accettano SVG; le GIF precedenti rimangono leggibili. La normalizzazione MIME è centralizzata in `imageBlob()`.
7. Lo ZIP contiene metadati e nebbia correnti, mappe disponibili e tutti i media della galleria. Le cartelle di backup del Master non vengono pubblicate nello ZIP dell'app.

Il controller Master rimane in `app.ts`: mantiene insieme lo stato transitorio dei gesti, la selezione e gli strumenti. Questa review ha estratto i sottosistemi con confini già chiari; non introduce una gerarchia di controller o uno store aggiuntivo. Un'eventuale estrazione futura dei gesti dovrà conservare le stesse transazioni di cronologia e salvataggio.

Il renderer raggruppa le invalidazioni con `requestAnimationFrame`: le modifiche al modello e alla nebbia avvengono subito, mentre il canvas viene ridisegnato una volta per fotogramma con lo stato più recente. Una scena statica non avvia un loop permanente. La geometria della griglia è limitata alla porzione visibile e conservata in un singolo `Path2D` finché i parametri geometrici restano uguali. Alla chiusura della pagina vengono rilasciati observer, frame e URL degli effetti.

## Atlante

`atlas.ts` contiene soltanto il collegamento esterno a LoreMaps e una pagina compatibile con i vecchi URL `?view=atlas`. Non legge dati di campagna, non genera cartografia e non comunica con il Player.

## Bestiario e interazioni

`bestiary.ts` valida pacchetti JSON e crea istanze `JournalEntry` di tipo `monster`. `bestiary-ui.ts` gestisce un dialogo privato con bozze, selezione, import/export e avatar bitmap portabili. `persistence/bestiary-store.ts` usa un database IndexedDB separato (`gitrealms-bestiary`), senza dipendere dalla campagna. Le importazioni validate sono transazioni atomiche; gli ID corrispondenti vengono aggiornati. `data/bestiary-srd51.json` è il pacchetto base offline, con diritti e attribuzione distinti dalla licenza MIT del software.

NPC e mostri riusano la collezione `creatures` e il modello comune delle schede, senza una nuova gerarchia di pin. Le istanze dei mostri hanno identità e PF indipendenti; NPC e luoghi mantengono identità canoniche condivise. Il tipo è fissato dal comando di creazione; il collegamento a schede esistenti filtra e verifica il tipo, e non riutilizza schede di mostri. Gli avatar del modello restano temporanei nel drawer e vengono materializzati come media di campagna solo al salvataggio.

`entity-clipboard.ts` prepara copie scollegate dagli oggetti sorgente, conserva la geometria relativa, genera nuove identità e produce la nuova scheda solo per i mostri. Il controller applica incolla e relativa patch del taccuino in un passo di cronologia. Gli appunti sono interni alla sessione e vincolati alla campagna; nessun dato privato entra negli appunti di sistema. Scorciatoie disattivate con input, dialoghi, drawer, nebbia o gesti in corso. Il renderer testa anche l’interno dei poligoni e delle aree incantesimo.

`creation-menu.ts` gestisce i popover nativi dei menu superiori Campagna/Bestiario e dei menu Aggiungi pin e Aggiungi area nella barra sinistra, sotto Immagini e animazioni. Navigazione con frecce, Invio ed Esc; chiusura esterna nativa. `ui.ts` mantiene un registro degli strumenti e i comandi di creazione. Info usa i pin numerati esistenti: i vecchi segnalini conservano geometria, categorie e modifica per compatibilità. L’importazione del bestiario è separata dalla scelta della creatura da piazzare.

Il menu Aggiungi pin → Creatura apre immediatamente una scelta: modello esistente del bestiario o creatura personalizzata solo sulla mappa. La scelta non modifica dati persistenti; il clic successivo apre il drawer e Salva crea l’istanza. Il menu superiore Bestiario → Gestisci il bestiario gestisce i modelli e non propone il piazzamento. I ritratti del pacchetto base sono in un modulo dati separato caricato al bisogno e incluso nella cache offline. L’esportazione incorpora i dati immagine per mantenere il pacchetto portabile. Le copie personali e le rimozioni esplicite hanno precedenza sui ritratti predefiniti.

I pacchetti del bestiario possono dichiarare una `collection` con identità, nome, edizione e versione. L’importazione la associa ai modelli, l’export personale conserva le provenienze anche tra collection diverse, e il selettore UI filtra senza mescolare statistiche omonime. Gli ID del catalogo base vengono riconosciuti per compatibilità con i vecchi archivi. Un conflitto di identità tra collection abortisce l’intera transazione IndexedDB. I modelli personali possono restare senza collection.

## Interazioni 0.3.1

I dialoghi mantengono le bozze quando si clicca il contenitore o lo sfondo e quando si preme Esc. La chiusura è esplicita tramite X o Annulla; i popover degli strumenti conservano la chiusura esterna e da tastiera. Aggiungi pin e Aggiungi area riusano lo stesso registro degli strumenti. Tesoro crea un marker treasure direttamente, senza area o conversioni da trappola; le trappole non vengono trasformate in pin dal modulo.

`JournalEntry.showOnMap` è un consenso esplicito, opzionale e disattivato nei dati legacy. `playerState` proietta solo id e posizione dei personaggi abilitati; le vecchie flag visible non autorizzano la condivisione. Il Player usa un simbolo neutrale, senza conoscere tipo, atteggiamento, avatar o statistiche. I ritratti non entrano nella sincronizzazione dei pin: vengono presentati soltanto con il comando esplicito dalla scheda. Sul Master NPC e creature usano l’atteggiamento per simbolo e bordo: ostile teschio rosso, neutrale omino azzurro, amichevole omino verde. La selezione aggiunge un anello esterno senza sostituire il colore dell’atteggiamento. Le bozze non vengono condivise prima di Salva. Il test dev dedicato esercita il caricamento differito dei ritratti del bestiario sul server Vite, oltre ai test della build.

## Presentazione dei drawer

`drawer.ts` dispone intestazione, corpo scorrevole e azioni fisse senza ricreare i controlli, preservando form, event handler e bozze. `drawer.css` allinea i dialoghi allo spazio del taccuino, con tipografia a 16 px, espansione e adattamento alle finestre piccole. I dialoghi nativi conservano gestione del focus e blocco delle interazioni sottostanti. `dialog.ts`, bestiario e selettori/conferme del taccuino condividono la cornice. Le schede del taccuino mantengono le quattro tab.

Trappole e animazioni aprono direttamente il modulo di modifica, senza un pannello rapido con un secondo percorso di salvataggio. I comandi geometrici della trappola restano nella selezione sulla mappa. Il Salva delle animazioni accetta le misure decimali prodotte dai gesti diretti. `entity-icons.ts` contiene illustrazioni vettoriali originali per scrigno e teschio: menu e canvas riusano lo stesso disegno, caricato localmente senza risorse esterne.

I simboli dei pin e i loro numeri restano dritti sullo schermo per ogni rotazione della mappa. Il renderer compensa l’angolo soltanto nella trasformazione locale del pin; posizione, porte, poligoni e altri elementi geometrici seguono la rotazione della mappa. I simboli senza ritratto sono semplificati e ad alto contrasto; la riservatezza sul Master è indicata dal contorno tratteggiato senza attenuare il disegno.

`panel-frame`, `panel-heading`, `panel-body` e `panel-footer` e la variabile responsive `--dm-panel-width` sono condivisi fra Dietro lo schermo, taccuino e drawer. La galleria usa contenitori separati dalle immagini: le anteprime mantengono le dimensioni intrinseche, limitate dal contenitore, senza cambiare rapporto d’aspetto.

La galleria numerosa usa righe grid `max-content` e miniature non comprimibili: il limite di altezza abilita lo scorrimento, senza distribuire la stessa altezza fra tutte le righe. La regressione carica 80 immagini e verifica la prima e l’ultima miniatura su desktop e telefono.
