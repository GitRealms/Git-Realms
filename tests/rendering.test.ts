import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RenderScheduler } from '../src/render-scheduler.ts';
import { visibleGridLines } from '../src/grid-geometry.ts';
import { newMap } from '../src/model.ts';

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
