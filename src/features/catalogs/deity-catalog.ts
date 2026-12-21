import type { CatalogCard } from './catalog-card.ts';
import { tr } from '../../ui/i18n.ts';
import { validPortrait } from './bestiary.ts';

export interface Deity {
  id: string;
  name: string;
  setting: string;
  pantheon: string;
  alignment: string;
  domains: string[];
  symbol: string;
  image?: string;
  /** Portable default artwork. The filename remains only as a legacy fallback. */
  imageData?: string;
  cult: string;
  source: string;
  edition: string;
}

export interface DeityCatalog {
  format: 'gitrealms-deities';
  version: 1;
  name: string;
  entries: Deity[];
}

export function parseDeityCatalog(value: unknown): DeityCatalog {
  const catalog = value as DeityCatalog;
  if (
    !catalog ||
    catalog.format !== 'gitrealms-deities' ||
    catalog.version !== 1 ||
    typeof catalog.name !== 'string' ||
    !Array.isArray(catalog.entries) ||
    catalog.entries.length > 1000 ||
    !catalog.entries.every(
      (d) =>
        d &&
        typeof d.id === 'string' &&
        typeof d.name === 'string' &&
        typeof d.setting === 'string' &&
        typeof d.pantheon === 'string' &&
        typeof d.alignment === 'string' &&
        Array.isArray(d.domains) &&
        d.domains.every((x) => typeof x === 'string') &&
        typeof d.symbol === 'string' &&
        (d.image === undefined || typeof d.image === 'string') &&
        (d.imageData === undefined || validPortrait(d.imageData)) &&
        typeof d.cult === 'string' &&
        typeof d.source === 'string' &&
        typeof d.edition === 'string',
    )
  )
    throw new Error(tr('Catalogo divinità non valido. Nessun dato importato.'));
  if (new Set(catalog.entries.map((d) => d.id)).size !== catalog.entries.length)
    throw new Error(tr('Catalogo divinità non valido. Nessun dato importato.'));
  return catalog;
}

export function deityCard(deity: Deity): CatalogCard {
  return {
    title: deity.name,
    subtitle: `${deity.pantheon} · ${deity.alignment}`,
    fields: [
      [tr('Ambientazione'), deity.setting],
      [tr('Domini'), deity.domains.join(', ')],
      [tr('Simbolo'), deity.symbol, 'full'],
      [tr('Culto'), deity.cult, 'full'],
    ],
    effect: [],
    source: `${deity.source} · ${deity.edition}`,
  };
}
