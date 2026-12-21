import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  distance,
  groupMapFiles,
  markdown,
  newMap,
  parseCampaign,
  playerState,
  reconcileCampaign,
  gridOrigin,
  tableScale,
  pointInRoom,
} from '../src/domain/model.ts';
import { crc32, zipFiles } from '../src/persistence/storage.ts';
import type { Campaign } from '../src/domain/types.ts';
import { discoverCampaigns } from '../src/shared/library.ts';
import type { DirectoryHandle } from '../src/domain/types.ts';

test('legacy campaigns gain grid alignment, physical scale and room defaults', () => {
  const legacy = {
    version: 1,
    name: 'Old',
    activeMap: 'm',
    curtain: false,
    maps: {
      m: {
        title: 'M',
        viewport: { x: 0.2, y: 0.3, zoom: 2 },
        grid: { pixels: 70, meters: 1.5, visible: true },
      },
    },
  };
  const campaign = reconcileCampaign(
    parseCampaign(JSON.stringify(legacy)),
    [{ id: 'm', title: 'M', sources: { day: 'm.png' } }],
    'Old',
  );
  assert.equal(campaign.maps.m.grid.pixels, 70);
  assert.equal(campaign.maps.m.grid.offsetX, 0);
  assert.equal(campaign.maps.m.playerView.locked, false);
  assert.deepEqual(campaign.maps.m.rooms, []);
  assert.deepEqual(playerState(campaign).viewport, legacy.maps.m.viewport);
});
test('projection freeze isolates the Master camera and rooms stay private', () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  map.playerView.locked = true;
  map.playerView.viewport = { x: 0.1, y: -0.2, zoom: 1.5 };
  map.viewport = { x: 0.8, y: 0.7, zoom: 4 };
  map.rooms = [
    {
      id: 'r',
      x: 0.3,
      y: 0.3,
      name: 'Segreto',
      revealed: false,
      points: [
        { x: 0.2, y: 0.2 },
        { x: 0.4, y: 0.2 },
        { x: 0.4, y: 0.4 },
      ],
    },
  ];
  const campaign = { version: 1, name: 'Test', activeMap: 'm', curtain: false, maps: { m: map } };
  assert.deepEqual(playerState(campaign).viewport, map.playerView.viewport);
  assert.equal(JSON.stringify(playerState(campaign)).includes('Segreto'), false);
  map.playerView.locked = false;
  assert.deepEqual(playerState(campaign).viewport, map.viewport);
});
test('physical scale yields the requested millimeters and grid origins wrap negative offsets', () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  map.playerView.table = { enabled: true, pixelsPerMm: 4, squareMm: 25 };
  assert.equal((tableScale(map.grid, map.playerView.table) * map.grid.pixels) / 4, 25);
  assert.equal(gridOrigin(-7, 60), 53);
  assert.equal(gridOrigin(130, 60), 10);
  const points = [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.1 },
    { x: 0.9, y: 0.4 },
    { x: 0.4, y: 0.4 },
    { x: 0.4, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  assert.equal(pointInRoom({ x: 0.2, y: 0.7 }, points), true);
  assert.equal(pointInRoom({ x: 0.7, y: 0.7 }, points), false);
});

