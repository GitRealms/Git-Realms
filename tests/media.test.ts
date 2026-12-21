import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeAssetPath } from '../src/features/media/media-paths.ts';
import { mediaFiles } from '../src/features/media/media.ts';
import { newMap, parseCampaign, playerState, groupMapFiles } from '../src/domain/model.ts';
import { loadFiles, removeMediaFile } from '../src/persistence/storage.ts';
import type { Campaign } from '../src/domain/types.ts';

test('media paths stay inside their folders and never become maps', () => {
  assert.equal(safeAssetPath('effects/fire/portal.gif', 'effects'), true);
  assert.equal(safeAssetPath('effects/fire/portal.svg', 'effects'), true);
  assert.equal(safeAssetPath('effects/fire/portal.html', 'effects'), false);
  for (const path of [
    'effects/../secret.gif',
    'effects//fire.gif',
    'effects/../../fire.gif',
    'effects/fire\\portal.gif',
    'maps/fire.gif',
    'effects/../secret.svg',
  ])
    assert.equal(safeAssetPath(path, 'effects'), false);
  const files = new Map([
    ['maps/01_stanza_day.png', new Blob()],
    ['handouts/lettera.svg', new Blob()],
    ['effects/fire.gif', new Blob()],
    ['effects/portal.svg', new Blob()],
  ]);
  assert.equal(groupMapFiles(files).length, 1);
  assert.equal(mediaFiles(files, 'handouts')[0].title, 'Lettera');
  assert.equal(
    mediaFiles(
      new Map([
        ['handouts/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa_Lettera%20segreta.png', new Blob()],
      ]),
      'handouts',
    )[0].title,
    'Lettera segreta',
  );
});
test('SVG assets restored without a MIME type retain their bytes and load as images', async () => {
  const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"/>';
  const files = new Map([
    ['maps/m.png', new Blob()],
    ['effects/portal.svg', new Blob([source])],
  ]);
  const session = await loadFiles(files, 'Test');
  assert.equal(session.files.get('effects/portal.svg')!.type, 'image/svg+xml');
  assert.equal(await session.files.get('effects/portal.svg')!.text(), source);
});
test('media deletion never traverses outside media folders', async () => {
  for (const path of ['maps/m.png', 'campaign.json', 'handouts/../m.svg', 'effects/../../m.svg'])
    await assert.rejects(
      () => removeMediaFile({} as Parameters<typeof removeMediaFile>[0], path),
      /Percorso media/,
    );
});
test('effect payload has geometry only, omitting hidden effects and private names and file paths', () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  map.effects = [
    {
      id: 'fx',
      name: 'SPOILER',
      file: 'effects/secret.gif',
      x: 0.4,
      y: 0.5,
      width: 0.2,
      height: 0.2,
      rotation: 90,
      opacity: 0.8,
      visible: true,
    },
    {
      id: 'hidden',
      name: 'Hidden',
      file: 'effects/hidden.gif',
      x: 0.2,
      y: 0.2,
      width: 0.1,
      height: 0.1,
      rotation: 0,
      opacity: 1,
      visible: false,
    },
  ];
  const campaign: Campaign = {
    version: 1,
    name: 'Test',
    activeMap: 'm',
    curtain: false,
    maps: { m: map },
  };
  const publicState = playerState(campaign);
  assert.equal(publicState.effects.length, 1);
  assert.equal('name' in publicState.effects[0], false);
  assert.equal('file' in publicState.effects[0], false);
  assert.equal(JSON.stringify(publicState).includes('SPOILER'), false);
  assert.ok(parseCampaign(JSON.stringify(campaign)));
  map.effects[0].file = '../secret.gif';
  assert.throws(() => parseCampaign(JSON.stringify(campaign)));
});
test('folder restore requires referenced GIF assets and preserves binary files separately', async () => {
  const info = { id: 'm', title: 'M', sources: { day: 'maps/m.png' } };
  const map = newMap(info);
  map.effects = [
    {
      id: 'fx',
      name: 'Fire',
      file: 'effects/fire.gif',
      x: 0.4,
      y: 0.5,
      width: 0.2,
      height: 0.2,
      rotation: 0,
      opacity: 1,
      visible: true,
    },
  ];
  const campaign = { version: 1, name: 'Test', activeMap: 'm', curtain: false, maps: { m: map } };
  const files = new Map([
    ['campaign.json', new Blob([JSON.stringify(campaign)])],
    ['maps/m.png', new Blob()],
  ]);
  await assert.rejects(() => loadFiles(files, 'Test'), /Animazione mancante/);
  const binary = new Blob(['GIF89a']);
  files.set('effects/fire.gif', binary);
  const session = await loadFiles(files, 'Test');
  assert.equal(session.files.get('effects/fire.gif'), binary);
  assert.equal(session.campaign.maps.m.effects[0].file, 'effects/fire.gif');
});
