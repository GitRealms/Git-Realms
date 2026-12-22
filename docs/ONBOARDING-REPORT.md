# Verifica onboarding: dal sito alla prima sessione

Data verifica: 22 dicembre 2026  
Versione applicazione: 0.6.0 (lavoro locale non pubblicato)

## Obiettivo

Un nuovo DM deve poter passare dalla pagina GitRealms a una scena originale,
capire il modello locale-first e arrivare a una breve prova al tavolo senza
toccare le campagne personali.

Le campagne personali, incluso `Realms/Daggerford`, non sono state modificate,
migrate o pubblicate. La nuova esperienza usa esclusivamente
`public/assets/onboarding/` nell’applicazione.

## Percorso verificato

|   # | Passaggio                                             | Esito                                                                            |
| --: | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
|   1 | Leggere dal sito che GitRealms è per il tavolo fisico | OK: il sito descrive Master, TV/proiettore e miniature fisiche                   |
|   2 | Aprire l’app dal sito                                 | OK: link alla PWA già presente                                                   |
|   3 | Arrivare alla schermata iniziale                      | OK: nessuna campagna personale viene caricata automaticamente                    |
|   4 | Scegliere `Prima sessione guidata`                    | OK                                                                               |
|   5 | Vedere un mondo e una scena originali                 | OK: Brumavia / Piazza delle Lanterne                                             |
|   6 | Riconoscere il contesto della sessione                | OK: `La lanterna scomparsa`                                                      |
|   7 | Aprire gli elementi della mappa                       | OK: porta e goblin sono già posizionati                                          |
|   8 | Consultare il collegamento al database                | OK: il goblin è una creatura SRD salvata nello snapshot della campagna           |
|   9 | Aprire gli appunti privati del DM                     | OK: descrizione e informazioni riservate restano nel drawer                      |
|  10 | Aprire la finestra Player/TV                          | OK: il sipario iniziale nasconde la scena                                        |
|  11 | Verificare che il segreto non trapeli                 | OK: il payload pubblico non contiene il goblin riservato                         |
|  12 | Aprire un pin della scena                             | OK: il pin del tabellone porta agli appunti del luogo                            |
|  13 | Mostrare un handout scelto                            | OK: il materiale viene presentato esplicitamente alla TV                         |
|  14 | Capire dove proseguire                                | OK: la pagina e il manuale spiegano mappe, database, salvataggio ed esportazione |

## Interventi effettuati

- Aggiunta una piccola avventura originale e isolata: `La lanterna di Brumavia`.
- Aggiunte una mappa SVG originale e un handout SVG originale.
- Aggiunto il pulsante di prima sessione nella schermata iniziale e nel menu
  campagna.
- Reso il caricamento della demo riutilizzabile per più pacchetti bundled,
  includendo automaticamente i materiali collegati al diario.
- Aggiunto un test browser che verifica scena, privacy Player e presentazione
  dell’handout.
- Aggiornata la sezione “Come funziona” del sito in italiano e inglese con il
  percorso della prima sessione.

## Verifiche automatiche

Eseguite con esito positivo nell’app:

- `npm run typecheck`
- `npm run typecheck:tests`
- `npm run lint`
- `npm run format:check`
- `npm test` — 106 test superati
- `npm run build`
- Playwright: demo pubblica Valdombra e prima sessione guidata superate

Il test Playwright usa un profilo browser nuovo e due finestre reali dello
stesso browser per esercitare anche il confine Master/Player.

## Verifiche manuali ancora necessarie

Prima del merge o della pubblicazione vanno controllati manualmente:

1. apertura del sito pubblicato e click del collegamento all’app;
2. selezione della cartella su macOS/Windows/Linux tramite il dialogo del
   sistema operativo;
3. installazione PWA e riapertura offline;
4. spostamento della finestra Player su TV/proiettore e leggibilità a distanza;
5. salvataggio su una cartella reale, riapertura e commit Git;
6. verifica responsive su un telefono reale.

## Stato e limite deliberato

Le modifiche sono locali e non sono state eseguite operazioni di push, PR,
tag, release o pubblicazione. Il sito continua a puntare alla revisione
pubblicata dell’app 0.5.1; perché il pulsante guidato compaia anche nel sito
pubblico, l’applicazione dovrà prima essere integrata e poi il sito dovrà
essere rigenerato contro quella revisione. Questa è una sequenza di rilascio,
non un blocco del codice locale verificato qui.
