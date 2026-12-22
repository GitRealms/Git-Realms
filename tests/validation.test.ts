import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCampaign, playerState, reconcileCampaign } from '../src/domain/model.ts';
import { testSession } from './helpers/session.ts';
import { selectSession, upsertSession } from '../src/domain/campaign/campaign-context.ts';

test('campaign validation rejects invalid metadata and duplicate identities before the editor loads', () => {
  const base = testSession().campaign;
  for (const patch of [
    { name: 7 },
    { activeMap: {} },
    { curtain: 'yes' },
    { dmJournal: 7 },
    { maps: { m: [] } },
  ])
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

test('campaigns preserve session history while keeping a legacy active session', () => {
  const campaign = testSession().campaign;
  const sessions = [
    {
      id: 'session-1',
      title: 'Arrivo a Daggerford',
      number: 1,
      notes: 'Il gruppo arriva in città.',
    },
    { id: 'session-2', title: 'Il cimitero', number: 2, placeId: 'daggerford:cimitero' },
  ];
  const parsed = parseCampaign(JSON.stringify({ ...campaign, sessions, session: sessions[0] }));
  assert.deepEqual(parsed.sessions, sessions);
  assert.equal(parsed.session?.id, 'session-1');

  const restored = reconcileCampaign(
    parseCampaign(JSON.stringify({ ...campaign, session: sessions[0] })),
    [{ id: 'm', title: 'Map', sources: { day: 'maps/m.png' } }],
    'Test',
  );
  assert.deepEqual(restored.sessions, [sessions[0]]);
});

test('campaign context selects and replaces sessions without duplicating metadata', () => {
  const campaign = testSession().campaign;
  const first = { id: 'one', title: 'Prima sessione' };
  const second = { id: 'two', title: 'Seconda sessione' };
  upsertSession(campaign, first);
  upsertSession(campaign, second);
  assert.equal(campaign.sessions?.length, 2);
  assert.equal(selectSession(campaign, 'one'), true);
  assert.equal(campaign.activeSessionId, 'one');
  assert.equal(campaign.session?.title, 'Prima sessione');
  upsertSession(campaign, { ...first, title: 'Prima sessione aggiornata' });
  assert.equal(campaign.sessions?.length, 2);
  assert.equal(
    campaign.sessions?.find((item) => item.id === 'one')?.title,
    'Prima sessione aggiornata',
  );
  assert.equal(selectSession(campaign, 'missing'), false);
});
