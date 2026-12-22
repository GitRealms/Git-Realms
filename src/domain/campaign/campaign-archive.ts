import { safeAssetPath } from '../../features/media/media-paths.ts';
import { zipFiles } from '../../persistence/zip.ts';
import type { Session } from '../types.ts';

/** Use the live metadata/fog, and retain every reusable gallery asset. */
export function campaignArchiveEntries(session: Session): [string, Blob][] {
  const entries = new Map<string, Blob>([
    [
      'campaign.json',
      new Blob([JSON.stringify(session.campaign, null, 2) + '\n'], { type: 'application/json' }),
    ],
  ]);
  const backup = session.files.get('campaign.json.bak');
  if (backup) entries.set('campaign.json.bak', backup);
  for (const [id, blob] of session.fogs) {
    const map = session.campaign.maps[id];
    if (map) entries.set(map.fogFile, blob);
  }
  const required = new Set(session.infos.flatMap((info) => Object.values(info.sources)));
  for (const map of Object.values(session.campaign.maps))
    for (const effect of map.effects || []) required.add(effect.file);
  for (const entry of Object.values(session.campaign.journal || {}))
    for (const path of [...entry.materials, ...(entry.portrait ? [entry.portrait] : [])])
      required.add(path);
  for (const [path, blob] of session.files)
    if (required.has(path) || safeAssetPath(path, 'handouts') || safeAssetPath(path, 'effects'))
      entries.set(path, blob);
  for (const path of required)
    if (!entries.has(path!)) throw new Error(`Immagine mancante: ${path}`);
  return [...entries];
}
export function campaignArchive(session: Session) {
  return zipFiles(campaignArchiveEntries(session));
}
