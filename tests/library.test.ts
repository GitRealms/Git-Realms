import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverCampaigns, discoverImported } from '../src/shared/library.ts';
import { readMediaDirectory } from '../src/features/media/media-assets.ts';
import { MemoryDirectory } from './helpers/memory-directory.ts';

function imported(paths: string[]) {
  return paths.map((path) => {
    const file = new File(['image'], path.split('/').pop()!);
    Object.defineProperty(file, 'webkitRelativePath', { value: 'Source/' + path });
    return file;
  }) as unknown as FileList;
}

test('fallback discovery matches native campaign boundaries and does not offer nested Master illustrations as campaigns', () => {
  const choices = discoverImported(
    imported([
      'Adventure/maps/room.png',
      'Adventure/master/portraits/npc.png',
      'Adventure/handouts/clue.svg',
      'Other/maps/night.png',
    ]),
  );
  assert.deepEqual(
    choices.map((c) => c.path),
    ['Adventure', 'Other'],
  );
  assert.ok(choices[0].files.has('maps/room.png'));
  assert.ok(choices[0].files.has('master/portraits/npc.png'));
  assert.equal(choices[1].files.has('Adventure/maps/room.png'), false);
});

test('a source which is itself a campaign hides nested archive choices', () => {
  const choices = discoverImported(imported(['maps/room.png', 'master/backup/maps/room.png']));
  assert.deepEqual(
    choices.map((c) => c.path),
    [''],
  );
});

test('native discovery skips internal and media folders and respects its depth bound', async () => {
  const fs = new MemoryDirectory();
  for (const dir of [
    '.git',
    'handouts',
    'effects',
    'node_modules',
    'a',
    'a/b',
    'a/b/c',
    'a/b/c/d',
    'a/b/c/d/e',
    'Playable',
    'Playable/maps',
  ])
    fs.directories.add(dir);
  for (const path of [
    '.git/internal.png',
    'handouts/clue.png',
    'effects/fire.svg',
    'node_modules/test.svg',
    'a/b/c/d/e/too-deep.png',
    'Playable/maps/room.png',
  ])
    fs.files.set(path, new Blob());
  assert.deepEqual(
    (await discoverCampaigns(fs.root)).map((c) => c.path),
    ['Playable'],
  );
});

test('missing media directories are empty, permission errors surface, hidden files and excessive nesting are ignored', async () => {
  const fs = new MemoryDirectory();
  assert.equal((await readMediaDirectory(fs.root, 'handouts')).size, 0);
  const denied = {
    ...fs.root,
    getDirectoryHandle: async () => {
      throw new DOMException('Denied', 'NotAllowedError');
    },
  };
  await assert.rejects(() => readMediaDirectory(denied, 'handouts'), /Denied/);
  for (const dir of [
    'handouts',
    'handouts/a',
    'handouts/a/b',
    'handouts/a/b/c',
    'handouts/a/b/c/d',
    'handouts/a/b/c/d/e',
    'handouts/.hidden',
  ])
    fs.directories.add(dir);
  for (const path of [
    'handouts/clue.svg',
    'handouts/.secret.svg',
    'handouts/.hidden/secret.svg',
    'handouts/a/b/c/d/deep.svg',
    'handouts/a/b/c/d/e/ignored.svg',
  ])
    fs.files.set(path, new Blob());
  assert.deepEqual([...(await readMediaDirectory(fs.root, 'handouts')).keys()].sort(), [
    'handouts/a/b/c/d/deep.svg',
    'handouts/clue.svg',
  ]);
});
