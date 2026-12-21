import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beastEntry, parseBestiary, starterBestiary } from '../src/features/catalogs/bestiary.ts';
import { validJournalEntry } from '../src/features/journal/journal.ts';
import { copyEntity, pasteEntity } from '../src/shared/entity-clipboard.ts';
import { newMap } from '../src/domain/model.ts';
import { History } from '../src/features/maps/history.ts';
import { applyJournalPatch } from '../src/features/journal/journal.ts';
import type { Creature, Campaign } from '../src/domain/types.ts';

const newCampaign = (): Campaign => ({
  version: 2,
  name: 'Test',
  activeMap: 'one',
  curtain: false,
  maps: {},
});

test('all 35 starter creatures are placeable, with SRD and original homebrew clearly distinguished', () => {
  const pack = parseBestiary(starterBestiary());
  assert.equal(pack.entries.length, 35);
  assert.equal(pack.entries.filter((b) => !b.incomplete).length, 35);
  assert.equal(pack.entries.filter((b) => b.source === 'SRD 5.1 · CC BY 4.0').length, 33);
  assert.match(pack.attribution, /Creative Commons Attribution 4.0/);
  for (const b of pack.entries) {
    assert.ok(b.name && b.englishName && b.description && b.descriptionIt);
    for (const language of ['it', 'en'] as const) {
      const instance = beastEntry(b, `instance-${b.id}`, language);
      assert.ok(validJournalEntry(instance));
      assert.equal(instance.name, language === 'it' ? b.name : b.englishName);
      assert.equal(instance.description, language === 'it' ? b.descriptionIt : b.description);
    }
  }
  for (const id of ['srd51-pixie', 'srd51-bullywug']) {
    const template = pack.entries.find((b) => b.id === id)!;
    assert.match(template.source, /Homebrew GitRealms/);
    assert.ok(template.ac! > 0 && template.hp! > 0 && template.cr);
    const entry = beastEntry(template, `instance-${id}`);
    assert.equal(entry.kind, 'monster');
    assert.equal(entry.stats!.hp, template.hp);
    assert.equal(entry.stats!.cr, template.cr);
    assert.match(entry.personality, /not an official D&D stat block/);
    assert.ok(!entry.personality.includes(pack.attribution));
  }
  const zombie = pack.entries.find((b) => b.id === 'srd51-zombie')!;
  assert.deepEqual([zombie.ac, zombie.hp, zombie.cr], [8, 22, '1/4']);
  assert.ok(beastEntry(zombie, 'zombie-instance').personality.includes(pack.attribution));
});
test('older starter imports gain an Italian description when their original text still matches', () => {
  const pack = starterBestiary();
  const owlbear = pack.entries.find((beast) => beast.id === 'srd51-owlbear')!;
  const { descriptionIt, ...legacy } = owlbear;
  const customized = { ...legacy, description: 'La bestia che vive vicino al guado.' };
  const removed = { ...legacy, descriptionIt: '' };
  const personal = { ...legacy, id: 'my-owlbear' };

  assert.equal(
    parseBestiary({ ...pack, entries: [legacy] }).entries[0].descriptionIt,
    descriptionIt,
  );
  for (const entry of [customized, removed, personal]) {
    const imported = parseBestiary({ ...pack, entries: [entry] }).entries[0];
    assert.equal(beastEntry(imported, 'placed', 'it').description, entry.description);
  }
});
test('user templates may remain incomplete, without inventing their missing values', () => {
  const template = {
    ...starterBestiary().entries[0],
    ac: null,
    hp: null,
    cr: '',
    incomplete: true,
  };
  const pack = starterBestiary();
  pack.entries = [template];
  assert.equal(parseBestiary(pack).entries[0].incomplete, true);
  assert.throws(() => beastEntry(template, 'incomplete-instance'));
});
test('imports reject an entire invalid or duplicate pack, remote avatars and dangerous IDs', () => {
  const pack = starterBestiary();
  for (const value of [
    null,
    {},
    { ...pack, version: 2 },
    { ...pack, entries: [pack.entries[0], pack.entries[0]] },
    { ...pack, entries: [{ ...pack.entries[0], portrait: 'https://example.com/avatar.png' }] },
    { ...pack, entries: [{ ...pack.entries[0], id: '__proto__' }] },
    { ...pack, entries: [{ ...pack.entries[0], hp: -2 }] },
    { ...pack, entries: [{ ...pack.entries[0], descriptionIt: [] }] },
  ])
    assert.throws(() => parseBestiary(value));
});
test('monster instances are independent of templates and each other', () => {
  const template = starterBestiary().entries[0];
  const a = beastEntry(template, 'one'),
    b = beastEntry(template, 'two');
  a.stats!.hp = 0;
  a.facts.push({ id: 'secret', text: 'Has a key' });
  assert.equal(b.stats!.hp, template.hp);
  assert.deepEqual(b.facts, []);
  assert.notEqual(a.id, b.id);
});
test('copy preserves geometry, renews entity IDs and retains a canonical NPC across maps', () => {
  const campaign = newCampaign();
  const map = newMap({ id: 'one', title: 'First', sources: {} });
  campaign.maps.one = map;
  campaign.activeMap = 'one';
  const template = starterBestiary().entries[0];
  const npc = beastEntry(template, 'shared');
  npc.kind = 'npc';
  campaign.journal = { shared: npc };
  const creature: Creature = {
    id: 'pin',
    x: 0.3,
    y: 0.4,
    journalId: 'shared',
    name: npc.name,
    ac: 10,
    hp: 10,
    maxHp: 10,
    loot: '',
    notes: '',
    visible: false,
    defeated: false,
  };
  const copy = copyEntity(campaign, 'creatures', creature);
  const pasted = pasteEntity(copy, campaign);
  assert.notEqual(pasted.item.id, creature.id);
  assert.equal(pasted.item.journalId, 'shared');
  assert.equal(pasted.entry, undefined);
  assert.equal(creature.x, 0.3);
  assert.equal(pasted.item.x, 0.325);
  assert.throws(() => pasteEntity(copy, newCampaign()));
});
test('pasting a monster forks private stats and is one undoable journal/map transaction', async () => {
  const campaign = newCampaign();
  const map = newMap({ id: 'one', title: 'First', sources: {} });
  campaign.maps.one = map;
  campaign.activeMap = 'one';
  const entry = beastEntry(starterBestiary().entries[0], 'original');
  campaign.journal = { original: entry };
  const item: Creature = {
    id: 'pin',
    x: 0.3,
    y: 0.4,
    journalId: entry.id,
    name: entry.name,
    ac: entry.stats!.ac,
    hp: entry.stats!.hp,
    maxHp: entry.stats!.maxHp,
    loot: '',
    notes: '',
    visible: false,
    defeated: false,
  };
  map.creatures.push(item);
  const history = new History(map);
  const pasted = pasteEntity(copyEntity(campaign, 'creatures', item), campaign);
  map.creatures.push(pasted.item as Creature);
  campaign.journal[pasted.entry!.id] = pasted.entry!;
  history.record(map, {
    journal: { entries: [{ id: pasted.entry!.id, after: pasted.entry }], bindings: [] },
  });
  assert.notEqual(pasted.item.journalId, entry.id);
  pasted.entry!.stats!.hp = 0;
  assert.notEqual(entry.stats!.hp, 0);
  pasted.entry!.stats!.hp = entry.stats!.hp;
  await history.step('undo', async (state, _fog, patch) => {
    if (patch) applyJournalPatch(campaign, patch, 'undo', 'one');
    Object.assign(map, state);
  });
  assert.equal(map.creatures.length, 1);
  assert.equal(campaign.journal[pasted.entry!.id], undefined);
  await history.step('redo', async (state, _fog, patch) => {
    if (patch) applyJournalPatch(campaign, patch, 'redo', 'one');
    Object.assign(map, state);
  });
  assert.equal(map.creatures.length, 2);
  assert.ok(campaign.journal[pasted.entry!.id]);
});

