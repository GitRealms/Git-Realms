# Verifiche e test

Serve Node.js 24 o successivo. Installa le dipendenze con `npm ci`.

## Comandi

```sh
npm run check
```

Esegue controllo TypeScript dell'app e dei test, ESLint, formattazione, test automatici Node e test browser. I test browser compilano sempre il software prima di partire, per evitare di verificare una vecchia cartella `dist/`.

Per eseguire le verifiche separatamente:

```sh
npm run typecheck
npm run typecheck:tests
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run test:e2e
```

I test browser usano Chrome installato sul computer. Per usare Chromium distribuito da Playwright:

```sh
npx playwright install chromium
PLAYWRIGHT_CHANNEL=chromium npm run test:e2e
```

I test usano campagne sintetiche, cartelle in memoria oppure OPFS del browser e contesti isolati. Non leggono né modificano le campagne personali del computer. Un server di anteprima già attivo sulla porta 4173 può essere riutilizzato: deve servire la `dist/` di questo checkout.

## Copertura funzionale

| Area                          | Verifica                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campagne e mappe              | Nomi e collisioni, cartelle Git vuote, creazione locale, giorno/notte facoltativi, dimensioni incompatibili, byte originali                       |
| Individuazione delle campagne | Sorgenti e sottocartelle, equivalenza importazione/native, esclusione delle illustrazioni annidate dalle scelte, limiti di profondità             |
| Modello e riservatezza        | Migrazione, dati invalidi, identità duplicate, campi aggiuntivi privati, snapshot Player indipendenti                                             |
| Pin e trappole                | Varianti registrate, stati manuali, rettangoli/cerchi/poligoni, visibilità esplicita, trascinamento e nebbia                                      |
| Mappa e strumenti             | Porte e incontri privati, griglia, stanze, righello, camera bloccata, scala fisica, rotazione                                                     |
| Cronologia                    | Annulla/ripristina, raggruppamento, limiti, nebbia binaria, ripristini falliti e protezione degli asset                                           |
| Salvataggi                    | Ordine binari/metadati, salvataggi simultanei, modifiche durante una scrittura, quota locale, errori disco, abort e retry, cambio cartella        |
| Media                         | Anteprima privata, TV, ritorno alla mappa, SVG CSS/SMIL sotto la nebbia, errori e cancellazione, assenza di resurrezione al salvataggio           |
| Archivi                       | CRC32 e ZIP, fog/metadati correnti, media inutilizzati, dati mancanti e ripristino                                                                |
| Sincronizzazione              | Ordine degli snapshot e dei gesti, errori asincroni, chiusura canale, heartbeat, Player aperto prima del Master, seconda finestra Master bloccata |
| Recupero Player               | Snapshot corrotto, mappa con una sola variante, rifiuto di presentazioni appartenenti alla mappa precedente                                       |
| Interfaccia e PWA             | IT/EN, contenuti utente invariati, dialoghi, responsive, popup, riapertura offline                                                                |

`test:coverage` misura esclusivamente le esecuzioni dei test Node sui moduli importati. Le righe di DOM, IndexedDB, rendering e PWA vengono esercitate dai test Playwright e non sono conteggiate come coperte da questo report. La percentuale Node non rappresenta una copertura complessiva dell'app; non è una garanzia di assenza di bug.

## Automazione

`.github/workflows/check.yml` esegue `npm run check` su push e pull request usando Node 24 e Chromium. In caso di errore conserva i risultati browser per sette giorni. Il workflow verrà eseguito da GitHub dopo la pubblicazione delle modifiche.

Per diagnosticare un errore browser, Playwright conserva trace e contesto in `test-results/`:

```sh
npx playwright show-trace test-results/PERCORSO-DEL-TEST/trace.zip
```

## Verifiche manuali complementari

La scelta di una cartella tramite il dialogo del sistema operativo, il posizionamento su un secondo monitor e la misura fisica dei quadretti richiedono ancora una prova sul tavolo reale. I test automatici verificano i directory handle Chromium tramite OPFS e i calcoli della proiezione, senza pilotare i dialoghi nativi o misurare lo schermo.

## Misura ripetibile del rendering

Con `npm run preview` attivo dopo la build, esegui `node scripts/benchmark-render.mjs`. Lo script usa una campagna dimostrativa isolata e riporta il numero di ridisegni causati da 100 eventi sintetici del puntatore. Il tempo stampato riguarda il ciclo degli eventi: varia con macchina e browser, non misura gli FPS della sessione reale.
