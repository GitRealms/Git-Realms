import { readMediaDirectory } from './media.ts';
import { groupMapFiles, parseCampaign, reconcileCampaign } from './model.ts';
import type { DirectoryHandle, Session, SaveStatus } from './types.ts';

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

export async function readDirectory(handle: DirectoryHandle) {
  const files = new Map<string, Blob>();
  for await (const [name, entry] of handle.entries()) {
    if (entry.kind === 'file') files.set(name, await entry.getFile());
    else if (['maps', 'state'].includes(name)) {
      for await (const [sub, child] of entry.entries()) {
        if (child.kind === 'file') files.set(`${name}/${sub}`, await child.getFile());
      }
    }
  }
  for (const mode of ['handouts', 'effects'] as const)
    for (const [path, blob] of await readMediaDirectory(handle, mode)) files.set(path, blob);
  return loadFiles(files, handle.name, handle);
}
export function readFallback(fileList: FileList) {
  const files = new Map<string, Blob>();
  for (const file of fileList)
    files.set(file.webkitRelativePath.split('/').slice(1).join('/'), file);
  return loadFiles(files, fileList[0]?.webkitRelativePath.split('/')[0] || 'Campagna importata');
}
export async function loadFiles(
  files: Map<string, Blob>,
  name: string,
  handle: DirectoryHandle | null = null,
): Promise<Session> {
  const infos = groupMapFiles(files);
  if (!infos.length)
    throw new Error('Nessuna mappa trovata. Aggiungi immagini nella root o nella cartella maps.');
  const json = files.get('campaign.json');
  const parsed = json ? parseCampaign(await json.text()) : null;
  for (const info of infos) {
    const saved = parsed?.maps[info.id];
    if (saved?.fogInitialized && !files.has(saved.fogFile))
      throw new Error(
        `Manca ${saved.fogFile}. Ripristina il PNG della nebbia prima di aprire la campagna.`,
      );
  }
  const campaign = reconcileCampaign(parsed, infos, name);
  for (const info of infos)
    for (const effect of campaign.maps[info.id].effects)
      if (!files.has(effect.file)) throw new Error(`Animazione mancante: ${effect.file}`);
  const fogs = new Map<string, Blob>();
  for (const [id, map] of Object.entries(campaign.maps)) {
    if (files.has(map.fogFile)) fogs.set(id, files.get(map.fogFile)!);
  }
  return { localId: crypto.randomUUID(), campaign, files, fogs, handle, infos, demo: false };
}
async function write(handle: DirectoryHandle, path: string, value: string | Blob) {
  const parts = path.split('/');
  let directory = handle;
  for (const name of parts.slice(0, -1))
    directory = await directory.getDirectoryHandle(name, { create: true });
  const file = await directory.getFileHandle(parts.at(-1)!, { create: true });
  const stream = await file.createWritable();
  try {
    await stream.write(value);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

// One writer, immutable snapshots, and revision tracking prevent overlapping autosaves.
export class SaveQueue {
  snapshot: () => Promise<Session>;
  status: (status: SaveStatus, error?: unknown) => void;
  revision: number;
  saved: number;
  pending: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | null;
  writtenFogs = new Map<string, Blob>();
  lastHandle: DirectoryHandle | null = null;
  writtenAssets = new Map<string, Blob>();
  constructor({
    snapshot,
    status,
  }: {
    snapshot: () => Promise<Session>;
    status: (status: SaveStatus, error?: unknown) => void;
  }) {
    this.snapshot = snapshot;
    this.status = status;
    this.revision = 0;
    this.saved = 0;
    this.pending = null;
    this.timer = null;
  }
  dirty() {
    this.revision++;
    this.status('dirty');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(() => {}), 1000);
  }
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    if (this.pending) {
      await this.pending;
      if (this.saved < this.revision) return this.flush();
      return;
    }
    if (this.saved === this.revision) return;
    this.pending = this.run();
    try {
      await this.pending;
    } finally {
      this.pending = null;
    }
    if (this.saved < this.revision) return this.flush();
  }
  async run() {
    const revision = this.revision;
    this.status('saving');
    try {
      const session = await this.snapshot();
      await cacheSession(session);
      if (session.handle) {
        if (this.lastHandle !== session.handle) {
          this.writtenFogs.clear();
          this.writtenAssets.clear();
          this.lastHandle = session.handle;
        }
        for (const [path, blob] of session.pendingAssets || []) {
          if (this.writtenAssets.get(path) !== blob) {
            await write(session.handle, path, blob);
            this.writtenAssets.set(path, blob);
          }
        }
        for (const [id, blob] of session.fogs) {
          const map = session.campaign.maps[id];
          if (map && this.writtenFogs.get(id) !== blob) {
            await write(session.handle, map.fogFile, blob);
            this.writtenFogs.set(id, blob);
          }
        }
        // Metadata is committed last; binary fog never enters the JSON.
        await write(
          session.handle,
          'campaign.json',
          JSON.stringify(session.campaign, null, 2) + '\n',
        );
      }
      this.saved = revision;
      this.status(this.saved < this.revision ? 'dirty' : session.handle ? 'disk' : 'local');
    } catch (error) {
      this.status('error', error);
      throw error;
    }
  }
}

// Dependency-free ZIP (STORE). PNG is already compressed; no Base64 or external library.
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
export async function zipFiles(entries: [string, Blob][]) {
  const chunks: Uint8Array<ArrayBuffer>[] = [],
    directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const header = (size: number, magic: number): [Uint8Array<ArrayBuffer>, DataView] => {
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, magic, true);
    return [bytes, view];
  };
  for (const [name, blob] of entries) {
    const filename = new TextEncoder().encode(name);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const crc = crc32(bytes);
    const [local, lv] = header(30, 0x04034b50);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(12, 33, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, bytes.length, true);
    lv.setUint32(22, bytes.length, true);
    lv.setUint16(26, filename.length, true);
    chunks.push(local, filename, bytes);
    const [central, cv] = header(46, 0x02014b50);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(14, 33, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, bytes.length, true);
    cv.setUint32(24, bytes.length, true);
    cv.setUint16(28, filename.length, true);
    cv.setUint32(42, offset, true);
    directory.push(central, filename);
    offset += local.length + filename.length + bytes.length;
  }
  const size = directory.reduce((sum, b) => sum + b.length, 0);
  const [end, ev] = header(22, 0x06054b50);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: 'application/zip' });
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
