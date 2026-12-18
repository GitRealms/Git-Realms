import { parseSpellCatalog } from '../spell-catalog.ts';
import type { SpellCatalog } from '../spell-catalog.ts';
import { parseItemCatalog } from '../item-catalog.ts';
import type { ItemCatalog } from '../item-catalog.ts';
import { parseDeityCatalog } from '../deity-catalog.ts';
import type { DeityCatalog } from '../deity-catalog.ts';
import { parseBestiary, srdAttribution, withStarterPortraits, collectionFor } from '../bestiary.ts';
import type { BeastTemplate, BestiaryPack } from '../bestiary.ts';
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gitrealms-bestiary', 2);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        request.result.createObjectStore('creatures', { keyPath: 'id' });
        request.result.createObjectStore('credits');
      }
      request.result.createObjectStore('items');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
export async function readBestiary(): Promise<BestiaryPack> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['creatures', 'credits']);
      const creatures = tx.objectStore('creatures').getAll();
      const credits = tx.objectStore('credits').getAll();
      tx.oncomplete = () => {
        try {
          resolve(
            withStarterPortraits(
              parseBestiary({
                format: 'gitrealms-bestiary',
                version: 1,
                name: 'Database personale',
                entries: creatures.result,
                attribution: [...new Set([srdAttribution, ...credits.result])].join('\n\n'),
              }),
            ),
          );
        } catch (error) {
          reject(error);
        }
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
/** Validate everything before the transaction. Imports update matching IDs atomically. */
export async function importBestiary(
  pack: BestiaryPack | undefined,
  catalog?: ItemCatalog,
  spells?: SpellCatalog,
  mode: 'replace' | 'merge' = 'replace',
  deities?: DeityCatalog,
  replaceCatalogs = false,
) {
  const valid = pack && parseBestiary(pack);
  const items = catalog && parseItemCatalog(catalog);
  const spellPack = spells && parseSpellCatalog(spells);
  const deityPack = deities && parseDeityCatalog(deities);
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['creatures', 'credits', 'items'], 'readwrite');
      let conflict: Error | undefined;
      for (const entry of valid?.entries ?? []) {
        const store = tx.objectStore('creatures');
        const request = store.get(entry.id);
        request.onsuccess = () => {
          const existing = request.result as BeastTemplate | undefined;
          const previous = existing && collectionFor(existing);
          const migrating =
            entry.collection?.id === 'DND' && entry.originCollection?.id === previous?.id;
          if (previous && entry.collection && previous.id !== entry.collection.id && !migrating) {
            conflict = new Error('Un’altra collection usa già questo ID. Nessun dato importato.');
            tx.abort();
            return;
          }
          if (mode === 'merge' && existing) {
            if (migrating)
              store.put({
                ...existing,
                originCollection: entry.originCollection,
                collection: entry.collection,
              });
          } else store.put(entry);
        };
      }
      if (valid?.attribution) tx.objectStore('credits').put(valid.attribution, valid.attribution);
      const itemStore = tx.objectStore('items');
      if (replaceCatalogs) {
        itemStore.delete('catalog');
        itemStore.delete('spells');
        itemStore.delete('deities');
      }
      if (items && mode === 'merge') {
        const request = itemStore.get('catalog');
        request.onsuccess = () => {
          try {
            const previous = request.result as ItemCatalog | undefined;
            const byId = new Map(items.entries.map((entry) => [entry.id, entry]));
            for (const entry of previous?.entries ?? []) byId.set(entry.id, entry);
            const merged = parseItemCatalog({
              ...items,
              name: previous?.name || items.name,
              attribution: previous?.attribution.includes(items.attribution)
                ? previous.attribution
                : [previous?.attribution, items.attribution].filter(Boolean).join('\n\n'),
              entries: [...byId.values()],
            });
            itemStore.put(merged, 'catalog');
          } catch (error) {
            conflict = error as Error;
            tx.abort();
          }
        };
      } else if (items) itemStore.put(items, 'catalog');
      if (spellPack) itemStore.put(spellPack, 'spells');
      if (deityPack) itemStore.put(deityPack, 'deities');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(conflict || tx.error);
      tx.onabort = () =>
        reject(conflict || tx.error || new Error('Importazione del database interrotta.'));
    });
  } finally {
    db.close();
  }
}
export const saveBeast = (entry: BeastTemplate) =>
  importBestiary({
    format: 'gitrealms-bestiary',
    version: 1,
    name: 'Database personale',
    attribution: '',
    entries: [entry],
  });
export async function deleteBeast(id: string) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('creatures', 'readwrite');
      tx.objectStore('creatures').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const readItemCatalog = () => readLibraryValue<ItemCatalog>('catalog');
export const readSpellCatalog = () => readLibraryValue<SpellCatalog>('spells');
export const readDeityCatalog = () => readLibraryValue<DeityCatalog>('deities');

async function readLibraryValue<T>(key: string): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('items').objectStore('items').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
