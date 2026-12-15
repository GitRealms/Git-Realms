import starter from './data/bestiary-srd51.json' with { type: 'json' };
import { newJournalEntry } from './journal.ts';
import type { JournalEntry } from './types.ts';

export interface BeastTemplate {
  id: string;
  name: string;
  englishName: string;
  category: string;
  cr: string;
  ac: number | null;
  hp: number | null;
  description: string;
  notes: string;
  source: string;
  incomplete: boolean;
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
}
export const maxBestiaryBytes = 64 * 1024 * 1024;
export const srdAttribution = starter.attribution;
export const starterBestiary = (): BestiaryPack => structuredClone(starter) as BestiaryPack;
export const validBeast = (v: unknown): v is BeastTemplate => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const b = v as BeastTemplate;
  return (
    ['id', 'name', 'englishName', 'category', 'cr', 'description', 'notes', 'source'].every(
      (k) =>
        typeof (v as Record<string, unknown>)[k] === 'string' &&
        (v as Record<string, string>)[k].length <= (k === 'notes' ? 100000 : 10000),
    ) &&
    b.id.length > 0 &&
    b.id.length < 500 &&
    b.name.trim().length > 0 &&
    !['__proto__', 'prototype', 'constructor'].includes(b.id) &&
    typeof b.incomplete === 'boolean' &&
    (b.ac === null ? b.incomplete : Number.isInteger(b.ac) && b.ac >= 0 && b.ac <= 100) &&
    (b.hp === null ? b.incomplete : Number.isInteger(b.hp) && b.hp > 0 && b.hp <= 99999) &&
    (b.incomplete || !!b.cr.trim()) &&
    b.cr.length <= 20 &&
    (b.portraitHidden === undefined || typeof b.portraitHidden === 'boolean') &&
    (b.portrait === undefined ||
      (typeof b.portrait === 'string' &&
        b.portrait.length <= 2000000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(b.portrait)))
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
    new Set(p.entries.map((b) => b.id)).size !== p.entries.length
  )
    throw new Error('Bestiario non valido. Nessun dato importato.');
  return structuredClone(p);
}
/** An instance has its own identity, HP and notes; it cannot edit the library template. */
export function beastEntry(template: BeastTemplate, id: string): JournalEntry {
  if (!validBeast(template) || template.incomplete)
    throw new Error('Completa prima statistiche e GS nel bestiario.');
  const e = newJournalEntry(id, 'monster');
  e.name = template.name;
  e.role = template.category;
  e.description = template.description;
  e.personality =
    template.notes +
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
  const { default: images } = await import('./data/bestiary-portraits.json', {
    with: { type: 'json' },
  });
  const portraits: Record<string, string> = images;
  return {
    ...pack,
    entries: pack.entries.map((beast) => {
      const portrait = portraits[beast.id];
      return !beast.portrait && !beast.portraitHidden && portrait ? { ...beast, portrait } : beast;
    }),
  };
}
