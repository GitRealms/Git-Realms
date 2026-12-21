import { groupMapFiles } from '../model.ts';
import { staticImage, imageBlob } from '../../features/media/media-paths.ts';
import { Fog, loadImage } from '../../features/maps/renderer.ts';
import { loadFiles } from '../../persistence/storage.ts';
import type { DirectoryHandle, Session } from '../types.ts';

export interface CampaignDraft {
  name: string;
  mode: 'blank' | 'images';
  maps: Map<string, Blob>;
  columns: number;
  rows: number;
  meters: number;
  curtain: boolean;
  blankTitle?: string;
}
export function campaignName(value: string) {
  const name = value.trim().normalize('NFC');
  if (
    !name ||
    name.length > 80 ||
    name.startsWith('.') ||
    /[<>:"/\\|?*]/.test(name) ||
    [...name].some((c) => c.charCodeAt(0) < 32) ||
    /[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(name)
  )
    throw new Error('Scegli un nome da 1 a 80 caratteri, senza simboli riservati o punti finali.');
  return name;
}
export function initialMapFiles(files: Iterable<File>) {
  const maps = new Map<string, Blob>(),
    names = new Set<string>(),
    phases = new Set<string>();
  for (const file of files) {
    if (
      !staticImage(file.name) ||
      file.name.startsWith('.') ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(file.name) ||
      /[<>:"/\\|?*]/.test(file.name) ||
      [...file.name].some((c) => c.charCodeAt(0) < 32)
    )
      throw new Error(
        'Le mappe devono essere immagini PNG, JPEG, WebP, AVIF o SVG con nomi compatibili con il filesystem.',
      );
    const name = file.name.normalize('NFC'),
      path = `maps/${name}`;
    if (names.has(name.toLocaleLowerCase('en')))
      throw new Error('Due mappe hanno lo stesso nome. Rinomina uno dei file.');
    const info = groupMapFiles(new Map([[path, file]]))[0];
    if (!info?.id) throw new Error('Nome file della mappa non valido.');
    const phase = info.sources.day ? 'day' : 'night',
      key = `${info.id.toLocaleLowerCase('en')}:${phase}`;
    if (phases.has(key))
      throw new Error(
        'Più immagini per la stessa mappa e illuminazione. Usa una sola variante giorno e una notte.',
      );
    names.add(name.toLocaleLowerCase('en'));
    phases.add(key);
    maps.set(path, file);
  }
  return maps;
}
export async function prepareCampaign(draft: CampaignDraft): Promise<Session> {
  const name = campaignName(draft.name);
  if (
    ![draft.columns, draft.rows].every((n) => Number.isInteger(n) && n >= 5 && n <= 80) ||
    !Number.isFinite(draft.meters) ||
    draft.meters < 0.1 ||
    draft.meters > 1000
  )
    throw new Error('Imposta una griglia da 5 a 80 quadretti per lato e una distanza valida.');
  const files = new Map(draft.maps);
  for (const [path, blob] of files) files.set(path, imageBlob(blob, path));
  if (draft.mode === 'blank') {
    files.clear();
    const width = draft.columns * 60,
      height = draft.rows * 60;
    files.set(
      'maps/01_tavolo_vuoto.svg',
      new Blob(
        [
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#c9cfb8"/></svg>`,
        ],
        { type: 'image/svg+xml' },
      ),
    );
  }
  const infos = groupMapFiles(files);
  if (!infos.length) throw new Error('Aggiungi almeno una mappa oppure scegli il tavolo vuoto.');
  const sizes = new Map<string, [number, number]>(),
    queue = [...files];
  const validate = async () => {
    while (queue.length) {
      const [path, blob] = queue.shift()!;
      const image = await loadImage(blob);
      sizes.set(path, [image.naturalWidth, image.naturalHeight]);
    }
  };
  await Promise.all([validate(), validate()]);
  for (const info of infos)
    if (
      info.sources.day &&
      info.sources.night &&
      JSON.stringify(sizes.get(info.sources.day)) !== JSON.stringify(sizes.get(info.sources.night))
    )
      throw new Error('Le varianti giorno e notte devono avere le stesse dimensioni.');
  const session = await loadFiles(files, name);
  session.campaign.name = name;
  session.campaign.curtain = draft.curtain;
  session.pendingAssets = new Map(files);
  if (draft.mode === 'blank') {
    const map = session.campaign.maps[session.campaign.activeMap];
    map.title = draft.blankTitle || 'Tavolo vuoto';
    Object.assign(map.grid, {
      visible: true,
      meters: draft.meters,
      color: '#34442d',
      opacity: 0.45,
    });
    const fog = new Fog(draft.columns * 60, draft.rows * 60);
    fog.fill(false);
    session.fogs.set(session.campaign.activeMap, await fog.blob());
    map.fogInitialized = true;
  }
  return session;
}
export async function attachCampaignFolder(
  session: Session,
  parent: DirectoryHandle,
  useSelectedFolder: boolean,
) {
  let directory = parent;
  if (useSelectedFolder) {
    for await (const [name] of directory.entries()) {
      if (
        !/^(\.git|\.gitignore|\.gitattributes|\.DS_Store|readme(?:\.[^/]+)?|licen[cs]e(?:\.[^/]+)?)$/i.test(
          name,
        )
      )
        throw new Error(
          'La cartella contiene già dati. Scegli una cartella vuota o crea una nuova sottocartella.',
        );
    }
  } else {
    for await (const [name, entry] of parent.entries()) {
      let campaignFolder = name === 'campaign.json' || (entry.kind === 'file' && staticImage(name));
      if (name === 'maps' && entry.kind === 'directory') {
        for await (const [file, child] of entry.entries())
          if (child.kind === 'file' && staticImage(file)) campaignFolder = true;
      }
      if (campaignFolder)
        throw new Error(
          'La destinazione è già una campagna. Scegli la cartella che contiene le campagne o una cartella vuota.',
        );
    }
    try {
      await parent.getDirectoryHandle(session.campaign.name);
      throw new Error('Esiste già una cartella con questo nome. Scegli un altro nome.');
    } catch (error) {
      if ((error as Error).name !== 'NotFoundError') throw error;
    }
    directory = await parent.getDirectoryHandle(session.campaign.name, { create: true });
    for await (const _entry of directory.entries())
      throw new Error('La nuova cartella non è vuota. Nessun file è stato sovrascritto.');
  }
  for (const name of ['maps', 'state', 'handouts', 'effects'])
    await directory.getDirectoryHandle(name, { create: true });
  session.handle = directory;
  return session;
}
