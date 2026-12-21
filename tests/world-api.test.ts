import test from 'node:test';
import assert from 'node:assert/strict';
import { newMap } from '../src/domain/model.ts';
import {
  applyWorldDraft,
  previewWorldDraft,
  searchWorld,
  worldContext,
} from '../src/domain/world/world-api.ts';
import type { Campaign } from '../src/domain/types.ts';

const campaign = (): Campaign => ({
  version: 2,
  name: 'Daggerford',
  activeMap: 'daggerford',
  curtain: false,
  maps: { daggerford: newMap({ id: 'daggerford', title: 'Daggerford', sources: {} }) },
  journal: {},
});

test('world API previews and applies a coherent place, NPC, link and pin', () => {
  const initial = campaign();
  const draft = {
    operations: [
      {
        type: 'create-entry' as const,
        entry: {
          id: 'nashkell',
          kind: 'place' as const,
          name: 'Nashkell',
          location: 'Costa della Spada',
        },
      },
      {
        type: 'create-entry' as const,
        entry: {
          id: 'nashkell-guard',
          kind: 'npc' as const,
          name: 'Capitana Elira',
          role: 'Guardia cittadina',
        },
      },
      {
        type: 'link-entries' as const,
        fromId: 'nashkell-guard',
        toId: 'nashkell',
        reason: 'È responsabile della sicurezza della città.',
      },
      {
        type: 'add-pin' as const,
        mapId: 'daggerford',
        pin: {
          id: 'nashkell-road',
          x: 0.8,
          y: 0.3,
          title: 'Strada per Nashkell',
          journalId: 'nashkell',
        },
      },
    ],
  };
  const preview = previewWorldDraft(initial, draft);
  assert.equal(Object.keys(initial.journal || {}).length, 0);
  assert.equal(preview.changes.length, 4);
  const updated = applyWorldDraft(initial, draft);
  assert.equal(updated.journal?.nashkell?.name, 'Nashkell');
  assert.deepEqual(updated.journal?.['nashkell-guard']?.links, [
    { id: 'nashkell', reason: 'È responsabile della sicurezza della città.' },
  ]);
  assert.equal(updated.maps.daggerford.pins[0].journalId, 'nashkell');
});

test('world API rejects invalid coordinates and dangling links without mutating the campaign', () => {
  const initial = campaign();
  assert.throws(
    () =>
      previewWorldDraft(initial, {
        operations: [
          { type: 'add-pin', mapId: 'daggerford', pin: { x: 2, y: 0.5, title: 'Fuori mappa' } },
        ],
      }),
    /Pin non valido/,
  );
  assert.throws(
    () =>
      previewWorldDraft(initial, {
        operations: [
          { type: 'link-entries', fromId: 'missing', toId: 'also-missing', reason: 'x' },
        ],
      }),
    /Scheda non trovata/,
  );
  assert.equal(initial.maps.daggerford.pins.length, 0);
});

test('world search and context expose only useful world metadata', () => {
  const current = campaign();
  current.journal!.nashkell = {
    id: 'nashkell',
    kind: 'place',
    name: 'Nashkell',
    description: 'Una città fortificata',
    role: '',
    alignment: '',
    personality: '',
    location: 'sud',
    status: 'active',
    attitude: 'neutral',
    facts: [{ id: 'fact', text: 'Ha un mercato importante.' }],
    materials: [],
    links: [],
  };
  assert.equal(searchWorld(current, 'mercato')[0].id, 'nashkell');
  assert.deepEqual(worldContext(current).maps, [{ id: 'daggerford', title: 'Daggerford' }]);
  assert.equal(worldContext(current).entries[0].name, 'Nashkell');
});
