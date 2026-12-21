import { parseCampaign } from '../model.ts';
import { journalAssets } from '../../features/journal/journal.ts';
import { loadFiles } from '../../persistence/storage.ts';

// The public demo is a normal campaign: metadata, original maps and saved fog.
// Keep it aligned with the mixed Valdombra scene shown on the project website.
const demoFiles = [
  'campaign.json',
  'maps/01_santuario_day.png',
  'maps/01_santuario_night.png',
  'state/demo.png',
] as const;

export async function demoSession() {
  const entries = await Promise.all(
    demoFiles.map(async (path): Promise<[string, Blob]> => {
      const response = await fetch(`./assets/demo/${path}`);
      if (!response.ok) throw new Error('Mappa dimostrativa non disponibile.');
      return [path, await response.blob()];
    }),
  );
  const files = new Map(entries);
  const metadata = parseCampaign(await files.get('campaign.json')!.text());
  const media = new Set(Object.values(metadata.journal || {}).flatMap(journalAssets));
  await Promise.all(
    [...media].map(async (path) => {
      const response = await fetch(`./assets/demo/${path}`);
      if (!response.ok) throw new Error('Materiale della scheda non trovato.');
      files.set(path, await response.blob());
    }),
  );
  const session = await loadFiles(files, 'Le rovine di Valdombra');
  session.demo = true;
  return session;
}
