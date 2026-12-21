import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaPoints, defaultTrap } from '../src/features/maps/entities.ts';
import { newMap, parseCampaign, playerState, reconcileCampaign } from '../src/domain/model.ts';
import { History } from '../src/features/maps/history.ts';
import type { Campaign, Marker } from '../src/domain/types.ts';

const info = { id: 'm', title: 'Map', sources: { day: 'map.png' } };
function fixture() {
  const map = newMap(info);
  const campaign: Campaign = {
    version: 1,
    name: 'Test',
    activeMap: 'm',
    curtain: false,
    maps: { m: map },
  };
  return { map, campaign };
}

test('legacy trap pins retain identity and notes while gaining safe private defaults', () => {
  const { map, campaign } = fixture();
  map.markers = [
    {
      id: 'legacy',
      kind: 'trap',
      name: 'Piastra',
      notes: 'CD 15 segreta',
      visible: true,
      x: 0.3,
      y: 0.4,
    },
  ];
  const restored = reconcileCampaign(parseCampaign(JSON.stringify(campaign)), [info], 'Test');
  assert.deepEqual(restored.maps.m.markers[0], { ...map.markers[0], details: defaultTrap() });
  assert.deepEqual(playerState(restored).markers, []);
  assert.equal(restored.maps.m.markers[0].notes, 'CD 15 segreta');
});
test('explicit trap sharing serializes geometry and status only; legacy visibility never reveals NPCs or traps', () => {
  const { map, campaign } = fixture();
  map.markers = [
    {
      id: 'public',
      kind: 'trap',
      name: 'SECRET NAME',
      notes: 'SECRET NOTES',
      visible: false,
      x: 0.4,
      y: 0.5,
      details: {
        ...defaultTrap(),
        status: 'discovered',
        showPlayers: true,
        trigger: 'SECRET TRIGGER',
        detection: 'SECRET DC',
        disarm: 'SECRET METHOD',
        effect: 'SECRET DAMAGE',
        area: {
          shape: 'polygon',
          points: [
            { x: 0, y: 0 },
            { x: 0.1, y: 0 },
            { x: 0, y: 0.1 },
          ],
          secret: 'SECRET AREA EXTRA',
        } as any,
      },
    },
    {
      id: 'hidden',
      kind: 'trap',
      name: 'SECRET HIDDEN',
      notes: 'private',
      visible: true,
      x: 0.2,
      y: 0.2,
      details: defaultTrap(),
    },
    { id: 'npc', kind: 'npc', name: 'SECRET NPC', notes: 'private', visible: true, x: 0.2, y: 0.2 },
  ];
  const payload = playerState(campaign);
  assert.equal(payload.markers.length, 1);
  assert.deepEqual(Object.keys(payload.markers[0]).sort(), [
    'area',
    'id',
    'kind',
    'status',
    'x',
    'y',
  ]);
  assert.equal(JSON.stringify(payload).includes('SECRET'), false);
  (map.markers[0] as Extract<Marker, { kind: 'trap' }>).details!.showPlayers = false;
  assert.deepEqual(playerState(campaign).markers, []);
});
test('malformed marker extensions, invalid states and non-finite or unbounded area geometry are rejected', () => {
  for (const details of [
    null,
    {},
    { ...defaultTrap(), status: 'broken' },
    { ...defaultTrap(), showPlayers: 'yes' },
    { ...defaultTrap(), area: { shape: 'circle', radius: 0 } },
    {
      ...defaultTrap(),
      area: {
        shape: 'polygon',
        points: [
          { x: 0, y: 0 },
          { x: 0.1, y: 0 },
          { x: 0.2, y: 0 },
        ],
      },
    },
    { ...defaultTrap(), area: { shape: 'rectangle', width: 1, height: 3 } },
    {
      ...defaultTrap(),
      area: {
        shape: 'polygon',
        points: [
          { x: 0, y: 0 },
          { x: 0, y: 1 },
          { x: NaN, y: 0 },
        ],
      },
    },
    { ...defaultTrap(), area: { shape: 'polygon', points: [{ x: 0, y: 0 }] } },
  ]) {
    const { map, campaign } = fixture();
    map.markers = [
      {
        id: 't',
        kind: 'trap',
        name: 'T',
        notes: '',
        visible: false,
        x: 0.5,
        y: 0.5,
        details,
      } as Marker,
    ];
    assert.throws(() => parseCampaign(JSON.stringify(campaign)), /segnalino/);
  }
});
test('relative area geometry follows the shared pin and circles keep their physical aspect ratio', () => {
  const a = areaPoints({ x: 0.5, y: 0.5 }, { shape: 'circle', radius: 0.1 }, 1500, 1000);
  const xs = a.map((p) => p.x * 1500),
    ys = a.map((p) => p.y * 1000);
  assert.ok(
    Math.abs(Math.max(...xs) - Math.min(...xs) - (Math.max(...ys) - Math.min(...ys))) < 1e-8,
  );
  const points = [
    { x: -0.1, y: -0.1 },
    { x: 0.1, y: -0.1 },
    { x: 0, y: 0.1 },
  ];
  const before = areaPoints({ x: 0.3, y: 0.3 }, { shape: 'polygon', points }, 1000, 1000);
  const after = areaPoints({ x: 0.6, y: 0.4 }, { shape: 'polygon', points }, 1000, 1000);
  for (let i = 0; i < points.length; i++) {
    assert.ok(Math.abs(after[i].x - before[i].x - 0.3) < 1e-8);
    assert.ok(Math.abs(after[i].y - before[i].y - 0.1) < 1e-8);
  }
});
test('the existing generic history restores extension state, sharing and area without a trap-specific collection', async () => {
  const { map } = fixture();
  map.markers = [
    {
      id: 'trap',
      kind: 'trap',
      name: 'T',
      notes: '',
      visible: false,
      x: 0.2,
      y: 0.2,
      details: defaultTrap(),
    },
  ];
  const history = new History(map);
  map.markers[0].details = {
    ...defaultTrap(),
    status: 'disarmed',
    showPlayers: true,
    area: { shape: 'rectangle', width: 0.1, height: 0.2 },
  };
  history.record(map);
  await history.step('undo', async (state) => {
    Object.assign(map, state);
  });
  assert.deepEqual(map.markers[0].details, defaultTrap());
  await history.step('redo', async (state) => {
    Object.assign(map, state);
  });
  assert.equal((map.markers[0].details as any).status, 'disarmed');
  assert.equal((map as any).traps, undefined);
});
