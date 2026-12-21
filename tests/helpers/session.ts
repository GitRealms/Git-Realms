import { newMap } from '../../src/domain/model.ts';
import type { Session } from '../../src/domain/types.ts';

export function testSession(): Session {
  const info = { id: 'm', title: 'Map', sources: { day: 'maps/m.png' } };
  return {
    localId: 'test',
    campaign: {
      version: 1,
      name: 'Test',
      activeMap: 'm',
      curtain: false,
      maps: { m: newMap(info) },
    },
    infos: [info],
    files: new Map([['maps/m.png', new Blob(['map'])]]),
    fogs: new Map([['m', new Blob(['fog'])]]),
    pendingAssets: new Map(),
    handle: null,
    demo: false,
  };
}
export function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
