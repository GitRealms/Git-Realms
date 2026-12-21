import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  campaignArchiveEntries,
  campaignArchive,
} from '../src/domain/campaign/campaign-archive.ts';
import { loadFiles } from '../src/persistence/campaign-files.ts';
import { testSession } from './helpers/session.ts';

test('complete archive preserves unused SVG/GIF effects, handouts, current metadata and fog while excluding private backup folders', async () => {
  const session = testSession();
  const assets = ['effects/unused.svg', 'effects/legacy.gif', 'handouts/letter.svg'];
  for (const path of assets) session.files.set(path, new Blob([path]));
  session.files.set('master/secrets.txt', new Blob(['private backup']));
  session.files.set('campaign.json', new Blob(['stale metadata']));
  session.files.set('state/m_fow.png', new Blob(['stale fog']));
  session.fogs.set('deleted-map', new Blob(['orphan fog']));
  session.campaign.name = 'Current';
  session.campaign.maps.m.fogInitialized = true;
  const entries = new Map(campaignArchiveEntries(session));
  for (const path of assets) assert.equal(entries.get(path), session.files.get(path));
  assert.equal(await entries.get('state/m_fow.png')!.text(), 'fog');
  assert.equal(entries.has('master/secrets.txt'), false);
  assert.equal(JSON.parse(await entries.get('campaign.json')!.text()).name, 'Current');
  assert.equal(entries.size, 6);
  const restored = await loadFiles(entries, 'Restored');
  assert.equal(restored.campaign.name, 'Current');
  assert.ok(restored.files.has('effects/unused.svg'));
  assert.equal((await campaignArchive(session)).type, 'application/zip');
});

test('archive refuses to silently omit missing map assets', () => {
  const session = testSession();
  session.files.delete('maps/m.png');
  assert.throws(() => campaignArchiveEntries(session), /Immagine mancante/);
});
