import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  doorDiscovered,
  doorEnds,
  doorLeaves,
  doorLocked,
  doorPaint,
  spanGeometry,
} from '../src/features/maps/doors.ts';
import { defaultTrap } from '../src/features/maps/entities.ts';
import { parseCampaign, playerState } from '../src/domain/model.ts';
import { History } from '../src/features/maps/history.ts';
import { testSession } from './helpers/session.ts';
import type { Door } from '../src/domain/types.ts';
const door = (): Door => ({
  id: 'door',
  x: 0.5,
  y: 0.5,
  name: 'SPOILER',
  requirement: 'SPOILER',
  type: 'secret',
  open: false,
});

test('door geometry uses real map aspect, moves with one anchor and opens one or two leaves at their jambs', () => {
  const from = { x: 0.2, y: 0.3 },
    to = { x: 0.4, y: 0.7 };
  const d = { ...door(), ...spanGeometry(from, to, 2000, 1000) };
  const ends = doorEnds(d, 2000, 1000);
  for (let i = 0; i < 2; i++) {
    const expected = i ? to : from;
    assert.ok(Math.abs(ends[i].x - expected.x) < 1e-10);
    assert.ok(Math.abs(ends[i].y - expected.y) < 1e-10);
  }
  d.open = true;
  const single = doorLeaves(d, 2000, 1000);
  assert.equal(single.length, 1);
  assert.deepEqual(single[0][0], ends[0]);
  d.leaves = 2;
  const double = doorLeaves(d, 2000, 1000);
  assert.equal(double.length, 2);
  assert.deepEqual(double[1][0], ends[1]);
  d.x += 0.1;
  assert.ok(Math.abs(doorEnds(d, 2000, 1000)[0].x - ends[0].x - 0.1) < 1e-10);
});
test('legacy secret doors load, while discovery, opening, locks and attached trap visibility are independent', () => {
  const campaign = testSession().campaign,
    d = door();
  campaign.maps.m.doors = [d];
  assert.ok(parseCampaign(JSON.stringify(campaign)));
  assert.equal(doorDiscovered(d), false);
  d.open = true;
  assert.equal(doorDiscovered(d), true);
  d.discovered = true;
  d.open = false;
  d.locked = true;
  assert.equal(doorDiscovered(d), true);
  assert.equal(doorLocked(d), true);
  d.components = { trap: { ...defaultTrap(), trigger: 'SPOILER', effect: 'SPOILER' } };
  let projected = playerState(campaign);
  assert.equal(projected.doors.length, 1);
  assert.equal(projected.markers.length, 0);
  assert.equal(projected.doors[0].trap, undefined);
  d.components.trap!.showPlayers = true;
  d.geometry = { width: 0.1, angle: 45 };
  Object.assign(d.geometry, { privateNotes: 'SPOILER' });
  d.components.trap!.area = { shape: 'circle', radius: 0.2 };
  Object.assign(d.components.trap!.area, { notes: 'SPOILER' });
  projected = playerState(campaign);
  assert.equal(projected.doors[0].type, 'secret');
  assert.equal(projected.doors[0].trap!.status, 'armed');
  assert.equal(JSON.stringify(projected).includes('SPOILER'), false);
  assert.equal('locked' in projected.doors[0], false);
  d.discovered = false;
  assert.equal(playerState(campaign).doors.length, 0);
});
test('switching off the door capability shares one trap marker, never a second object', () => {
  const campaign = testSession().campaign;
  const d = door();
  d.enabled = false;
  d.components = { trap: { ...defaultTrap(), showPlayers: true } };
  campaign.maps.m.doors = [d];
  const projected = playerState(campaign);
  assert.equal(projected.doors.length, 0);
  assert.equal(projected.markers.length, 1);
  assert.equal(projected.markers[0].id, d.id);
  assert.equal(JSON.stringify(projected).includes('SPOILER'), false);
  delete d.components;
  assert.equal(playerState(campaign).markers.length, 0);
});
test('invalid door geometry, component values and independent states are rejected before loading', () => {
  for (const patch of [
    { geometry: null },
    { geometry: { width: 0, angle: 0 } },
    { geometry: { width: 0.1, angle: Infinity } },
    { leaves: 3 },
    { hinge: 'middle' },
    { swing: 0 },
    { discovered: 'yes' },
    { locked: 1 },
    { enabled: 'yes' },
    { components: { trap: { ...defaultTrap(), status: 'broken' } } },
    { components: { unknown: {} } },
  ]) {
    const campaign = testSession().campaign;
    campaign.maps.m.doors = [Object.assign(door(), patch)];
    assert.throws(() => parseCampaign(JSON.stringify(campaign)));
  }
});
test('history restores attached trap and door together without creating another entity', async () => {
  const map = testSession().campaign.maps.m;
  map.doors = [door()];
  const history = new History(map);
  map.doors[0].components = { trap: defaultTrap() };
  history.record(map);
  await history.step('undo', async (value) => {
    Object.assign(map, value);
  });
  assert.equal(map.doors[0].components, undefined);
  await history.step('redo', async (value) => {
    Object.assign(map, value);
  });
  assert.equal(map.doors.length, 1);
  assert.equal(map.markers.length, 0);
  assert.equal((map.doors[0] as Door).components?.trap?.status, 'armed');
});

test('door paint validates hex colors, preserves automatic colors and projects only public appearance', () => {
  assert.deepEqual(doorPaint({ type: 'normal', open: false }), {
    fill: '#6c5034',
    border: '#d6bd91',
  });
  assert.equal(doorPaint({ type: 'normal', open: true }).border, '#8bbf9d');
  assert.equal(doorPaint({ type: 'secret', open: false }).border, '#e879f9');
  const campaign = testSession().campaign;
  const d = {
    ...door(),
    type: 'normal' as const,
    style: { fill: '#1255aa', border: '#c6f34a', privateNotes: 'SPOILER' },
  };
  campaign.maps.m.doors = [d];
  assert.ok(parseCampaign(JSON.stringify(campaign)));
  assert.deepEqual(playerState(campaign).doors[0].style, { fill: '#1255aa', border: '#c6f34a' });
  assert.equal(JSON.stringify(playerState(campaign)).includes('SPOILER'), false);
  for (const style of [
    null,
    {},
    { fill: 'red', border: '#ffffff' },
    { fill: '#000000', border: 'url(secret)' },
  ]) {
    Object.assign(d, { style });
    assert.throws(() => parseCampaign(JSON.stringify(campaign)));
  }
});
