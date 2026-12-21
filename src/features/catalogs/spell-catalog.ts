import type { CatalogCard, CatalogEffect } from './catalog-card.ts';
import { tr } from '../../ui/i18n.ts';

const schools = {
  abjuration: ['Abiurazione', '⬡'],
  conjuration: ['Evocazione', '◈'],
  divination: ['Divinazione', '◉'],
  enchantment: ['Ammaliamento', '♡'],
  evocation: ['Invocazione', '✷'],
  illusion: ['Illusione', '◐'],
  necromancy: ['Necromanzia', '☾'],
  transmutation: ['Trasmutazione', '⇄'],
} as const;

export const classNames: Record<string, string> = {
  bardo: 'Bardo',
  chierico: 'Chierico',
  druido: 'Druido',
  mago: 'Mago',
  paladino: 'Paladino',
  ranger: 'Ranger',
  stregone: 'Stregone',
  warlock: 'Warlock',
  bard: 'Bardo',
  cleric: 'Chierico',
  druid: 'Druido',
  wizard: 'Mago',
  paladin: 'Paladino',
  sorcerer: 'Stregone',
};

export interface Spell {
  name: string;
  level: number;
  school: string;
  classes: string[];
  ritual: boolean;
  casting: string;
  range: string;
  components: string;
  duration: string;
  effect: CatalogEffect;
  page: number;
}

export const spellSchools = Object.keys(schools);
export const spellSource = 'https://www.dndbeyond.com/srd';

export const spellEditions = {
  '5.1': '2014 · SRD 5.1',
  '5.2.1': '2024 · SRD 5.2.1',
};
export type SpellEdition = keyof typeof spellEditions;

export interface CatalogSpell extends Spell {
  id: string;
  edition: SpellEdition;
  language: 'it' | 'en';
}

export interface SpellCatalog {
  format: 'gitrealms-spells';
  version: 1;
  name: string;
  entries: CatalogSpell[];
}

function validEffect(block: unknown): boolean {
  return (
    typeof block === 'string' ||
    (Array.isArray(block) &&
      block.length > 0 &&
      block.every(
        (row) =>
          Array.isArray(row) && row.length > 0 && row.every((cell) => typeof cell === 'string'),
      ))
  );
}

export function parseSpellCatalog(value: unknown): SpellCatalog {
  const pack = value as SpellCatalog;
  if (
    !pack ||
    pack.format !== 'gitrealms-spells' ||
    pack.version !== 1 ||
    typeof pack.name !== 'string' ||
    !Array.isArray(pack.entries) ||
    pack.entries.length > 10000 ||
    !pack.entries.every(
      (spell) =>
        spell &&
        typeof spell.id === 'string' &&
        spell.id.trim() &&
        Object.hasOwn(spellEditions, spell.edition) &&
        ['it', 'en'].includes(spell.language) &&
        Number.isInteger(spell.level) &&
        spell.level >= 0 &&
        spell.level <= 9 &&
        Object.hasOwn(schools, spell.school) &&
        Array.isArray(spell.classes) &&
        spell.classes.every((name) => Object.hasOwn(classNames, name)) &&
        typeof spell.ritual === 'boolean' &&
        Number.isSafeInteger(spell.page) &&
        spell.page > 0 &&
        [spell.name, spell.casting, spell.range, spell.components, spell.duration].every(
          (text) => typeof text === 'string' && text.trim(),
        ) &&
        Array.isArray(spell.effect) &&
        spell.effect.every(validEffect),
    ) ||
    new Set(pack.entries.map(({ id }) => id)).size !== pack.entries.length
  )
    throw new Error(tr('Catalogo incantesimi non valido. Nessun dato importato.'));
  return pack;
}

export function schoolName(school: string) {
  return tr(schools[school as keyof typeof schools]?.[0] ?? '');
}

export function schoolArt(school: string) {
  const key = Object.hasOwn(schools, school) ? (school as keyof typeof schools) : 'abjuration';
  return `<span aria-hidden="true" class="spell-school-art school-${key}">${schools[key][1]}</span>`;
}

export const levelName = (level: number) =>
  level ? `${tr('Livello')} ${level}` : tr('Trucchetti');

export function spellCard(
  spell: Spell,
  edition: SpellEdition,
  showDetails: boolean,
  showEffect: boolean,
): CatalogCard {
  return {
    title: spell.name,
    school: spell.school,
    subtitle: [levelName(spell.level), schoolName(spell.school), spell.ritual ? tr('Rituale') : '']
      .filter(Boolean)
      .join(' · '),
    fields: showDetails
      ? [
          [tr('Classi'), spell.classes.map((name) => tr(classNames[name])).join(', ')],
          [tr('Tempo di lancio'), spell.casting],
          [tr('Gittata'), spell.range],
          [tr('Componenti'), spell.components, 'full'],
          [tr('Durata'), spell.duration, 'full'],
        ]
      : [],
    effect: showEffect ? spell.effect : [],
    sourceUrl: spellSource,
    source: `SRD ${edition} · ${tr('Pagina')} ${spell.page} · CC BY 4.0`,
  };
}
