import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCampaign, playerState } from '../src/domain/model.ts';

test('bundled Valdombra metadata and original PNGs are consistent, including explored and hidden fog regions', async () => {
  const root = new URL('../public/assets/demo/', import.meta.url);
  const campaign = parseCampaign(await readFile(new URL('campaign.json', root), 'utf8'));
  const map = campaign.maps[campaign.activeMap];
  assert.equal(campaign.name, 'Le rovine di Valdombra');
  assert.equal(map.title, 'Il santuario sotto le rovine');
  assert.equal(map.doors.length, 5);
  assert.equal(map.markers.length, 2);
  assert.equal(map.fogInitialized, true);
  for (const path of [...Object.values(map.sources), map.fogFile]) {
    const bytes = await readFile(new URL(path, root));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(bytes.readUInt32BE(16), 1536);
    assert.equal(bytes.readUInt32BE(20), 1024);
  }
  const publicMap = playerState(campaign);
  assert.equal(publicMap.doors.length, 4);
  assert.equal(publicMap.markers.length, 1);
  assert.ok(!JSON.stringify(publicMap).includes('Premere il simbolo'));
});
