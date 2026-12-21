import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RenderScheduler } from '../src/shared/render-scheduler.ts';
import { visibleGridLines } from '../src/features/maps/grid-geometry.ts';
import { newMap } from '../src/domain/model.ts';
import { Stage } from '../src/features/maps/renderer.ts';

function stageView(player: boolean, rotation: number) {
  const stage = Object.create(Stage.prototype) as Stage;
  stage.player = player;
  stage.width = 1200;
  stage.height = 800;
  stage.image = { naturalWidth: 1000, naturalHeight: 1600 } as HTMLImageElement;
  stage.map = newMap({ id: 'm', title: 'M', sources: {} });
  stage.map.rotation = rotation;
  stage.canvas = {
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  } as HTMLCanvasElement;
  stage.render = () => {};
  return stage;
}

test('Master and Player use the same map orientation at every quarter turn', () => {
  for (const rotation of [0, 90, 180, 270]) {
    const master = stageView(false, rotation),
      player = stageView(true, rotation);
    assert.equal(master.transform.angle, player.transform.angle);
    assert.equal(master.transform.angle, (rotation * Math.PI) / 180);
    assert.ok(Math.abs(master.transform.scale / player.transform.scale - 0.9) < 1e-10);
    assert.deepEqual(master.point({ clientX: 600, clientY: 400 }), { x: 0.5, y: 0.5 });
  }
});

test('dragging a rotated map follows the pointer and zoom keeps its world point fixed', () => {
  for (const rotation of [0, 90, 180, 270]) {
    const stage = stageView(false, rotation),
      start = { clientX: 500, clientY: 350 },
      end = { clientX: 620, clientY: 420 },
      point = stage.point(start);
    stage.panFrom({ x: 0, y: 0 }, end.clientX - start.clientX, end.clientY - start.clientY);
    const moved = stage.point(end);
    assert.ok(Math.abs(moved.x - point.x) < 1e-10);
    assert.ok(Math.abs(moved.y - point.y) < 1e-10);
    stage.zoomAt(end, 1.5);
    const zoomed = stage.point(end);
    assert.ok(Math.abs(zoomed.x - point.x) < 1e-10);
    assert.ok(Math.abs(zoomed.y - point.y) < 1e-10);
  }
});

function clock() {
  let id = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  return {
    callbacks,
    request: (callback: FrameRequestCallback) => {
      callbacks.set(++id, callback);
      return id;
    },
    cancel: (token: number) => {
      callbacks.delete(token);
    },
    frame: () => {
      const pending = [...callbacks.values()];
      callbacks.clear();
      pending.forEach((cb) => cb(0));
    },
  };
}

test('one hundred render invalidations draw only once and use the latest state', () => {
  const frames = clock();
  let state = 0,
    drawn = -1,
    draws = 0;
  const scheduler = new RenderScheduler(
    () => {
      drawn = state;
      draws++;
    },
    frames.request,
    frames.cancel,
  );
  for (let i = 0; i < 100; i++) {
    state = i;
    scheduler.request();
  }
  assert.equal(draws, 0);
  assert.equal(frames.callbacks.size, 1);
  frames.frame();
  assert.equal(draws, 1);
  assert.equal(drawn, 99);
  scheduler.request();
  frames.frame();
  assert.equal(draws, 2);
});

test('continuous animation schedules the next frame, and disposal cancels queued and future draws', () => {
  const frames = clock();
  let draws = 0;
  const scheduler = new RenderScheduler(
    () => {
      draws++;
      scheduler.request();
    },
    frames.request,
    frames.cancel,
  );
  scheduler.request();
  frames.frame();
  assert.equal(draws, 1);
  assert.equal(frames.callbacks.size, 1);
  frames.frame();
  assert.equal(draws, 2);
  scheduler.dispose();
  scheduler.request();
  frames.frame();
  assert.equal(draws, 2);
  assert.equal(frames.callbacks.size, 0);
});

test('grid only emits visible lines on a large zoomed map, retaining offsets and physical spacing', () => {
  const grid = {
    ...newMap({ id: 'm', title: 'M', sources: {} }).grid,
    pixels: 60,
    offsetX: -5,
    offsetY: 10,
  };
  const lines = visibleGridLines(grid, {
    mapWidth: 12000,
    mapHeight: 8000,
    width: 1000,
    height: 600,
    scale: 2,
    angle: 0,
    viewport: { x: 0, y: 0, zoom: 1 },
  });
  assert.ok(lines.x.length < 10);
  assert.ok(lines.y.length < 7);
  assert.ok(lines.x.every((x) => x >= 5749 && x <= 6251 && (x + 5) % 60 === 0));
  assert.ok(lines.y.every((y) => y >= 3849 && y <= 4151 && (y - 10) % 60 === 0));
});

