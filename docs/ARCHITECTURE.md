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
