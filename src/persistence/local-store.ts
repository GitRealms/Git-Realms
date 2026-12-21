import type { DirectoryHandle, Session } from '../domain/types.ts';

const db = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('gitrealms-local', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('session');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
export async function cacheSession(value: Session) {
  const database = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('session', 'readwrite');
      tx.objectStore('session').put(value, 'current');
      if (value.localId && !value.demo && !value.handle && !value.reconnectHandle)
        tx.objectStore('session').put(value, `local:${value.localId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Salvataggio locale interrotto.'));
    });
  } finally {
    database.close();
  }
}
export async function cachedSession() {
  const database = await db();
  try {
    return await new Promise<Session | undefined>((resolve, reject) => {
      const req = database.transaction('session').objectStore('session').get('current');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    database.close();
  }
}
export async function localCampaigns(): Promise<{ id: string; name: string }[]> {
  const database = await db();
  try {
    return await new Promise((resolve, reject) => {
      const entries: { id: string; name: string }[] = [];
      const request = database
        .transaction('session')
        .objectStore('session')
        .openCursor(IDBKeyRange.bound('local:', 'local:\uffff'));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(entries.sort((a, b) => a.name.localeCompare(b.name, 'it')));
          return;
        }
        const value = cursor.value as Session;
        entries.push({ id: String(cursor.key).slice(6), name: value.campaign.name });
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}
export async function readLocalCampaign(id: string): Promise<Session | undefined> {
  const database = await db();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction('session').objectStore('session').get(`local:${id}`);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}
export async function rememberSource(handle: DirectoryHandle) {
  const database = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('session', 'readwrite');
      tx.objectStore('session').put(handle, 'source');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}
export async function rememberedSource(): Promise<DirectoryHandle | undefined> {
  const database = await db();
  try {
    return await new Promise((resolve, reject) => {
      const req = database.transaction('session').objectStore('session').get('source');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    database.close();
  }
}