test('quarter-turn grid culling swaps screen axes and panning keeps lines aligned to the map', () => {
  const grid = { ...newMap({ id: 'm', title: 'M', sources: {} }).grid, pixels: 100 };
  const view = {
    mapWidth: 2000,
    mapHeight: 2000,
    width: 1000,
    height: 400,
    scale: 1,
    angle: 0,
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  const original = visibleGridLines(grid, view);
  const rotated = visibleGridLines(grid, { ...view, angle: Math.PI / 2 });
  assert.deepEqual(rotated.x, original.y);
  assert.deepEqual(rotated.y, original.x);
  const moved = visibleGridLines(grid, { ...view, viewport: { x: 0.25, y: 0, zoom: 1 } });
  assert.deepEqual(
    moved.x,
    original.x.map((x) => x - 500),
  );
  const offMap = visibleGridLines(grid, { ...view, viewport: { x: 20, y: 20, zoom: 1 } });
  assert.deepEqual(offMap, { x: [], y: [] });
});

test('hidden or invalid grid views cannot produce an unbounded line loop', () => {
  const grid = newMap({ id: 'm', title: 'M', sources: {} }).grid;
  const view = {
    mapWidth: 1000,
    mapHeight: 1000,
    width: 0,
    height: 0,
    scale: 0,
    angle: 0,
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  assert.deepEqual(visibleGridLines(grid, view), { x: [], y: [] });
  assert.deepEqual(visibleGridLines({ ...grid, pixels: 0 }, { ...view, scale: 1 }), {
    x: [],
    y: [],
  });
});

test('a revealed armed trap colors the entire Player door, while an unshared trap preserves its door paint', () => {
  const stage = stageView(true, 0);
  const door = {
    id: 'trapped',
    x: 0.5,
    y: 0.5,
    name: 'Door',
    type: 'normal' as const,
    open: false,
    requirement: '',
    style: { fill: '#abcdef', border: '#123456' },
    components: {
      trap: {
        status: 'armed' as const,
        trigger: 'PRIVATE',
        detection: '',
        disarm: '',
        effect: '',
        showPlayers: true,
        area: null,
      },
    },
  };
  const fills: string[] = [];
  const state: Record<string, any> = {};
  const ctx = new Proxy(state, {
    get: (target, key) => {
      if (key === 'fillRect') return () => fills.push(String(target.fillStyle));
      return target[String(key)] ?? (() => {});
    },
  }) as CanvasRenderingContext2D;
  stage.drawDoor(ctx, door, 1000, 1600, 1);
  assert.ok(fills.length > 0);
  assert.equal(fills[0], '#f04444');
  fills.length = 0;
  door.components.trap.showPlayers = false;
  stage.drawDoor(ctx, door, 1000, 1600, 1);
  assert.equal(fills[0], '#abcdef');
});
test('spell interiors are selectable in world coordinates, including only the visible cone sector', () => {
  const stage = stageView(false, 0);
  const spell = {
    id: 'spell',
    x: 0.5,
    y: 0.5,
    shape: 'circle' as 'circle' | 'cone',
    radius: 6,
    angle: Math.PI / 2,
  };
  stage.map!.spells = [spell];
  assert.equal(stage.hit({ x: 0.7, y: 0.5 })?.item.id, 'spell');
  assert.equal(stage.hit({ x: 0.9, y: 0.5 }), null);
  spell.shape = 'cone';
  assert.equal(stage.hit({ x: 0.7, y: 0.5 }), null);
  assert.equal(stage.hit({ x: 0.5, y: 0.6 })?.item.id, 'spell');
  assert.equal(stage.hit({ x: 0.5, y: 0.4 }), null);
});
test('polygon traps render no redundant circular marker on Master or Player', () => {
  for (const player of [false, true]) {
    const stage = stageView(player, 0);
    stage.map!.markers = [
      {
        id: 'area',
        x: 0.5,
        y: 0.5,
        kind: 'trap',
        name: 'Trap',
        notes: '',
        visible: false,
        details: {
          status: 'armed',
          trigger: '',
          detection: '',
          disarm: '',
          effect: '',
          showPlayers: true,
          area: {
            shape: 'polygon',
            points: [
              { x: 0, y: 0 },
              { x: 0.1, y: 0 },
              { x: 0, y: 0.1 },
            ],
          },
        },
      },
    ];
    let circles = 0;
    stage.drawEntities(
      { arc: () => circles++ } as unknown as CanvasRenderingContext2D,
      1000,
      1600,
      1,
    );
    assert.equal(circles, 0);
    assert.equal(stage.hit({ x: 0.53, y: 0.53 })?.item.id, 'area');
  }
});

test('pin symbols and numbers stay upright even when a profile has a portrait at every map quarter turn', () => {
  for (const rotation of [0, 90, 180, 270]) {
    for (const variant of ['treasure', 'monster', 'npc', 'portrait', 'info']) {
      for (const player of [false, true]) {
        if (player && (variant === 'treasure' || variant === 'info')) continue;
        const stage = stageView(player, rotation);
        stage.journal = {};
        stage.publicCharacters = new Set();
        const image = { complete: true, naturalWidth: 32, naturalHeight: 32 };
        Object.assign(stage, {
          iconImages: { chest: image, creature: image },
        });
        if (variant === 'treasure')
          stage.map!.markers.push({
            id: 'pin',
            x: 0.5,
            y: 0.5,
            name: '',
            notes: '',
            visible: false,
            kind: 'treasure',
            details: {},
          });
        else if (variant === 'info')
          stage.map!.pins.push({ id: 'pin', x: 0.5, y: 0.5, number: 7, title: '', notes: '' });
        else {
          stage.map!.creatures.push({
            id: 'pin',
            x: 0.5,
            y: 0.5,
            journalId: 'entry',
            name: '',
            notes: '',
            visible: false,
            ac: 10,
            hp: 10,
            maxHp: 10,
            loot: '',
            defeated: false,
          });
          const kind = variant === 'monster' ? 'monster' : 'npc';
          stage.publicCharacters.add('pin');
          stage.journal.entry = {
            id: 'entry',
            kind,
            name: '',
            description: '',
            role: '',
            alignment: '',
            personality: '',
            location: '',
            attitude: 'hostile',
            facts: [],
            materials: [],
            links: [],
          };
          if (variant === 'portrait') stage.journal.entry.portrait = 'handouts/private.png';
        }
        let angle = stage.transform.angle;
        const stack: number[] = [];
        const drawn: number[] = [];
        // Observe the effective orientation seen by the canvas, including its world transform.
        const context = new Proxy(
          {
            save: () => stack.push(angle),
            restore: () => {
              angle = stack.pop()!;
            },
            rotate: (delta: number) => {
              angle += delta;
            },
            drawImage: () => drawn.push(angle),
            fillText: () => drawn.push(angle),
            fill: () => drawn.push(angle),
          },
          { get: (target, key) => Reflect.get(target, key) ?? (() => {}) },
        ) as unknown as CanvasRenderingContext2D;
        stage.drawEntities(context, 1000, 1600, stage.transform.scale);
        assert.ok(drawn.length > 0, `${variant}, player=${player}`);
        for (const orientation of drawn)
          assert.ok(
            Math.abs(orientation) < 1e-10,
            `${variant} at ${rotation}° must remain upright`,
          );
        assert.equal(
          angle,
          stage.transform.angle,
          'the world transform must be restored for map geometry',
        );
      }
    }
  }
});

test('NPC and monster pins use attitude symbols and colored borders, ignoring portraits and defeated status', () => {
  for (const kind of ['npc', 'monster'] as const) {
    for (const [attitude, color] of [
      ['hostile', '#f06565'],
      ['neutral', '#76cfff'],
      ['friendly', '#75d691'],
    ] as const) {
      const stage = stageView(false, 0);
      stage.selected = 'pin';
      stage.publicCharacters = new Set();
      const skull = { complete: true, naturalWidth: 32, naturalHeight: 32 };
      Object.assign(stage, { iconImages: { creature: skull } });
      stage.journal = {
        entry: {
          id: 'entry',
          kind,
          attitude,
          name: '',
          description: '',
          role: '',
          alignment: '',
          personality: '',
          location: '',
          facts: [],
          materials: [],
          links: [],
          portrait: 'handouts/portrait.png',
          stats: { ac: 10, hp: 0, maxHp: 10, loot: '', defeated: true },
        },
      };
      stage.map!.creatures.push({
        id: 'pin',
        x: 0.5,
        y: 0.5,
        journalId: 'entry',
        name: '',
        notes: '',
        visible: false,
        ac: 10,
        hp: 0,
        maxHp: 10,
        loot: '',
        defeated: true,
      });
      const strokes: string[] = [];
      const images: unknown[] = [];
      const context = new Proxy(
        {
          strokeStyle: '',
          stroke() {
            strokes.push(this.strokeStyle);
          },
          drawImage(image: unknown) {
            images.push(image);
          },
        },
        { get: (target, key) => Reflect.get(target, key) ?? (() => {}) },
      ) as unknown as CanvasRenderingContext2D;
      stage.drawEntities(context, 1000, 1600, 1);
      assert.equal(
        strokes[0],
        color,
        'selection and defeated status must not replace the attitude border',
      );
      assert.deepEqual(
        images,
        attitude === 'hostile' ? [skull] : [],
        'only hostility uses the skull; profile portraits are never rendered',
      );
    }
  }
});
