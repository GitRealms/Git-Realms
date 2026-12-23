import type { DirectoryHandle, RecoverySnapshot, Session } from '../domain/types.ts';

const db = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('gitrealms-local', 2);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains('session')) database.createObjectStore('session');
      if (!database.objectStoreNames.contains('meta')) database.createObjectStore('meta');
      req.transaction
        ?.objectStore('meta')
        .put({ schemaVersion: 2, migratedAt: Date.now() }, 'schema');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
export async function cacheSession(value: Session) {
  const cached: Session | RecoverySnapshot =
    value.handle || value.reconnectHandle
      ? {
          kind: 'recovery',
          localId: value.localId,
          campaign: value.campaign,
          sourceName: value.handle?.name || value.reconnectHandle?.name || value.campaign.name,
          pendingAssets: new Map(value.pendingAssets || []),
          pendingFogs: new Map(value.pendingFogs || []),
          reconnectHandle: value.handle || value.reconnectHandle || null,
        }
      : value;
  const database = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['session', 'meta'], 'readwrite');
      tx.objectStore('session').put(cached, 'current');
      if (value.localId && !value.demo && !value.handle && !value.reconnectHandle)
        tx.objectStore('session').put(cached, `local:${value.localId}`);
      tx.objectStore('meta').put({ schemaVersion: 2, updatedAt: Date.now() }, 'schema');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Salvataggio locale interrotto.'));
    });
  } finally {
    database.close();
  }
}
export async function cachedSession(): Promise<Session | RecoverySnapshot | undefined> {
  const database = await db();
  try {
    return await new Promise<Session | RecoverySnapshot | undefined>((resolve, reject) => {
      const req = database.transaction('session').objectStore('session').get('current');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    database.close();
  }
}
export async function clearCachedSession() {
  if (typeof indexedDB === 'undefined') return;
  const database = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('session', 'readwrite');
      tx.objectStore('session').delete('current');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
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
