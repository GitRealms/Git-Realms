# Ritratti del bestiario

Generati con lo strumento integrato imagegen. Un file per creatura; gli originali dell’utente restano invariati. Ogni ritratto condivide pittura fantasy tradizionale, formato quadrato, soggetto leggibile, senza testo o cornici. Ambiente, posa, colori, anatomia ed equipaggiamento cambiano per ciascuna creatura. Sono ritratti delle schede, non miniature digitali aggiunte automaticamente sulla TV.

Prompt comune: Use case: stylized-concept. A square painted fantasy RPG bestiary portrait, hand-painted dark fantasy illustration with visible brushwork and naturalistic anatomy, classic late-1990s computer RPG character portrait feel. One creature only, strongly readable silhouette and distinctive face, appropriate clothing or natural anatomy. Detailed subject, softer contextual environment. No text, labels, frame, interface, watermark, repeated leather shoulder armor or repeated torchlit stone arch backdrop. Non-graphic fantasy imagery. 1024x1024.

Soggetti e ambienti: vedi manifest.json in questa cartella (ID stabili del bestiario).

I WebP a 512×512 sono ottimizzati per la distribuzione offline. Gli originali generati restano nella directory di imagegen dell’utente. `scripts/bestiary-portraits.ts` prepara i ritratti portabili in un modulo dati separato, caricato al bisogno. Il JSON esportato dal bestiario contiene gli avatar incorporati: non dipende da URL esterni. Le importazioni precedenti della base ottengono i ritratti mancanti quando il catalogo viene riaperto; un avatar personale o una rimozione esplicita vengono rispettati.
