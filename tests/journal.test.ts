import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMap, parseCampaign, playerState, clone } from '../src/domain/model.ts';
import {
  applyJournalPatch,
  attitudes,
  entryFor,
  newJournalEntry,
  validJournalEntry,
} from '../src/features/journal/journal.ts';
import { History } from '../src/features/maps/history.ts';
import { campaignArchiveEntries } from '../src/domain/campaign/campaign-archive.ts';
import { loadFiles } from '../src/persistence/storage.ts';
import { testSession } from './helpers/session.ts';
import type { JournalPatch } from '../src/domain/types.ts';
import { starterBestiary } from '../src/features/catalogs/bestiary.ts';
import { diagnoseWorld } from '../src/domain/world/world-diagnostics.ts';

test('one private journal entry survives multiple map bindings; version 1 stays readable and unknown versions are rejected', () => {
  const s = testSession();
  const c = s.campaign;
  c.version = 2;
  c.journal = { n: newJournalEntry('n') };
  c.journal.n.name = 'Oste';
  c.journal.n.facts = [{ id: 'f', text: 'Ha una chiave' }];
  const pin = {
    id: 'p',
    x: 0.2,
    y: 0.3,
    number: 1,
    title: 'Vecchio titolo',
    notes: '',
    journalId: 'n',
  };
  c.maps.m.pins.push(pin);
  c.maps.second = newMap({ id: 'second', title: 'Second', sources: {} });
  c.maps.second.pins.push({ ...pin, id: 'p2' });
  assert.equal(entryFor(c, pin), c.journal.n);
  assert.equal(parseCampaign(JSON.stringify(c)).journal?.n.name, 'Oste');
  assert.ok(!JSON.stringify(playerState(c)).includes('journal'));
  assert.ok(!JSON.stringify(playerState(c)).includes('Ha una chiave'));
  assert.equal(parseCampaign(JSON.stringify({ ...c, version: 1 })).version, 1);
  assert.throws(() => parseCampaign(JSON.stringify({ ...c, version: 999 })));
  assert.equal(attitudes.neutral.color, '#76cfff');
  assert.equal(new Set(Object.values(attitudes).map((a) => a.glyph)).size, 3);
});
test('campaigns may carry a validated snapshot of catalog entries used on the map', () => {
  const campaign = testSession().campaign;
  const creature = starterBestiary().entries[0];
  campaign.database = {
    version: 1,
    collections: [creature.collection!],
    creatures: { [creature.id]: creature },
  };
  const parsed = parseCampaign(JSON.stringify(campaign));
  assert.equal(parsed.database?.creatures[creature.id].name, creature.name);
  assert.throws(() =>
    parseCampaign(
      JSON.stringify({
        ...campaign,
        database: { ...campaign.database, creatures: { bad: { ...creature, id: 'other' } } },
      }),
    ),
  );
});
test('world diagnostics identify unplaced places, duplicate names and missing replacement links', () => {
  const campaign = testSession().campaign;
  campaign.journal = {
    one: { ...newJournalEntry('one', 'place'), name: 'Daggerford' },
    two: { ...newJournalEntry('two', 'place'), name: 'Daggerford', status: 'replaced' },
  };
  const diagnostics = diagnoseWorld(campaign);
  assert.equal(diagnostics.filter((item) => item.kind === 'duplicate-name').length, 2);
  assert.equal(
    diagnostics.some((item) => item.kind === 'unplaced'),
    true,
  );
  assert.equal(
    diagnostics.some((item) => item.kind === 'replacement-without-link'),
    true,
  );
});
test('journal validation rejects malformed fields, unsafe paths, dangling references and duplicate facts', () => {
  const s = testSession();
  s.campaign.version = 2;
  const entry = newJournalEntry('n');
  entry.name = 'NPC';
  s.campaign.journal = { n: entry };
  for (const modify of [
    (e: any) => (e.attitude = 'unknown'),
    (e: any) => (e.materials = ['handouts/../secret.png']),
    (e: any) => (e.portrait = 'effects/x.svg'),
    (e: any) => (e.stats = { ac: 10, hp: 30, maxHp: 20, loot: '' }),
    (e: any) =>
      (e.facts = [
        { id: 'f', text: 'A' },
        { id: 'f', text: 'B' },
      ]),
    (e: any) => (e.links = [{ id: 'missing', reason: '' }]),
  ]) {
    const c = clone(s.campaign);
    modify(c.journal!.n);
    assert.throws(() => parseCampaign(JSON.stringify(c)));
  }
  assert.equal(validJournalEntry({ ...entry, description: 42 }), false);
  s.campaign.maps.m.pins.push({
    id: 'p',
    x: 0.2,
    y: 0.2,
    number: 1,
    title: '',
    notes: '',
    journalId: 'missing',
  });
  assert.throws(() => parseCampaign(JSON.stringify(s.campaign)));
});
test('journal changes and map bindings are one undoable step and asset history protects portraits and documents', async () => {
  const s = testSession();
  const c = s.campaign;
  const map = c.maps.m;
  const h = new History(map);
  const entry = newJournalEntry('n');
  entry.name = 'NPC';
  entry.portrait = 'handouts/portrait.svg';
  entry.materials = ['handouts/letter.pdf'];
  const patch: JournalPatch = {
    entries: [{ id: 'n', after: entry }],
    bindings: [{ mapId: 'm', kind: 'pins', id: 'p', after: 'n' }],
  };
  map.pins.push({ id: 'p', x: 0.2, y: 0.2, number: 1, title: 'NPC', notes: '', journalId: 'n' });
  c.journal = { n: clone(entry) };
  h.record(map, { journal: patch });
  assert.equal(h.past.length, 1);
  assert.equal(h.usesAsset('handouts/letter.pdf'), true);
  await h.step('undo', async (state, _fog, change) => {
    applyJournalPatch(c, change!, 'undo', 'm');
    Object.assign(map, state);
  });
  assert.equal(Object.hasOwn(c.journal, 'n'), false);
  assert.equal(map.pins.length, 0);
  await h.step('redo', async (state, _fog, change) => {
    applyJournalPatch(c, change!, 'redo', 'm');
    Object.assign(map, state);
  });
  assert.equal(map.pins[0].journalId, 'n');
  assert.equal(c.journal.n.name, 'NPC');
  const before = clone(c.journal.n);
  c.journal.n.name = 'Modificato altrove';
  assert.throws(
    () =>
      applyJournalPatch(c, { entries: [{ id: 'n', after: before }], bindings: [] }, 'undo', 'm'),
    /altrove/,
  );
  assert.equal(c.journal.n.name, 'Modificato altrove');
});
test('native/fallback loads and ZIP retain journal assets; missing linked files abort opening', async () => {
  const s = testSession();
  const entry = newJournalEntry('n');
  entry.name = 'NPC';
  entry.materials = ['handouts/letter.pdf'];
  s.campaign.version = 2;
  s.campaign.journal = { n: entry };
  s.files.set('handouts/letter.pdf', new Blob(['%PDF-1.4\nexample'], { type: 'application/pdf' }));
  const archive = new Map(campaignArchiveEntries(s));
  assert.ok(archive.has('handouts/letter.pdf'));
  const loaded = await loadFiles(archive, 'Test');
  assert.equal(loaded.campaign.journal?.n.materials[0], 'handouts/letter.pdf');
  archive.delete('handouts/letter.pdf');
  await assert.rejects(loadFiles(archive, 'Test'), /Materiale/);
  s.files.delete('handouts/letter.pdf');
  assert.throws(() => campaignArchiveEntries(s), /mancante/);
});

