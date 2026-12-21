import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deityCard, parseDeityCatalog } from '../src/features/catalogs/deity-catalog.ts';

const sample = {
  format: 'gitrealms-deities' as const,
  version: 1 as const,
  name: 'Forgotten Realms',
  entries: [
    {
      id: 'fr-lathander',
      name: 'Lathander',
      setting: 'Forgotten Realms',
      pantheon: 'Faerûnian human pantheon',
      alignment: 'NG',
      domains: ['Life', 'Light'],
      symbol: 'Road traveling into a sunrise',
      cult: 'Culto della nascita e del rinnovamento.',
      source: 'D&D Basic Rules',
      edition: '5e',
      image: 'deity-forgotten-realms.png',
    },
  ],
};

test('deity catalog validates entries and renders a player-safe profile', () => {
  const catalog = parseDeityCatalog(sample);
  assert.equal(catalog.entries.length, 1);
  const card = deityCard(catalog.entries[0]);
  assert.equal(card.title, 'Lathander');
  assert.match(card.fields.map((field) => field[1]).join(' '), /Life/);
});

test('deity catalog rejects duplicate identifiers', () => {
  assert.throws(() =>
    parseDeityCatalog({ ...sample, entries: [sample.entries[0], sample.entries[0]] }),
  );
});
