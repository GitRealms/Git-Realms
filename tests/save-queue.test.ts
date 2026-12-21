import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SaveQueue } from '../src/persistence/save-queue.ts';
import { removeMediaFile, readDirectory } from '../src/persistence/campaign-files.ts';
import { testSession, deferred } from './helpers/session.ts';
import { MemoryDirectory } from './helpers/memory-directory.ts';
import type { SaveStatus } from '../src/domain/types.ts';

function setup() {
  const session = testSession();
  const disk = new MemoryDirectory();
  session.handle = disk.root;
  session.pendingAssets!.set('maps/m.png', session.files.get('maps/m.png')!);
  const statuses: SaveStatus[] = [];
  const queue = new SaveQueue({
    snapshot: async () => ({
      ...session,
      campaign: structuredClone(session.campaign),
      fogs: new Map(session.fogs),
      pendingAssets: new Map(session.pendingAssets),
    }),
    cache: async () => {},
    status: (status) => statuses.push(status),
  });
  return { session, disk, queue, statuses };
}

test('save writes assets and fog before metadata, skips unchanged binary data and can reopen the folder', async () => {
  const { queue, disk, session } = setup();
  queue.dirty();
  await queue.flush();
  assert.deepEqual(
    disk.events.filter((x) => x.startsWith('commit:')),
    ['commit:maps/m.png', 'commit:state/m_fow.png', 'commit:campaign.json'],
  );
  assert.equal(await disk.files.get('state/m_fow.png')!.text(), 'fog');
  session.campaign.name = 'Changed';
  queue.dirty();
  await queue.flush();
  assert.equal(disk.events.filter((x) => x === 'write:maps/m.png').length, 1);
  assert.equal(disk.events.filter((x) => x === 'write:state/m_fow.png').length, 1);
  assert.equal((await readDirectory(disk.root)).campaign.name, 'Changed');
});

test('concurrent flushes serialize writes and drain edits made during an older snapshot', async () => {
  const { queue, disk, session } = setup();
  const started = deferred(),
    release = deferred();
  let first = true,
    active = 0,
    maximum = 0;
  disk.beforeWrite = async () => {
    maximum = Math.max(maximum, ++active);
    if (first) {
      first = false;
      started.resolve();
      await release.promise;
    }
    active--;
  };
  queue.dirty();
  const older = queue.flush();
  await started.promise;
  session.campaign.name = 'Latest';
  session.fogs.set('m', new Blob(['latest fog']));
  queue.dirty();
  const newer = queue.flush();
  release.resolve();
  await Promise.all([older, newer, queue.flush()]);
  assert.equal(maximum, 1);
  assert.equal(queue.saved, queue.revision);
  assert.equal(JSON.parse(await disk.files.get('campaign.json')!.text()).name, 'Latest');
  assert.equal(await disk.files.get('state/m_fow.png')!.text(), 'latest fog');
});

test('failed binary writes abort the stream, retain unsaved revisions and retry without committing new metadata', async () => {
  const { queue, disk, session, statuses } = setup();
  queue.dirty();
  await queue.flush();
  const original = await disk.files.get('campaign.json')!.text();
  session.campaign.name = 'Unsaved';
  session.fogs.set('m', new Blob(['new fog']));
  disk.beforeWrite = async (path) => {
    if (path.endsWith('.png')) throw new Error('disk full');
  };
  queue.dirty();
  await assert.rejects(() => queue.flush(), /disk full/);
  assert.equal(await disk.files.get('campaign.json')!.text(), original);
  assert.ok(disk.events.includes('abort:state/m_fow.png'));
  assert.equal(statuses.at(-1), 'error');
  assert.ok(queue.saved < queue.revision);
  disk.beforeWrite = async () => {};
  await queue.flush();
  assert.equal(statuses.at(-1), 'disk');
  assert.equal(JSON.parse(await disk.files.get('campaign.json')!.text()).name, 'Unsaved');
});

test('cache failures report an error before writing disk and remain retryable', async () => {
  const session = testSession(),
    disk = new MemoryDirectory();
  session.handle = disk.root;
  let failed = true;
  const queue = new SaveQueue({
    snapshot: async () => session,
    cache: async () => {
      if (failed) throw new Error('quota');
    },
    status: () => {},
  });
  queue.dirty();
  await assert.rejects(() => queue.flush(), /quota/);
  assert.deepEqual(disk.events, []);
  assert.equal(queue.saved, 0);
  failed = false;
  await queue.flush();
  assert.equal(queue.saved, 1);
});

test('changing directory handles rewrites all assets, and browser-only saves report local status', async () => {
  const { queue, session, statuses } = setup();
  queue.dirty();
  await queue.flush();
  const other = new MemoryDirectory();
  session.handle = other.root;
  queue.dirty();
  await queue.flush();
  assert.ok(other.files.has('maps/m.png'));
  assert.ok(other.files.has('state/m_fow.png'));
  session.handle = null;
  queue.dirty();
  await queue.flush();
  assert.equal(statuses.at(-1), 'local');
});

test('deleting a gallery file after flushing prevents resurrection by subsequent saves', async () => {
  const { queue, disk, session } = setup();
  const path = 'handouts/Clue.svg',
    blob = new Blob(['clue']);
  session.files.set(path, blob);
  session.pendingAssets!.set(path, blob);
  queue.dirty();
  await queue.flush();
  await removeMediaFile(disk.root, path);
  session.files.delete(path);
  session.pendingAssets!.delete(path);
  queue.writtenAssets.delete(path);
  queue.dirty();
  await queue.flush();
  assert.equal(disk.files.has(path), false);
  await removeMediaFile(disk.root, path); // Already absent is a successful deletion.
});

test('journal metadata is committed after its PDF and portrait; native reopen preserves shared references', async () => {
  const { queue, disk, session } = setup();
  const { newJournalEntry } = await import('../src/features/journal/journal.ts');
  const entry = newJournalEntry('npc');
  entry.name = 'Oste';
  entry.portrait = 'handouts/portrait.svg';
  entry.materials = ['handouts/letter.pdf'];
  session.campaign.version = 2;
  session.campaign.journal = { npc: entry };
  for (const [path, blob] of [
    ['handouts/letter.pdf', new Blob(['%PDF-1.4\nletter'], { type: 'application/pdf' })],
    [
      'handouts/portrait.svg',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }),
    ],
  ] as const) {
    session.files.set(path, blob);
    session.pendingAssets!.set(path, blob);
  }
  queue.dirty();
  await queue.flush();
  const commits = disk.events.filter((e) => e.startsWith('commit:'));
  assert.ok(
    commits.indexOf('commit:handouts/letter.pdf') < commits.indexOf('commit:campaign.json'),
  );
  const restored = await readDirectory(disk.root);
  assert.equal(restored.campaign.journal?.npc.name, 'Oste');
  assert.equal(restored.campaign.journal?.npc.materials[0], 'handouts/letter.pdf');
  assert.equal(await restored.files.get('handouts/letter.pdf')!.text(), '%PDF-1.4\nletter');
});
