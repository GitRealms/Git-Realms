# World API e server MCP

GitRealms espone un piccolo server MCP per aiutare un client AI a costruire il mondo senza scrivere direttamente nel modello interno.

Il server lavora su un `campaign.json` locale. Il browser continua a essere la fonte principale per IndexedDB e per la revisione visuale; questo adapter è il primo ponte per un client AI esterno. Le operazioni disponibili sono:

- `world_context`: mappe e identità del taccuino;
- `world_search`: ricerca di luoghi, NPC, oggetti e fatti;
- `world_preview`: valida una bozza e restituisce le modifiche senza salvare;
- `world_apply`: applica e salva una bozza atomica.

## Avvio

Con Node 24 o superiore:

```sh
GITREALMS_CAMPAIGN=/percorso/al/campaign.json npm run mcp:world
```

In alternativa il percorso può essere passato come primo argomento:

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

Questa prima versione non aggiorna ancora IndexedDB direttamente: il prossimo passo è collegare l'adapter al salvataggio locale dell'app, mantenendo lo stesso contratto della World API.
