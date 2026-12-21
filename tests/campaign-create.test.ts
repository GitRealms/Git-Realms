import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  campaignName,
  initialMapFiles,
  attachCampaignFolder,
} from '../src/domain/campaign/campaign-create.ts';
import { translate } from '../src/ui/i18n.ts';
import type { DirectoryHandle, Session } from '../src/domain/types.ts';

// A real directory tree contract: lookup without create must never mutate it.
function directory(name: string): DirectoryHandle & { children: Map<string, DirectoryHandle> } {
  const children = new Map<string, DirectoryHandle>();
  return {
    kind: 'directory',
    name,
    children,
    async *entries() {
      yield* children.entries();
    },
    async getDirectoryHandle(child, options) {
      let value = children.get(child);
      if (!value && options?.create) {
        value = directory(child);
        children.set(child, value);
      }
      if (!value) throw new DOMException('Missing', 'NotFoundError');
      return value;
    },
    async getFileHandle() {
      throw new Error('No files should be written during attachment');
    },
    async removeEntry(child) {
      children.delete(child);
    },
    async queryPermission() {
      return 'granted';
    },
    async requestPermission() {
      return 'granted';
    },
  };
}
test('new campaign names and map phase collisions are validated before writing', () => {
  assert.equal(campaignName('  La città perduta  '), 'La città perduta');
  for (const name of [
    '',
    '../outside',
    'foo/bar',
    'foo\\bar',
    '.hidden',
    'CON',
    'NUL.txt',
    'x.',
    'a\0b',
  ])
    assert.throws(() => campaignName(name));
  const file = (name: string) => new File(['image'], name);
  assert.equal(initialMapFiles([file('taverna_day.png'), file('taverna_notte.png')]).size, 2);
  assert.throws(() => initialMapFiles([file('A.png'), file('a.PNG')]));
  assert.throws(() => initialMapFiles([file('a_day.png'), file('a_giorno.jpg')]));
  assert.throws(() => initialMapFiles([file('a.gif')]));
});
test('campaign folders never replace existing content and preserve Git repository scaffolding', async () => {
  const root = directory('campaigns'),
    existing = directory('Adventure');
  root.children.set('Adventure', existing);
  const session = { campaign: { name: 'Adventure' }, handle: null } as Session;
  await assert.rejects(attachCampaignFolder(session, root, false), /Esiste già/);
  assert.equal(session.handle, null);
  assert.equal(existing.children.size, 0);
  await assert.rejects(attachCampaignFolder(session, root, true), /contiene già/);
  const gitRepo = directory('git-repo');
  gitRepo.children.set('.git', directory('.git'));
  await attachCampaignFolder(session, gitRepo, true);
  assert.equal(session.handle, gitRepo);
  assert.deepEqual([...gitRepo.children.keys()], ['.git', 'maps', 'state', 'handouts', 'effects']);
});
test('English copy handles dynamic labels while preserving authored names and literal dollar signs', () => {
  assert.equal(translate('Nuova campagna', 'en'), 'New campaign');
  assert.equal(translate('Nuova campagna', 'it'), 'Nuova campagna');
  assert.equal(translate('SORGENTE · Mappe $&', 'en'), 'SOURCE · Mappe $&');
  assert.equal(translate('Mappe · Giorno / Notte', 'en'), 'Mappe · Day / Night');
  assert.equal(translate('Stanze (3)', 'en'), 'Rooms (3)');
  assert.equal(translate('Rivela nebbia (R)', 'en'), 'Reveal fog (R)');
  assert.equal(
    translate('CA 14 · Solo Master · Statuetta fisica', 'en'),
    'AC 14 · GM only · Physical miniature',
  );
  assert.equal(translate('A private invented note', 'en'), 'A private invented note');
});
