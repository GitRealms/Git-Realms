# Review del codice — 11 dicembre 2026

La review riguarda il codice applicativo e la suite locale, incluse trappole, SVG e cancellazione dei media. Non modifica i repository delle campagne.

## Problemi individuati e risolti

| Priorità | Problema osservato                                                                                                                            | Correzione e regressione                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Alta     | Lo ZIP non comprendeva le animazioni importate e mai piazzate, perdendo una parte della galleria quando usato per trasferire la campagna      | Archivio centralizzato che include tutti i media; test Node del contenuto e browser del download                                           |
| Alta     | Griglia, viewport, scala e incantesimi venivano clonati nel payload Player, includendo eventuali proprietà aggiuntive dei metadati importati  | Proiezione esplicita dei soli campi pubblici; test con campi privati aggiuntivi e verifica che gli snapshot non condividano riferimenti    |
| Media    | Una seconda richiesta di snapshot poteva fallire prima che la coda ne osservasse la Promise, generando una rejection non gestita              | Osservazione immediata degli errori, ordine di invio conservato, recupero della coda e chiusura senza invii tardivi; test BroadcastChannel |
| Media    | Il Player conservava varianti di immagini della mappa precedente e poteva mostrare una presentazione destinata a un'altra mappa               | Sostituzione atomica degli asset e controllo dell'identità della mappa; test browser con errori di decodifica e mappa solo notte           |
| Media    | L'importazione di una cartella poteva proporre le illustrazioni annidate del Master come campagne separate, diversamente dalla lettura nativa | Riconoscimento dei confini delle campagne coerente fra le due modalità; test dedicati                                                      |
| Media    | Metadati di campagna non validi, identità duplicate e alcuni stati errati passavano la validazione iniziale                                   | Controlli prima del caricamento dell'editor e test dei dati malformati                                                                     |
| Media    | La prima interazione interna poteva rimuovere l'handler del backdrop del dialogo                                                              | Handler associati una volta alla vita del dialogo, con rispetto dello stato occupato; test di interazione e sostituzione                   |
| Media    | SVG senza MIME type potevano fallire all'importazione iniziale di mappe o campagne                                                            | Normalizzazione condivisa, conservando i byte originali; test del ripristino e dei media senza MIME                                        |

## Riordino

Vista Player, registrazione PWA, ciclo di vita dei dialoghi, catalogo dei media e costruzione degli archivi sono separati dal coordinamento Master. La persistenza ha moduli distinti per IndexedDB, file, coda delle scritture e ZIP, mantenendo gli import pubblici di `storage.ts`. Il modello comune dei pin e il formato delle campagne restano compatibili.

La suite include ora controlli TypeScript anche per i test e verifiche deterministiche dei salvataggi simultanei e degli errori. Il comando unico `npm run check` e il workflow GitHub rendono ripetibili le verifiche. La struttura e i confini sono descritti in [ARCHITECTURE.md](ARCHITECTURE.md); comandi, matrice dei test e limiti in [TESTING.md](TESTING.md).

La review non certifica l'assenza di ogni possibile difetto. La parte Master conserva un controller ampio per i gesti: ulteriori estrazioni possono essere fatte per singola funzionalità, con gli stessi test di regressione.

## Ottimizzazioni misurate

Un burst sintetico di 100 eventi del puntatore sulla mappa dimostrativa, nello stesso fotogramma, produceva **100 ridisegni del canvas**. Dopo il raggruppamento ne produce **1**, usando l'ultima posizione disponibile. Nel controllo locale con Chrome, il tempo del ciclo che invia gli eventi è passato da 7,6 ms a 0,9 ms; questo dato riguarda quel singolo carico sintetico e non è una stima degli FPS su qualsiasi tavolo.

La griglia ora genera solo le linee visibili e ne riutilizza il `Path2D`. Ridimensionamenti identici non riallocano il canvas; il pan evita snapshot inutili della cronologia. L'individuazione delle campagne importate controlla gli antenati con un Set anziché confrontare ogni percorso con tutti gli altri. I test verificano raggruppamento, assenza di ridisegni a riposo, allineamento della griglia dopo pan/rotazione e cancellazione dei frame alla chiusura.

Il benchmark ripetibile è `node scripts/benchmark-render.mjs`, dopo una build con il server di anteprima attivo. Non apre né modifica campagne personali.

## Esito delle verifiche locali

Sono passati 51 test Node e 27 test browser, inclusi i flussi offline e le regressioni delle ottimizzazioni. TypeScript verifica sia l'app sia la suite; ESLint e controllo di formattazione passano. La build di produzione riesce. Il workflow GitHub è predisposto ma non è stato eseguito sul servizio remoto durante questa review.
