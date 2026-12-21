import { validPortrait } from './bestiary.ts';

const itemCategories = ['equipment', 'magic', 'potion', 'scroll'] as const;

export const itemGroups = {
  Equipaggiamento: {
    'equipment:weapon': 'Armi',
    'equipment:armor': 'Armature e scudi',
    'equipment:tool': 'Strumenti',
    'equipment:gear': 'Equipaggiamento da avventura',
    'equipment:ammunition': 'Munizioni',
    'equipment:focus': 'Focus da incantatore',
    'equipment:mount': 'Cavalcature',
    'equipment:transport': 'Veicoli e finimenti',
    'equipment:other': 'Altro equipaggiamento',
  },
  'Oggetti magici': {
    'magic:armor': 'Armature magiche',
    'magic:potion': 'Pozioni',
    'magic:ring': 'Anelli',
    'magic:rod': 'Verghe',
    'magic:scroll': 'Pergamene',
    'magic:staff': 'Bastoni',
    'magic:wand': 'Bacchette',
    'magic:weapon': 'Armi magiche',
    'magic:wondrous item': 'Oggetti meravigliosi',
    'magic:other': 'Altri oggetti magici',
  },
} as const;

export function itemType(item: CatalogItem): string {
  const mundane = item.category === 'equipment';
  const types = itemGroups[mundane ? 'Equipaggiamento' : 'Oggetti magici'];
  const prefix = mundane ? 'equipment' : 'magic';
  const subtype =
    item.category === 'potion' || item.category === 'scroll'
      ? item.category
      : item.subcategory?.trim().toLowerCase();
  const key = `${prefix}:${subtype ?? 'other'}`;
  return Object.hasOwn(types, key) ? key : `${prefix}:other`;
}

export interface CatalogItem {
  id: string;
  name: string;
  /** Italian display name; English name remains the canonical fallback. */
  nameIt?: string;
  category: (typeof itemCategories)[number];
  subcategory?: string;
  rarity?: string;
  description?: string;
  properties?: string;
  attunement?: boolean;
  page?: number;
  quantity?: number;
  price: { amount: number; currency: 'GP' | 'SP' | 'CP' } | null;
  pricing: string;
  portrait?: string;
}

export interface ItemCatalog {
  format: 'gitrealms-items';
  version: 1;
  name: string;
  attribution: string;
  entries: CatalogItem[];
}

export function parseItemCatalog(value: unknown): ItemCatalog {
  const catalog = value as ItemCatalog;
  const text = (field: unknown, limit = 1000): field is string =>
    typeof field === 'string' && field.trim().length > 0 && field.length <= limit;
  if (
    !catalog ||
    catalog.format !== 'gitrealms-items' ||
    catalog.version !== 1 ||
    !text(catalog.name) ||
    !text(catalog.attribution, 100000) ||
    !Array.isArray(catalog.entries) ||
    catalog.entries.length > 10000 ||
    !catalog.entries.every(
      (item) =>
        item &&
        text(item.id, 200) &&
        text(item.name) &&
        (item.nameIt === undefined || text(item.nameIt)) &&
        text(item.pricing, 100) &&
        itemCategories.includes(item.category) &&
        (item.portrait === undefined || validPortrait(item.portrait)) &&
        (item.description === undefined || text(item.description, 20000)) &&
        (item.properties === undefined || text(item.properties, 4000)) &&
        (item.attunement === undefined || typeof item.attunement === 'boolean') &&
        (item.page === undefined || (Number.isSafeInteger(item.page) && item.page > 0)) &&
        (item.rarity === undefined || text(item.rarity)) &&
        (item.subcategory === undefined || text(item.subcategory)) &&
        (item.quantity === undefined ||
          (Number.isSafeInteger(item.quantity) && item.quantity > 0)) &&
        (item.price === null ||
          (item.price &&
            Number.isSafeInteger(item.price.amount) &&
            item.price.amount >= 0 &&
            ['GP', 'SP', 'CP'].includes(item.price.currency))),
    ) ||
    new Set(catalog.entries.map((item) => item.id)).size !== catalog.entries.length
  )
    throw new Error('Catalogo oggetti non valido. Nessun dato importato.');
  return catalog;
}