test('bundled portraits are portable, populate older starter imports and respect personal overrides and removals', async () => {
  const { withStarterPortraits } = await import('../src/features/catalogs/bestiary.ts');
  const hydrated = await withStarterPortraits(starterBestiary());
  assert.equal(hydrated.entries.filter((beast) => !!beast.portrait).length, 35);
  for (const beast of hydrated.entries) {
    assert.match(beast.portrait!, /^data:image\/webp;base64,/);
    assert.ok(validJournalEntry(beastEntry(beast, `art-${beast.id}`)));
  }
  const exported = parseBestiary(JSON.parse(JSON.stringify(hydrated)));
  assert.deepEqual(exported, hydrated);
  const edited = starterBestiary();
  edited.entries[0].portrait = hydrated.entries[1].portrait;
  edited.entries[1].portraitHidden = true;
  const restored = await withStarterPortraits(edited);
  assert.equal(restored.entries[0].portrait, hydrated.entries[1].portrait);
  assert.equal(restored.entries[1].portrait, undefined);
  assert.equal(restored.entries[1].portraitHidden, true);
});

test('collection identity survives mixed-library export, legacy starter reads and campaign instances', () => {
  const old = starterBestiary();
  delete old.collection;
  for (const beast of old.entries) delete beast.collection;
  const migrated = parseBestiary(old);
  assert.equal(migrated.entries[0].collection!.id, 'DND-2014-Starter');
  const custom = { ...old.entries[0], id: 'my-creature' };
  const modern = parseBestiary({
    ...old,
    collection: {
      id: 'test-2024',
      name: 'Test collection 2024',
      edition: '2024',
      version: '2.0.0',
    },
    entries: [custom],
  });
  assert.equal(modern.entries[0].collection!.edition, '2024');
  const mixed = parseBestiary({ ...old, entries: [migrated.entries[0], modern.entries[0]] });
  assert.deepEqual(
    mixed.entries.map((beast) => beast.collection!.id),
    ['DND-2014-Starter', 'test-2024'],
  );
  assert.deepEqual(parseBestiary(JSON.parse(JSON.stringify(mixed))), mixed);
  const instance = beastEntry(modern.entries[0], 'instance');
  assert.match(instance.personality, /Collection: Test collection 2024 · v2.0.0/);
  assert.equal(validJournalEntry(instance), true);
  for (const collection of [
    { id: '__proto__', name: 'Bad' },
    { id: '../escape', name: 'Bad' },
    { id: 'bad', name: '' },
    { id: 'bad', name: 'Bad', edition: 2024 },
  ]) {
    assert.throws(() => parseBestiary({ ...old, collection }));
    assert.throws(() => parseBestiary({ ...old, entries: [{ ...custom, collection }] }));
  }
});
test('maximum allowed template text always fits a valid campaign profile', () => {
  const template = starterBestiary().entries[0];
  template.notes = 'n'.repeat(80000);
  template.source = 's'.repeat(10000);
  assert.equal(validJournalEntry(beastEntry(template, 'long-text')), true);
});
