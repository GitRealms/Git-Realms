import { test } from 'node:test';
import assert from 'node:assert/strict';
import { History } from '../src/features/maps/history.ts';
import { newMap } from '../src/domain/model.ts';

test('history undoes and redoes edits without recording camera navigation', async () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  const history = new History(map);
  map.viewport.x = 0.4;
  history.record(map);
  assert.equal(history.past.length, 0);
  map.notes = 'Un indizio';
  history.record(map, { label: 'Appunti' });
  map.creatures.push({
    id: 'c',
    x: 0.3,
    y: 0.4,
    name: 'Goblin',
    ac: 12,
    hp: 10,
    maxHp: 10,
    loot: '',
    notes: '',
    visible: false,
    defeated: false,
  });
  history.record(map);
  const apply = async (state: object) => {
    Object.assign(map, state);
  };
  await history.step('undo', apply);
  assert.equal(map.creatures.length, 0);
  assert.equal(map.notes, 'Un indizio');
  await history.step('undo', apply);
  assert.equal(map.notes, '');
  assert.equal(map.viewport.x, 0.4);
  await history.step('redo', apply);
  assert.equal(map.notes, 'Un indizio');
  map.notes = 'Altro';
  history.record(map);
  assert.equal(history.future.length, 0);
});
test('text edits merge and the history is bounded', () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  const history = new History(map);
  for (const text of ['A', 'Ab', 'Abc']) {
    map.notes = text;
    history.record(map, { merge: 'notes' });
  }
  assert.equal(history.past.length, 1);
  assert.equal(history.past[0].before.notes, '');
  assert.equal(history.past[0].after.notes, 'Abc');
  for (let i = 0; i < 50; i++) {
    map.title = String(i);
    history.record(map);
  }
  assert.equal(history.past.length, 40);
});
test('fog history preserves before/after binary snapshots, and failed restores keep the entry', async () => {
  const map = newMap({ id: 'm', title: 'M', sources: { day: 'm.png' } });
  const history = new History(map);
  const before = new Blob(['black']),
    after = new Blob(['revealed']);
  history.record(map, { beforeFog: Promise.resolve(before), afterFog: Promise.resolve(after) });
  await assert.rejects(() =>
    history.step('undo', async () => {
      throw new Error('decode');
    }),
  );
  assert.equal(history.past.length, 1);
  assert.equal(history.future.length, 0);
  await history.step('undo', async (_state, fog) => {
    assert.equal(await fog!.text(), 'black');
  });
  await history.step('redo', async (_state, fog) => {
    assert.equal(await fog!.text(), 'revealed');
  });
});