test('pairs bilingual suffixes, sorts numerically, scans root/maps only, handles lone night', () => {
  const files = new Map(
    [
      '10_castello_day.png',
      'maps/10_castello_night.png',
      '02_locanda_giorno.PNG',
      'maps/02_locanda_notte.PNG',
      'state/ignored.png',
      'nested/ignored.jpg',
      '03_cripta_night.webp',
      '__proto__.png',
    ].map((path) => [path, new Blob()]),
  );
  const maps = groupMapFiles(files);
  assert.deepEqual(
    maps.map((m) => m.id),
    ['02_locanda', '03_cripta', '10_castello'],
  );
  assert.equal(maps[0].sources.night, 'maps/02_locanda_notte.PNG');
  assert.equal(newMap(maps[1]).phase, 'night');
});
test('reconciliation preserves historical state, including maps missing from this checkout', () => {
  const map = newMap({ id: 'a', title: 'Abbazia', sources: { day: 'a.png' } });
  map.notes = 'Ricordo antico';
  map.viewport.zoom = 2;
  const old: Campaign = {
    version: 1,
    name: 'Campagna',
    activeMap: 'a',
    curtain: true,
    maps: { a: map, absent: structuredClone(map) },
  };
  const next = reconcileCampaign(
    old,
    [{ id: 'a', title: 'A', sources: { day: 'maps/a.png' } }],
    'Nuovo nome',
  );
  assert.equal(next.maps.a.notes, 'Ricordo antico');
  assert.equal(next.maps.a.viewport.zoom, 2);
  assert.ok(next.maps.absent);
  assert.equal(next.maps.a.sources.day, 'maps/a.png');
});
test('Player payload excludes all GM secrets and hidden entities', () => {
  const map = newMap({ id: 'a', title: 'Secret title', sources: { day: 'a.png' } });
  map.notes = 'SPOILER';
  map.markers = [
    { id: 'm', x: 0.3, y: 0.4, name: 'SPOILER', kind: 'npc', notes: 'SPOILER', visible: true },
  ];
  map.creatures = [
    {
      id: 'c',
      x: 0.2,
      y: 0.3,
      name: 'SPOILER',
      ac: 18,
      hp: 7,
      maxHp: 50,
      loot: 'SPOILER',
      notes: 'SPOILER',
      visible: true,
      defeated: false,
    },
    {
      id: 'hidden',
      x: 0.5,
      y: 0.5,
      name: 'SPOILER',
      ac: 12,
      hp: 10,
      maxHp: 10,
      loot: '',
      notes: '',
      visible: false,
      defeated: false,
    },
  ];
  map.doors = [
    {
      id: 's',
      x: 0.2,
      y: 0.2,
      name: 'SPOILER',
      type: 'secret',
      open: false,
      requirement: 'SPOILER',
    },
  ];
  map.pins = [{ id: 'p', x: 0.3, y: 0.3, number: 1, title: 'SPOILER', notes: 'SPOILER' }];
  const payload = playerState({
    version: 1,
    name: 'Secret campaign',
    activeMap: 'a',
    curtain: false,
    maps: { a: map },
  });
  assert.equal(JSON.stringify(payload).includes('SPOILER'), false);
  assert.deepEqual(payload.creatures, []);
  assert.deepEqual(payload.markers, []);
  assert.equal(payload.doors.length, 0);
  map.doors[0].open = true;
  const open = playerState({
    version: 1,
    name: 'Test',
    activeMap: 'a',
    curtain: false,
    maps: { a: map },
  });
  assert.equal(open.doors[0].type, 'secret');
});
test('validates files and rejects incompatible schemas, traversal, invalid PF and coordinates', () => {
  const m = newMap({ id: 'a', title: 'A', sources: { day: 'a.png' } });
  const base = { version: 1, maps: { a: m } };
  assert.ok(parseCampaign(JSON.stringify(base)));
  assert.throws(() => parseCampaign('{'));
  assert.throws(() => parseCampaign(JSON.stringify({ version: 999, maps: {} })));
  assert.throws(() =>
    parseCampaign(JSON.stringify({ ...base, maps: { a: { ...m, fogFile: '../evil.png' } } })),
  );
  assert.throws(() =>
    parseCampaign(JSON.stringify({ ...base, maps: { a: { ...m, doors: [{ x: 2, y: 0 }] } } })),
  );
  assert.throws(() =>
    parseCampaign(
      JSON.stringify({
        ...base,
        maps: { a: { ...m, creatures: [{ id: 'c', x: 0, y: 0, hp: -1, maxHp: 2, ac: 10 }] } },
      }),
    ),
  );
  assert.throws(() => parseCampaign(JSON.stringify({ ...base, maps: { a: { ...m, notes: 42 } } })));
});
test('preserves and validates world, campaign and session context', () => {
  const map = newMap({ id: 'a', title: 'Daggerford', sources: { day: 'a.png' } });
  const campaign = parseCampaign(
    JSON.stringify({
      version: 2,
      name: 'Il Coro Del Silenzio',
      activeMap: 'a',
      curtain: false,
      world: {
        id: 'forgotten-realms',
        name: 'Forgotten Realms',
        areaId: 'daggerford',
        areaName: 'Daggerford',
      },
      campaignWorld: {
        campaignId: 'il-coro-del-silenzio',
        worldId: 'forgotten-realms',
        areaIds: ['daggerford'],
      },
      session: {
        id: 'session-03',
        title: 'Sessione 03',
        number: 3,
        placeId: 'daggerford:cemetery',
      },
      maps: { a: map },
    }),
  );
  assert.equal(campaign.world?.areaId, 'daggerford');
  assert.equal(campaign.session?.placeId, 'daggerford:cemetery');
  assert.throws(() =>
    parseCampaign(JSON.stringify({ version: 2, maps: { a: map }, world: { id: 'only-world' } })),
  );
});
test('ruler calibrates normalized distances against natural image pixels', () => {
  const result = distance({ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.1 }, 1500, 1000, {
    ...newMap({ id: 'm', title: 'M', sources: {} }).grid,
    pixels: 60,
    meters: 1.5,
    visible: false,
  });
  assert.ok(Math.abs(result.squares - 5) < 1e-10);
  assert.ok(Math.abs(result.meters - 7.5) < 1e-10);
});
test('Markdown is escaped before inline formatting', () => {
  const html = markdown('## Una stanza\n**Luce** e *ombra* <img src=x onerror=alert(1)>');
  assert.ok(html.includes('<strong>Luce</strong>'));
  assert.ok(html.includes('<h4>Una stanza</h4>'));
  assert.ok(!html.includes('<img'));
});
test('ZIP preserves binary bytes, UTF-8 filenames and standard CRC32', async () => {
  const input = new TextEncoder().encode('123456789');
  assert.equal(crc32(input), 0xcbf43926);
  const zip = await zipFiles([['state/città.png', new Blob([new Uint8Array([0, 255, 137, 80])])]]);
  const bytes = new Uint8Array(await zip.arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint16(6, true), 0x0800);
  const start = 30 + view.getUint16(26, true);
  assert.deepEqual([...bytes.slice(start, start + 4)], [0, 255, 137, 80]);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
});

test('source discovery finds campaigns and areas and excludes Git internals', async () => {
  const dir = (name: string, entries: [string, unknown][]): DirectoryHandle =>
    ({
      name,
      kind: 'directory',
      async *entries() {
        yield* entries;
      },
    }) as unknown as DirectoryHandle;
  const file = { kind: 'file' };
  const north = dir('Nord', [['maps', dir('maps', [['01_area_giorno.png', file]])]]);
  const south = dir('Sud', [['02_area_notte.webp', file]]);
  const git = dir('.git', [['internal.png', file]]);
  const root = dir('Sorgente', [
    ['.git', git],
    ['Nord', north],
    ['aree', dir('aree', [['Sud', south]])],
  ]);
  const found = await discoverCampaigns(root);
  assert.deepEqual(found.map((choice) => choice.path).sort(), ['Nord', 'aree/Sud'].sort());
  assert.equal((await discoverCampaigns(north))[0].path, '');
});
