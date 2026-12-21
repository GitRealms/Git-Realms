import starter from '../../data/bestiary-srd51.json' with { type: 'json' };
import { newJournalEntry } from '../journal/journal.ts';
import type { Language } from '../../ui/i18n.ts';
import type { JournalEntry } from '../../domain/types.ts';

export interface BestiaryCollection {
  id: string;
  name: string;
  edition?: string;
  version?: string;
}
const starterCollection: BestiaryCollection = {
  id: 'DND-2014-Starter',
  name: 'D&D 2014 · Starter',
  edition: '2014',
  version: '0.2.0',
};
const starterById = new Map(starter.entries.map((beast) => [beast.id, beast]));
function validCollection(v: unknown): v is BestiaryCollection {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const c = v as BestiaryCollection;
  return (
    typeof c.id === 'string' &&
    /^[A-Za-z0-9._-]{1,200}$/.test(c.id) &&
    !['__proto__', 'prototype', 'constructor'].includes(c.id) &&
    typeof c.name === 'string' &&
    !!c.name.trim() &&
    c.name.length <= 200 &&
    [c.edition, c.version].every(
      (value) => value === undefined || (typeof value === 'string' && value.length <= 100),
    )
  );
}
/** Known starter IDs retain their collection when opening pre-collection browser libraries. */
export const collectionFor = (beast: BeastTemplate): BestiaryCollection | undefined =>
  beast.collection || (starterById.has(beast.id) ? starterCollection : undefined);
export interface BeastTemplate {
  id: string;
  name: string;
  englishName: string;
  category: string;
  cr: string;
  ac: number | null;
  hp: number | null;
  description: string;
  descriptionIt?: string;
  notes: string;
  source: string;
  sourceUrl?: string;
  incomplete: boolean;
  collection?: BestiaryCollection;
  originCollection?: BestiaryCollection;
  /** Portable bitmap only. Never fetch an imported external URL. */
  portrait?: string;
  /** Explicitly removed default art must not reappear when reopening the library. */
  portraitHidden?: boolean;
}
export interface BestiaryPack {
  format: 'gitrealms-bestiary';
  version: 1;
  name: string;
  attribution: string;
  entries: BeastTemplate[];
  collection?: BestiaryCollection;
}
export const maxBestiaryBytes = 64 * 1024 * 1024;
export const srdAttribution = starter.attribution;
export const starterBestiary = (): BestiaryPack =>
  parseBestiary({ ...starter, collection: starterCollection });
export function validPortrait(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 2000000 &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}
export const validBeast = (v: unknown): v is BeastTemplate => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const b = v as BeastTemplate;
  return (
    ['id', 'name', 'englishName', 'category', 'cr', 'description', 'notes', 'source'].every(
      (k) =>
        typeof (v as Record<string, unknown>)[k] === 'string' &&
        (v as Record<string, string>)[k].length <= (k === 'notes' ? 80000 : 10000),
    ) &&
    b.id.length > 0 &&
    b.id.length < 500 &&
    b.name.trim().length > 0 &&
    !['__proto__', 'prototype', 'constructor'].includes(b.id) &&
    (b.sourceUrl === undefined ||
      (typeof b.sourceUrl === 'string' &&
        b.sourceUrl.length <= 2048 &&
        URL.canParse(b.sourceUrl) &&
        new URL(b.sourceUrl).protocol === 'https:')) &&
    typeof b.incomplete === 'boolean' &&
    (b.descriptionIt === undefined ||
      (typeof b.descriptionIt === 'string' && b.descriptionIt.length <= 10000)) &&
    (b.collection === undefined || validCollection(b.collection)) &&
    (b.ac === null ? b.incomplete : Number.isInteger(b.ac) && b.ac >= 0 && b.ac <= 100) &&
    (b.hp === null ? b.incomplete : Number.isInteger(b.hp) && b.hp > 0 && b.hp <= 99999) &&
    (b.incomplete || !!b.cr.trim()) &&
    b.cr.length <= 20 &&
    (b.portraitHidden === undefined || typeof b.portraitHidden === 'boolean') &&
    (b.originCollection === undefined || validCollection(b.originCollection)) &&
    (b.portrait === undefined || validPortrait(b.portrait))
  );
};
export function parseBestiary(value: unknown): BestiaryPack {
  const p = value as BestiaryPack;
  if (
    !p ||
    p.format !== 'gitrealms-bestiary' ||
    p.version !== 1 ||
    typeof p.name !== 'string' ||
    p.name.length > 1000 ||
    typeof p.attribution !== 'string' ||
    p.attribution.length > 100000 ||
    !Array.isArray(p.entries) ||
    p.entries.length > 2000 ||
    !p.entries.every(validBeast) ||
    (p.collection !== undefined && !validCollection(p.collection)) ||
    new Set(p.entries.map((b) => b.id)).size !== p.entries.length
  )
    throw new Error('Archivio creature non valido. Nessun dato importato.');
  const result = structuredClone(p);
  result.entries = result.entries.map((beast) => {
    const original = starterById.get(beast.id);
    if (original && beast.descriptionIt === undefined && beast.description === original.description)
      beast.descriptionIt = original.descriptionIt;
    const collection = beast.collection || result.collection || collectionFor(beast);
    if (!collection) return beast;
    // Only the known catalog metadata is carried into personal libraries.
    return {
      ...beast,
      collection: {
        id: collection.id,
        name: collection.name,
        ...(collection.edition ? { edition: collection.edition } : {}),
        ...(collection.version ? { version: collection.version } : {}),
      },
    };
  });
  return result;
}
export function beastName(template: BeastTemplate, language: Language): string {
  return language === 'en' ? template.englishName || template.name : template.name;
}

export function beastDescription(template: BeastTemplate, language: Language): string {
  return language === 'it'
    ? template.descriptionIt || template.description
    : template.description || template.descriptionIt || '';
}

/** An instance has its own identity, HP and notes; it cannot edit the library template. */
export function beastEntry(
  template: BeastTemplate,
  id: string,
  language: Language = 'it',
): JournalEntry {
  if (!validBeast(template) || template.incomplete)
    throw new Error('Completa prima statistiche e GS nel database.');
  const e = newJournalEntry(id, 'monster');
  e.name = beastName(template, language);
  e.role = template.category;
  e.description = beastDescription(template, language);
  e.personality =
    template.notes +
    (template.collection
      ? `\n\nCollection: ${template.collection.name}${template.collection.version ? ` · v${template.collection.version}` : ''}`
      : '') +
    (template.source ? `\n\n${template.source}` : '') +
    (template.source === 'SRD 5.1 · CC BY 4.0' ? `\n${srdAttribution}` : '');
  e.attitude = 'hostile';
  e.stats = { ac: template.ac!, hp: template.hp!, maxHp: template.hp!, loot: '', cr: template.cr };
  return e;
}

/** Backfill bundled art in older starter imports, preserving personal portraits and removals. */
export async function withStarterPortraits(pack: BestiaryPack): Promise<BestiaryPack> {
  const defaults = new Set(starter.entries.map((beast) => beast.id));
  if (
    !pack.entries.some(
      (beast) => !beast.portrait && !beast.portraitHidden && defaults.has(beast.id),
    )
  )
    return pack;
  // Keep the image pack out of the main software bundle. Vite precaches it for offline use.
  const { default: images } = await import('../../data/bestiary-art.ts');
  const portraits: Record<string, string> = images;
  return {
    ...pack,
    entries: pack.entries.map((beast) => {
      const portrait = portraits[beast.id];
      return !beast.portrait && !beast.portraitHidden && portrait ? { ...beast, portrait } : beast;
    }),
  };
}
