import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCampaign, playerState } from '../src/domain/model.ts';
import { testSession } from './helpers/session.ts';

test('campaign validation rejects invalid metadata and duplicate identities before the editor loads', () => {
  const base = testSession().campaign;
  for (const patch of [{ name: 7 }, { activeMap: {} }, { curtain: 'yes' }, { maps: { m: [] } }])
    assert.throws(() => parseCampaign(JSON.stringify({ ...base, ...patch })));
  for (const patch of [
    { phase: '' },
    { atmosphere: 'true' },
    { fogInitialized: 1 },
    { grid: { ...base.maps.m.grid, visible: 'yes' } },
  ])
    assert.throws(() =>
      parseCampaign(JSON.stringify({ ...base, maps: { m: { ...base.maps.m, ...patch } } })),
    );
  const map = base.maps.m;
  map.doors.push({
    id: 'same',
    x: 0.5,
    y: 0.5,
    type: 'normal',
    open: false,
    name: '',
    requirement: '',
  });
  map.pins.push({ id: 'same', x: 0.4, y: 0.3, number: 1, title: '', notes: '' });
  assert.throws(() => parseCampaign(JSON.stringify(base)), /duplicato/);
  map.pins[0].id = 'other';
  map.pins[0].number = -1;
  assert.throws(() => parseCampaign(JSON.stringify(base)), /Numero del pin/);
});

test('public projection strips unknown nested fields and produces a detached snapshot', () => {
  const campaign = testSession().campaign,
    map = campaign.maps.m;
  map.spells.push({ id: 's', x: 0.3, y: 0.5, radius: 5, shape: 'circle', angle: 0 });
  for (const object of [map.grid, map.viewport, map.playerView.table, map.spells[0]])
    Object.assign(object, { privateNotes: 'SPOILER' });
  const publicState = playerState(campaign);
  assert.equal(JSON.stringify(publicState).includes('SPOILER'), false);
  publicState.grid.pixels = 1;
  publicState.viewport.x = 1;
  publicState.spells[0].radius = 10;
  assert.equal(map.grid.pixels, 60);
  assert.equal(map.viewport.x, 0);
  assert.equal(map.spells[0].radius, 5);
  map.playerView.locked = true;
  Object.assign(map.playerView.viewport, { secret: 'SPOILER' });
  assert.equal(JSON.stringify(playerState(campaign)).includes('SPOILER'), false);
});
