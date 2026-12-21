import { parseBestiary } from './bestiary.ts';
import { parseItemCatalog } from './item-catalog.ts';
import { parseSpellCatalog } from './spell-catalog.ts';
import { tr } from '../../ui/i18n.ts';
import { parseDeityCatalog } from './deity-catalog.ts';
import type { BestiaryPack } from './bestiary.ts';
import type { ItemCatalog } from './item-catalog.ts';
import type { SpellCatalog } from './spell-catalog.ts';
import type { DeityCatalog } from './deity-catalog.ts';

const source =
  'https://raw.githubusercontent.com/GitRealms/DnD-Database/a1d9858e27f13419c3b292baa43c32464277be67/packages/DND-Database.json';
const downloadSize = 43_219_915;
export const databaseSchemaVersion = 1;

export interface DatabaseSource {
  url: string;
  revision?: string;
}

export interface DatabaseCatalog {
  format: 'gitrealms-database';
  version: typeof databaseSchemaVersion;
  name: string;
  source?: DatabaseSource;
  creatures: BestiaryPack;
  items: ItemCatalog;
  spells?: SpellCatalog;
  deities?: DeityCatalog;
}

function validSource(value: unknown): value is DatabaseSource {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const source = value as DatabaseSource;
  return (
    typeof source.url === 'string' &&
    source.url.length <= 2048 &&
    URL.canParse(source.url) &&
    new URL(source.url).protocol === 'https:' &&
    (source.revision === undefined ||
      (typeof source.revision === 'string' && /^[A-Za-z0-9._/-]{1,200}$/.test(source.revision)))
  );
}

export function parseDatabase(data: unknown): DatabaseCatalog {
  const bundle = data as {
    format?: string;
    version?: number;
    name?: unknown;
    source?: unknown;
    bestiary?: unknown;
    items?: unknown;
    spells?: unknown;
    deities?: unknown;
  };
  if (bundle?.format !== 'gitrealms-database' || bundle.version !== databaseSchemaVersion)
    throw new Error(tr('Formato JSON del database non supportato.'));
  if (
    (bundle.name !== undefined && (typeof bundle.name !== 'string' || bundle.name.length > 200)) ||
    (bundle.source !== undefined && !validSource(bundle.source))
  )
    throw new Error(tr('Metadati del database non validi. Nessun dato importato.'));
  return {
    format: 'gitrealms-database',
    version: databaseSchemaVersion,
    name:
      typeof bundle.name === 'string' && bundle.name.trim() ? bundle.name : 'GitRealms Database',
    ...(bundle.source ? { source: bundle.source } : {}),
    creatures: parseBestiary(bundle.bestiary),
    items: parseItemCatalog(bundle.items),
    spells: bundle.spells === undefined ? undefined : parseSpellCatalog(bundle.spells),
    deities: bundle.deities === undefined ? undefined : parseDeityCatalog(bundle.deities),
  };
}

export function serializeDatabase(catalog: DatabaseCatalog) {
  return {
    format: catalog.format,
    version: catalog.version,
    name: catalog.name,
    ...(catalog.source ? { source: catalog.source } : {}),
    bestiary: catalog.creatures,
    items: catalog.items,
    ...(catalog.spells ? { spells: catalog.spells } : {}),
    ...(catalog.deities ? { deities: catalog.deities } : {}),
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
  const catalog = parseDatabase({
    ...(data as object),
    name: 'D&D Database',
    source: { url: source, revision: source.split('/').at(-2) },
  });
  if (!catalog.spells) throw new Error(tr('Il database completo deve includere gli incantesimi.'));
  return catalog;
}
