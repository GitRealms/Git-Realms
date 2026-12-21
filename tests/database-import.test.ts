import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDatabase, serializeDatabase } from '../src/features/catalogs/database-import.ts';
import { starterBestiary } from '../src/features/catalogs/bestiary.ts';

const items = {
  format: 'gitrealms-items' as const,
  version: 1 as const,
  name: 'Test items',
  attribution: 'Test source',
  entries: [],
};

test('database export preserves source metadata and round-trips through validation', () => {
  const parsed = parseDatabase({
    format: 'gitrealms-database',
    version: 1,
    name: 'Test database',
    source: { url: 'https://example.com/database.json', revision: 'abc123' },
    bestiary: starterBestiary(),
    items,
  });
  const exported = serializeDatabase(parsed);
  const restored = parseDatabase(exported);
  assert.equal(restored.name, 'Test database');
  assert.deepEqual(restored.source, {
    url: 'https://example.com/database.json',
    revision: 'abc123',
  });
  assert.equal(restored.creatures.entries.length, 35);
  assert.deepEqual(restored.items.entries, []);
});

test('database import rejects unsafe source metadata before catalog parsing', () => {
  assert.throws(
    () =>
      parseDatabase({
        format: 'gitrealms-database',
        version: 1,
        source: { url: 'http://example.com/database.json' },
        bestiary: starterBestiary(),
        items,
      }),
    /Metadati del database non validi/,
  );
});
