import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { TableSync } from '../src/shared/sync.ts';
import { deferred } from './helpers/session.ts';

const options = { timeout: 3000 };
function messages(channel: BroadcastChannel, count: number) {
  const received = deferred<any[]>(),
    values: any[] = [];
  channel.onmessage = (event) => {
    values.push(event.data);
    if (values.length === count) received.resolve(values);
  };
  return received.promise;
}

test(
  'full snapshot is captured immediately and later strokes preserve wire order',
  options,
  async (t) => {
    const peer = new BroadcastChannel('gitrealms-table-v1'),
      sync = new TableSync(false, () => {});
    t.after(() => {
      peer.close();
      sync.close();
    });
    const waiting = deferred<Record<string, unknown>>();
    let captured = false;
    const received = messages(peer, 2);
    sync.full(() => {
      captured = true;
      return waiting.promise;
    });
    sync.send('FOG_STROKE', { mapId: 'm', stroke: 1 });
    assert.equal(captured, true);
    waiting.resolve({ state: { mapId: 'm' } });
    assert.deepEqual(
      (await received).map((x) => x.type),
      ['FULL_SYNC', 'FOG_STROKE'],
    );
  },
);

test(
  'a rejected queued snapshot is observed immediately and does not poison later messages',
  options,
  async (t) => {
    const peer = new BroadcastChannel('gitrealms-table-v1'),
      sync = new TableSync(false, () => {});
    t.after(() => {
      peer.close();
      sync.close();
    });
    const errors = t.mock.method(console, 'error', () => {});
    const blocked = deferred<Record<string, unknown>>();
    const received = messages(peer, 2);
    sync.full(() => blocked.promise);
    sync.full(async () => {
      throw new Error('encoding failed');
    });
    await setImmediate();
    sync.send('STATE', { state: { mapId: 'm' }, type: 'SPOOF', protocol: 99 });
    blocked.resolve({ state: { mapId: 'm' } });
    const values = await received;
    assert.deepEqual(
      values.map((x) => x.type),
      ['FULL_SYNC', 'STATE'],
    );
    assert.equal(values[1].protocol, 1);
    assert.equal(errors.mock.callCount(), 1);
  },
);

test(
  'Player handles asynchronous snapshots before later state and recovers after receiver errors',
  options,
  async (t) => {
    const started = deferred(),
      release = deferred(),
      done = deferred();
    const order: string[] = [];
    t.mock.method(console, 'error', () => {});
    const player = new TableSync(true, async (data) => {
      if (data.type === 'FULL_SYNC') {
        order.push('start');
        started.resolve();
        await release.promise;
        order.push('end');
      }
      if (data.type === 'FAIL') throw new Error('decode failed');
      if (data.type === 'STATE') {
        order.push('state');
        done.resolve();
      }
    });
    const peer = new BroadcastChannel('gitrealms-table-v1');
    t.after(() => {
      player.close();
      peer.close();
    });
    peer.postMessage({ protocol: 8, type: 'STATE' });
    peer.postMessage({ protocol: 1, type: 'FULL_SYNC' });
    await started.promise;
    peer.postMessage({ protocol: 1, type: 'FAIL' });
    peer.postMessage({ protocol: 1, type: 'STATE' });
    assert.deepEqual(order, ['start']);
    release.resolve();
    await done.promise;
    assert.deepEqual(order, ['start', 'end', 'state']);
  },
);

test(
  'Master responds to sync requests and heartbeats but ignores Player state',
  options,
  async (t) => {
    const full = deferred(),
      beat = deferred();
    const types: string[] = [];
    const master = new TableSync(
      false,
      (data) => {
        types.push(data.type);
        beat.resolve();
      },
      () => full.resolve(),
    );
    const peer = new BroadcastChannel('gitrealms-table-v1');
    t.after(() => {
      master.close();
      peer.close();
    });
    peer.postMessage({ protocol: 1, type: 'STATE' });
    peer.postMessage({ protocol: 1, type: 'REQUEST_FULL_SYNC' });
    await full.promise;
    peer.postMessage({ protocol: 1, type: 'HEARTBEAT' });
    await beat.promise;
    assert.deepEqual(types, ['HEARTBEAT']);
  },
);

test('closing a sync channel drops queued work and future messages cleanly', options, async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const sync = new TableSync(false, () => {}),
    gate = deferred<Record<string, unknown>>();
  sync.full(() => gate.promise);
  sync.send('STATE');
  sync.close();
  gate.resolve({});
  await sync.outgoing;
  sync.send('STATE');
  sync.full(async () => ({}));
  await sync.outgoing;
  assert.equal(errors.mock.callCount(), 0);
});
