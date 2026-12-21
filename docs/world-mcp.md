# World API e server MCP

GitRealms espone un piccolo server MCP per aiutare un client AI a costruire il mondo senza scrivere direttamente nel modello interno.

Quando viene avviato senza argomenti, il server apre anche un bridge HTTP solo su `127.0.0.1:38765`. Il Master aperto nel browser interroga questo bridge, usa la campagna presente in IndexedDB e chiede una conferma prima di ogni `world_apply`. Le operazioni disponibili sono:

- `world_context`: mappe e identità del taccuino;
- `world_search`: ricerca di luoghi, NPC, oggetti e fatti;
- `world_preview`: valida una bozza e restituisce le modifiche senza salvare;
- `world_apply`: applica e salva una bozza atomica.

## Avvio

Con Node 24 o superiore, avvia il server MCP senza specificare un file:

```sh
npm run mcp:world
```

Poi apri GitRealms nella vista Master aggiungendo `?mcp=1` all’indirizzo, per esempio `http://127.0.0.1:5173/?mcp=1`. Il bridge è locale e non espone porte sulla rete; senza questo parametro l’app non tenta alcuna connessione MCP.

Per usare il server in modalità autonoma su un file, il percorso può essere passato come primo argomento:

```sh
npm run mcp:world -- /percorso/al/campaign.json
```

Il processo usa JSON-RPC su stdin/stdout, una richiesta per riga. Non stampa log su stdout per non interferire con il protocollo.

## Flusso consigliato

1. Il client chiama `world_context` e `world_search`.
2. Costruisce una bozza con `create-entry`, `update-entry`, `link-entries` e `add-pin`.
3. Chiama `world_preview` e mostra le modifiche al Master.
4. Solo dopo la conferma chiama `world_apply`.

Ogni bozza viene applicata su una copia, validata con lo stesso parser usato dal caricamento di GitRealms e salvata con sostituzione atomica. Una bozza non valida non modifica il file.

In modalità autonoma il server non ha bisogno del browser. In modalità bridge, invece, IndexedDB resta la fonte autorevole: l’app aggiorna la campagna attiva e passa dal normale autosave, inclusa la cartella Git quando è collegata.
