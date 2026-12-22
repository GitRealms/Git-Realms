import { journalAssets } from '../../features/journal/journal.ts';
import { loadFiles } from '../../persistence/storage.ts';
import type { JournalEntry } from '../../domain/types.ts';

const bundledCampaign = async (folder: string, name: string, requiredFiles: readonly string[]) => {
  const entries = await Promise.all(
    requiredFiles.map(async (path): Promise<[string, Blob]> => {
      const response = await fetch(`./assets/${folder}/${path}`);
      if (!response.ok) throw new Error('Mappa dimostrativa non disponibile.');
      return [path, await response.blob()];
    }),
  );
  const files = new Map(entries);
  const metadata = JSON.parse(await files.get('campaign.json')!.text()) as {
    journal?: Record<string, JournalEntry>;
  };
  const media = new Set(Object.values(metadata.journal || {}).flatMap(journalAssets));
  await Promise.all(
    [...media].map(async (path) => {
      const response = await fetch(`./assets/${folder}/${path}`);
      if (!response.ok) throw new Error('Materiale della scheda non trovato.');
      files.set(path, await response.blob());
    }),
  );
  const session = await loadFiles(files, name);
  session.demo = true;
  return session;
};

const demoFiles = [
  'campaign.json',
  'maps/01_santuario_day.png',
  'maps/01_santuario_night.png',
  'state/demo.png',
] as const;

// The public demo is a normal campaign: metadata, original maps and saved fog.
export const demoSession = () => bundledCampaign('demo', 'Le rovine di Valdombra', demoFiles);

// A smaller original scenario used by the first-session guide. It is intentionally
// separate from the marketing demo and from every personal campaign.
export const firstSession = () =>
  bundledCampaign('onboarding', 'La lanterna di Brumavia', ['campaign.json', 'maps/01_piazza.svg']);
