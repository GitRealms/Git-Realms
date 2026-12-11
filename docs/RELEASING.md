# Versioni, tag e release

GitRealms parte dalla versione **0.0.1**. Le versioni usano tre numeri, senza prefissi o suffissi: `MAJOR.MINOR.PATCH`. Il tag corrispondente aggiunge `v`: `v0.0.1`.

La versione iniziale `1.0.0` nei metadati precedenti era un valore di progetto, mai pubblicato come tag o release. La prima release ufficiale sarà `v0.0.1`.

## Preparare una versione

Lavora su un branch e scegli il numero nella PR. Usa npm per mantenere coerenti `package.json` e `package-lock.json`:

```sh
npm version patch --no-git-tag-version
```

Da `0.0.1` questo prepara `0.0.2`. Per una nuova funzionalità puoi usare `minor`, oppure scegliere esplicitamente un numero:

```sh
npm version 0.1.0 --no-git-tag-version
npm run version:check
npm run check
```

`--no-git-tag-version` aggiorna i file senza creare commit o tag locali. Committa entrambi i file nella PR. Non modificare la versione con `npm version` senza quel flag: i tag ufficiali vengono creati dal workflow.

La versione dell'app è indipendente dal campo `version` di `campaign.json`, che descrive il formato dei dati. Non cambiare lo schema delle campagne per un normale aggiornamento dell'app. Prima di `1.0.0` il progetto è in sviluppo; eventuali incompatibilità dei dati vanno comunque documentate e accompagnate dalle migrazioni necessarie.

## Dopo il merge

1. Il workflow **Checks** esegue tutte le verifiche sul commit di `main`.
2. Il workflow **Release** parte solo dopo il completamento riuscito di Checks per un push sul repository principale.
3. Verifica nuovamente che quel commit sia ancora l'attuale `main` e che la sua esecuzione Checks sia completata con successo.
4. Legge il numero da `package.json` e controlla che entrambi i valori radice del lockfile coincidano.
5. Crea `vVERSIONE` sul commit verificato e pubblica una normale GitHub Release con note generate dalle PR.

Il workflow non modifica `main`, non aggiorna autonomamente le versioni e usa il `GITHUB_TOKEN` fornito da GitHub Actions. Non servono PAT o GitHub App. La nuova release sarà visibile nella [pagina Releases](https://github.com/GitRealms/Git-Realms/releases).

Una PR che non cambia la versione, dopo che questa è stata pubblicata, non genera una seconda release. I tag esistenti non vengono spostati o cancellati. Una versione inferiore a un tag numerico già presente viene rifiutata. I completamenti CI relativi a un commit superato da un nuovo `main` vengono ignorati: sarà il controllo del nuovo commit a consentire la pubblicazione.

## Recuperare un errore

Il workflow **Release** può essere avviato anche da **Actions → Release → Run workflow**, scegliendo `main`. I controlli sul commit e sulla CI rimangono obbligatori.

Se il tag è stato creato ma la pubblicazione della release è fallita, un nuovo tentativo sullo stesso commit completa la pubblicazione senza spostare il tag. Se il tag punta a un commit diverso e manca la release, il workflow si ferma: controlla manualmente il tag prima di intervenire.

Se GitHub blocca la creazione di tag o release, verifica come owner le policy Actions dell'organizzazione e gli eventuali ruleset sui tag. Le protezioni di `main` restano attive e non vanno aggirate.

Le operazioni eseguite con `GITHUB_TOKEN` non attivano normalmente altri workflow per eventi push/tag/release. Quando aggiungeremo il deploy del minisito/PWA, lo collegheremo esplicitamente alla pipeline di pubblicazione, senza fare affidamento su un nuovo evento generato dal bot.

## Versione nel frontend

Il numero è visibile nel footer e nel manuale IT/EN. Nel manuale compare anche il commit della build, per distinguere aggiornamenti non ancora rilasciati. I dati sono incorporati da Vite: funzionano offline e non interrogano le API GitHub.

La cache PWA continua a usare l'hash del contenuto della build. Anche due build con la stessa versione possono quindi aggiornarsi correttamente. Per attivare un aggiornamento installato, chiudi tutte le finestre GitRealms e riaprile.
