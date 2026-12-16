# GitRealms — indicazioni per lo sviluppo

## Regola UI: modifica lo stato, poi salva

Preferire, dove possibile, meno pulsanti d’azione e più controlli che descrivono lo stato dell’elemento.

- Usare checkbox per caratteristiche facoltative (es. trappola associata a una porta) e radio/select per stati alternativi (es. aperta, chiusa, bloccata).
- Raccogliere la configurazione dello stesso elemento in un unico drawer lato DM, con un solo **Salva**. I controlli modificano una bozza; **Annulla** e la X la scartano. I modal non si chiudono con clic sullo spazio vuoto o sullo sfondo, né con Esc; i menu e i gesti sulla mappa mantengono Esc.
- Applicare e sincronizzare lo stato ai giocatori soltanto dopo Salva, con una sola modifica annullabile. Non aggiungere pulsanti separati per ogni cambio di stato quando basta un controllo nel modulo.
- Tenere indipendenti meccanica e visibilità: aprire una porta non fa scattare una trappola; rivelare la porta non rivela la trappola. Indicare chiaramente cosa vedono i giocatori.
- Mostrare soltanto i campi pertinenti alle caratteristiche abilitate e raccogliere i dettagli meno frequenti in sezioni espandibili.
- Riservare i pulsanti alle operazioni che richiedono un’azione distinta: disegnare, allineare, importare, esportare, eliminare o navigare. Se un’operazione applica prima la bozza, dirlo nel testo (es. **Salva e disegna area**).

Questa è una preferenza di progettazione, non un obbligo di convertire indiscriminatamente ogni strumento esistente: interazioni dirette con la mappa, pennello e navigazione devono restare pratiche.

## Interazioni dirette sulla mappa

- Con Seleziona, un clic seleziona senza aprire schede; trascinare sposta l’elemento e le maniglie ne regolano la geometria. Lo strumento Porta crea nuovi elementi.
- Configurazione e consultazione si aprono con un comando esplicito (doppio clic, Modifica, Invio o elenco laterale).
- Nebbia e schede aperte devono impedire spostamenti accidentali degli oggetti. Le modifiche geometriche dirette vengono salvate al rilascio e supportano annulla/ripristina.
- Lo strumento Porta mantiene sempre una porta, con trappola facoltativa. Una trappola autonoma si crea con Trappola: prima si disegna il poligono, poi si apre la configurazione. Il salvataggio crea insieme elemento e area; Annulla non lascia residui.
- Evitare titoli e comandi duplicati: una sola barra della mappa raccoglie selezione, conteggio, caricamento, annulla/ripristina, toggle sole/luna e controlli TV. Immagini e animazioni si apre dalla navigazione laterale. I pulsanti devono indicare l’azione tramite tooltip, anche quando mostrano soltanto un’icona.

- Rivela/Copri nebbia condividono il toggle Poligono/Pennello nelle impostazioni sotto la mappa. I poligoni sono operazioni sulla nebbia, non elementi persistenti. La bozza resta privata e si applica alla conferma con un solo passo annullabile. Stanze legacy restano nei dati per compatibilità, senza strumenti, elenchi o contorni nella UI.

## Taccuino e schede

- Le informazioni sono schede private a livello di campagna, collegate ai pin tramite identità stabile. Non duplicare la scheda quando lo stesso NPC appare su più mappe. Distinguere descrizione di riferimento e fatti attuali; nessun avanzamento automatico della trama.
- Drawer sovrapposto, largo circa metà finestra, testo principale a 16 px, espansione facoltativa e quattro tab: Scheda, Situazione, Materiali, Legami. L’apertura non cambia l’inquadratura. Salva/Annulla sempre raggiungibili; una sola bozza tra le tab.
- I file caricati nella bozza entrano nella campagna solo al salvataggio. Immagini e PDF si mostrano con un comando esplicito dalla scheda. Trasmettere solo il file scelto; nessuna informazione dell’NPC. Il comando per chiudere la presentazione resta raggiungibile anche col drawer aperto.
- Atteggiamenti NPC: amichevole verde ✦, neutrale azzurro ●, ostile rosso ◆; colore e simbolo insieme, solo al Master.

- Creazione distinta in Aggiungi pin (NPC, Creatura, Porta, Tesoro, Pericolo, Info) e Aggiungi area (Trappola, Area incantesimo). Tesoro è uno scrigno privato, senza passare dalla trappola.
- I pin NPC e creatura dipendono dall’atteggiamento: ostile = teschio con bordo rosso, neutrale = omino con bordo azzurro, amichevole = omino con bordo verde. Non usare avatar nei pin; i ritratti restano nella scheda e nella presentazione esplicita. La condivisione sulla mappa Player richiede consenso e Salva: solo un simbolo neutrale e la posizione, coperti dalla nebbia, senza atteggiamento o dati privati.

- Creazione e modifica usano drawer destri con larghezza e tipografia coerenti con il taccuino, intestazione e azioni fisse, solo contenuto scorrevole ed espansione esplicita. Anche bestiario, importazione e conferme seguono questa presentazione. Trappole e animazioni non hanno un pannello rapido separato: lo stato si modifica nella bozza e si salva.

- Dietro lo schermo, taccuino e drawer di creazione/modifica condividono larghezza, tipografia e componenti di cornice. I comandi per chiudere un drawer usano sempre la X. Le anteprime di Immagini e animazioni conservano le proporzioni originali.
