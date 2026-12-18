import { parseBestiary } from './bestiary.ts';
import { parseItemCatalog } from './item-catalog.ts';
import { parseSpellCatalog } from './spell-catalog.ts';
import { tr } from './i18n.ts';
import { parseDeityCatalog } from './deity-catalog.ts';

const source =
  'https://raw.githubusercontent.com/GitRealms/DnD-Database/33ffbdbaf41fa9c0cdf8b983594b6538b930ec7f/packages/DND-Database.json';
const downloadSize = 43_219_915;

export function parseDatabase(data: unknown) {
  const bundle = data as {
    format?: string;
    version?: number;
    bestiary?: unknown;
    items?: unknown;
    spells?: unknown;
    deities?: unknown;
  };
  if (bundle?.format !== 'gitrealms-database' || bundle.version !== 1)
    throw new Error(tr('Formato JSON del database non supportato.'));
  return {
    creatures: parseBestiary(bundle.bestiary),
    items: parseItemCatalog(bundle.items),
    spells: bundle.spells === undefined ? undefined : parseSpellCatalog(bundle.spells),
    deities: bundle.deities === undefined ? undefined : parseDeityCatalog(bundle.deities),
  };
}

export async function fetchDatabase(onProgress: (progress: number | 'validate') => void) {
  let received = 0;
  let data: unknown;
  try {
    const response = await fetch(source);
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const total = Number(response.headers.get('content-length')) || downloadSize;
    const monitor = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, stream) {
        received += chunk.byteLength;
        onProgress(Math.min(100, Math.floor((received / total) * 100)));
        stream.enqueue(chunk);
      },
    });
    data = await new Response(response.body.pipeThrough(monitor)).json();
  } catch {
    throw new Error(tr('Impossibile scaricare il database. Controlla la connessione e riprova.'));
  }
  onProgress('validate');
  const catalog = parseDatabase(data);
  if (!catalog.spells || !catalog.deities)
    throw new Error(tr('Il database completo deve includere incantesimi e divinità.'));
  return catalog;
}
