# GitRealms — indicazioni per lo sviluppo

## Regola UI: modifica lo stato, poi salva

Preferire, dove possibile, meno pulsanti d’azione e più controlli che descrivono lo stato dell’elemento.

- Usare checkbox per caratteristiche indipendenti e combinabili (es. porta e trappola) e radio/select per stati alternativi (es. aperta, chiusa, bloccata).
- Raccogliere la configurazione dello stesso elemento in un unico pop-up, con un solo **Salva**. I controlli modificano una bozza; **Annulla** ed Esc la scartano.
- Applicare e sincronizzare lo stato ai giocatori soltanto dopo Salva, con una sola modifica annullabile. Non aggiungere pulsanti separati per ogni cambio di stato quando basta un controllo nel modulo.
- Tenere indipendenti meccanica e visibilità: aprire una porta non fa scattare una trappola; rivelare la porta non rivela la trappola. Indicare chiaramente cosa vedono i giocatori.
- Mostrare soltanto i campi pertinenti alle caratteristiche abilitate e raccogliere i dettagli meno frequenti in sezioni espandibili.
- Riservare i pulsanti alle operazioni che richiedono un’azione distinta: disegnare, allineare, importare, esportare, eliminare o navigare. Se un’operazione applica prima la bozza, dirlo nel testo (es. **Salva e disegna area**).

Questa è una preferenza di progettazione, non un obbligo di convertire indiscriminatamente ogni strumento esistente: interazioni dirette con la mappa, pennello e navigazione devono restare pratiche.