test('undo cannot delete a shared profile newly bound from another map or referenced by another profile', () => {
  const s = testSession();
  const c = s.campaign;
  const e = newJournalEntry('n');
  e.name = 'NPC';
  c.journal = { n: e };
  c.maps.other = newMap({ id: 'other', title: 'Other', sources: {} });
  c.maps.other.pins.push({
    id: 'p',
    x: 0.2,
    y: 0.2,
    number: 1,
    title: '',
    notes: '',
    journalId: 'n',
  });
  const patch: JournalPatch = { entries: [{ id: 'n', after: clone(e) }], bindings: [] };
  assert.throws(() => applyJournalPatch(c, patch, 'undo', 'm'), /altra mappa/);
  assert.equal(c.journal.n.name, 'NPC');
  c.maps.other.pins = [];
  const linked = newJournalEntry('linked', 'place');
  linked.name = 'Place';
  linked.links = [{ id: 'n', reason: 'Lives here' }];
  c.journal.linked = linked;
  assert.throws(() => applyJournalPatch(c, patch, 'undo', 'm'), /altre informazioni/);
  assert.equal(c.journal.n.name, 'NPC');
});

test('undoing a binding-only edit preserves newer profile content and refuses to replace a newer binding', () => {
  const s = testSession();
  const c = s.campaign;
  const entry = newJournalEntry('n');
  entry.name = 'Updated elsewhere';
  c.journal = { n: entry };
  c.maps.m.pins.push({ id: 'p', x: 0.2, y: 0.2, number: 1, title: '', notes: '', journalId: 'n' });
  const patch: JournalPatch = {
    entries: [],
    bindings: [{ mapId: 'm', kind: 'pins', id: 'p', after: 'n' }],
  };
  applyJournalPatch(c, patch, 'undo', 'm');
  assert.equal(c.maps.m.pins[0].journalId, undefined);
  assert.equal(c.journal.n.name, 'Updated elsewhere');
  c.maps.m.pins[0].journalId = 'another';
  assert.throws(() => applyJournalPatch(c, patch, 'redo', 'm'), /altrove/);
  assert.equal(c.maps.m.pins[0].journalId, 'another');
});

test('character map sharing is explicit, detached and contains only geometry without portraits or attitude', () => {
  const c = testSession().campaign;
  const entry = newJournalEntry('npc-portrait', 'npc');
  Object.assign(entry, {
    name: 'Private NPC',
    portrait: 'handouts/private.png',
    personality: 'Secret plan',
  });
  c.journal = { [entry.id]: entry };
  c.maps.m.creatures.push({
    id: 'npc-pin',
    x: 0.3,
    y: 0.4,
    journalId: entry.id,
    name: entry.name,
    notes: 'Private notes',
    loot: 'Key',
    ac: 17,
    hp: 12,
    maxHp: 12,
    visible: true,
    defeated: false,
  });
  assert.deepEqual(playerState(c).creatures, []); // Legacy visibility is insufficient.
  entry.showOnMap = true;
  assert.equal(validJournalEntry(entry), true);
  const snapshot = playerState(c);
  assert.deepEqual(snapshot.creatures, [{ id: 'npc-pin', x: 0.3, y: 0.4 }]);
  assert.doesNotMatch(JSON.stringify(snapshot), /Private|Secret|private.png|journalId|personality/);
  snapshot.creatures[0].x = 0.9;
  assert.equal(c.maps.m.creatures[0].x, 0.3);
  entry.kind = 'monster';
  assert.deepEqual(playerState(c).creatures, [{ id: 'npc-pin', x: 0.3, y: 0.4 }]);
  entry.kind = 'item';
  assert.deepEqual(playerState(c).creatures, []);
  assert.equal(validJournalEntry({ ...entry, showOnMap: 'yes' }), false);
});
