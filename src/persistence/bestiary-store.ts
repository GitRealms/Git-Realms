import { parseBestiary, srdAttribution, withStarterPortraits, collectionFor } from '../bestiary.ts';
import type { BeastTemplate, BestiaryPack } from '../bestiary.ts';
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gitrealms-bestiary', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('creatures', { keyPath: 'id' });
      request.result.createObjectStore('credits');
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
                name: 'Bestiario personale',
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
export async function importBestiary(pack: BestiaryPack) {
  const valid = parseBestiary(pack);
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['creatures', 'credits'], 'readwrite');
      let conflict: Error | undefined;
      for (const entry of valid.entries) {
        const store = tx.objectStore('creatures');
        const request = store.get(entry.id);
        request.onsuccess = () => {
          const existing = request.result as BeastTemplate | undefined;
          const previous = existing && collectionFor(existing);
          if (previous && entry.collection && previous.id !== entry.collection.id) {
            conflict = new Error('Un’altra collection usa già questo ID. Nessun dato importato.');
            tx.abort();
            return;
          }
          store.put(entry);
        };
      }
      if (valid.attribution) tx.objectStore('credits').put(valid.attribution, valid.attribution);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(conflict || tx.error);
      tx.onabort = () =>
        reject(conflict || tx.error || new Error('Importazione bestiario interrotta.'));
    });
  } finally {
    db.close();
  }
}
export const saveBeast = (entry: BeastTemplate) =>
  importBestiary({
    format: 'gitrealms-bestiary',
    version: 1,
    name: 'Bestiario personale',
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
