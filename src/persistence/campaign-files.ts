import { readMediaDirectory } from '../features/media/media-assets.ts';
import { safeAssetPath, imageBlob } from '../features/media/media-paths.ts';
import { groupMapFiles, parseCampaign, reconcileCampaign } from '../domain/model.ts';
import type { DirectoryHandle, Session } from '../domain/types.ts';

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
  for (const [path, blob] of files) files.set(path, imageBlob(blob, path));
  const infos = groupMapFiles(files);
  if (!infos.length)
    throw new Error('Nessuna mappa trovata. Aggiungi immagini nella root o nella cartella maps.');
  const json = files.get('campaign.json');
  const backup = files.get('campaign.json.bak');
  const text = json ? await json.text() : null;
  let recoveredFromBackup = false;
  let parsed = null;
  if (text !== null) {
    try {
      parsed = parseCampaign(text);
    } catch (error) {
      if (!backup) throw error;
      parsed = parseCampaign(await backup.text());
      recoveredFromBackup = true;
    }
  } else if (backup) {
    parsed = parseCampaign(await backup.text());
    recoveredFromBackup = true;
  }
  // Native Files refer to a disk snapshot which becomes unreadable after a write.
  // Detach the metadata and fog that our own save queue will replace; map assets
  // remain lazy so opening a campaign does not copy every large image into RAM.
  if (text !== null)
    files.set(
      'campaign.json',
      new Blob([recoveredFromBackup ? JSON.stringify(parsed, null, 2) + '\n' : text], {
        type: 'application/json',
      }),
    );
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
  for (const entry of Object.values(campaign.journal || {}))
    for (const path of [...entry.materials, ...(entry.portrait ? [entry.portrait] : [])])
      if (!files.has(path)) throw new Error(`Materiale della scheda mancante: ${path}`);
  if (
    campaign.journal ||
    [...files.keys()].some((path) => path.startsWith('handouts/') && /\.pdf$/i.test(path))
  )
    campaign.version = 2;
  const fogs = new Map<string, Blob>();
  for (const [id, map] of Object.entries(campaign.maps)) {
    const file = files.get(map.fogFile);
    if (file) {
      const fog = new Blob([await file.arrayBuffer()], { type: file.type || 'image/png' });
      files.set(map.fogFile, fog);
      fogs.set(id, fog);
    }
  }
  return {
    localId: crypto.randomUUID(),
    campaign,
    files,
    fogs,
    handle,
    infos,
    demo: false,
    ...(recoveredFromBackup ? { recoveredFromBackup: true } : {}),
  };
}
export async function writeCampaignFile(
  handle: DirectoryHandle,
  path: string,
  value: string | Blob,
) {
  const parts = path.split('/');
  let directory = handle;
  for (const name of parts.slice(0, -1))
    directory = await directory.getDirectoryHandle(name, { create: true });
  const file = await directory.getFileHandle(parts.at(-1)!, { create: true });
  const stream = await file.createWritable();
  try {
    // Some File System Access implementations reject a Blob coming from a
    // different document/blob realm with "Failed to write blob". Serialize
    // binary assets to a buffer first; this is equivalent on disk and also
    // covers fog PNGs after a campaign was reloaded from the browser cache.
    await stream.write(
      typeof value === 'string'
        ? value
        : new Blob([await value.arrayBuffer()], { type: value.type }),
    );
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

export async function backupCampaignFile(handle: DirectoryHandle) {
  try {
    const file = await handle.getFileHandle('campaign.json');
    const current = await file.getFile();
    if (current.size) await writeCampaignFile(handle, 'campaign.json.bak', current);
  } catch (error) {
    if ((error as Error).name !== 'NotFoundError') throw error;
  }
}

export async function removeMediaFile(handle: DirectoryHandle, path: string) {
  if (!safeAssetPath(path, 'handouts') && !safeAssetPath(path, 'effects'))
    throw new Error('Percorso media non valido.');
  try {
    const parts = path.split('/');
    let directory = handle;
    for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part);
    await directory.removeEntry(parts.at(-1)!);
  } catch (error) {
    if ((error as Error).name !== 'NotFoundError') throw error;
  }
}

export async function removeCampaignFile(handle: DirectoryHandle, path: string) {
  const parts = path.split('/');
  const valid =
    parts.length === 1 || (parts.length === 2 && (parts[0] === 'maps' || parts[0] === 'state'));
  if (!valid || parts.some((part) => !part || part === '.' || part === '..'))
    throw new Error('Percorso della mappa non valido.');
  try {
    let directory = handle;
    for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part);
    await directory.removeEntry(parts.at(-1)!);
  } catch (error) {
    if ((error as Error).name !== 'NotFoundError') throw error;
  }
}
