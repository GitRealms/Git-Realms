import { parseBestiary } from './bestiary.ts';
import { parseItemCatalog } from './item-catalog.ts';
import { parseSpellCatalog } from './spell-catalog.ts';
import { tr } from './i18n.ts';

const source =
  'https://raw.githubusercontent.com/GitRealms/DnD-Database/1c9f2fda0a0507cbeaae16e238254cbf058d0fc5/packages/DND-Database.json';
const downloadSize = 43_205_596;

export function parseDatabase(data: unknown) {
  const bundle = data as {
    format?: string;
    version?: number;
    bestiary?: unknown;
    items?: unknown;
    spells?: unknown;
  };
  if (bundle?.format !== 'gitrealms-database' || bundle.version !== 1)
    throw new Error(tr('Formato JSON del database non supportato.'));
  return {
    creatures: parseBestiary(bundle.bestiary),
    items: parseItemCatalog(bundle.items),
    spells: bundle.spells === undefined ? undefined : parseSpellCatalog(bundle.spells),
  };
}

export async function fetchDatabase(onProgress: (progress: number | 'validate') => void) {
  let received = 0;
  let data: unknown;
  try {
    const response = await fetch(source);
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const monitor = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, stream) {
        received += chunk.byteLength;
        onProgress(Math.min(100, Math.floor((received / downloadSize) * 100)));
        stream.enqueue(chunk);
      },
    });
    data = await new Response(response.body.pipeThrough(monitor)).json();
  } catch {
    throw new Error(tr('Impossibile scaricare il database. Controlla la connessione e riprova.'));
  }
  onProgress('validate');
  const catalog = parseDatabase(data);
  if (!catalog.spells) throw new Error(tr('Il database completo deve includere gli incantesimi.'));
  return catalog;
}
