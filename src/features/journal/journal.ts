import type {
  AnyEntity,
  Attitude,
  Campaign,
  Creature,
  EntityKind,
  JournalEntry,
  JournalKind,
  JournalOwner,
  JournalPatch,
  WorldStatus,
  Marker,
  Pin,
} from '../../domain/types.ts';
import { safeAssetPath, staticImage } from '../media/media-paths.ts';

export const journalKinds: Record<JournalKind, string> = {
  npc: 'NPC',
  monster: 'Mostro',
  place: 'Luogo',
  item: 'Oggetto',
  event: 'Evento',
};
export const newJournalTitles: Record<JournalKind, string> = {
  npc: 'Nuovo NPC',
  monster: 'Nuovo mostro',
  place: 'Nuovo luogo',
  item: 'Nuovo oggetto',
  event: 'Nuovo evento',
};
export const worldStatuses: Record<WorldStatus, string> = {
  active: 'Attivo',
  absent: 'Assente',
  dead: 'Morto',
  destroyed: 'Distrutto',
  replaced: 'Sostituito',
  unknown: 'Sconosciuto',
};
export const isCharacterKind = (kind: JournalKind) => kind === 'npc' || kind === 'monster';
export const attitudes: Record<Attitude, { label: string; glyph: string; color: string }> = {
  friendly: { label: 'Amichevole', glyph: '✦', color: '#75d691' },
  neutral: { label: 'Neutrale', glyph: '●', color: '#76cfff' },
  hostile: { label: 'Ostile', glyph: '◆', color: '#f06565' },
};
const dictionary = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const safeId = (id: unknown): id is string =>
  typeof id === 'string' &&
  id.length > 0 &&
  id.length < 500 &&
  !['__proto__', 'constructor', 'prototype'].includes(id);
export function validJournalEntry(value: unknown): value is JournalEntry {
  if (!dictionary(value)) return false;
  const e = value as unknown as JournalEntry;
  return (
    safeId(e.id) &&
    Object.hasOwn(journalKinds, e.kind) &&
    Object.hasOwn(attitudes, e.attitude) &&
    ['name', 'description', 'role', 'alignment', 'personality', 'location'].every(
      (key) => typeof value[key] === 'string' && (value[key] as string).length <= 100000,
    ) &&
    Array.isArray(e.facts) &&
    e.facts.length <= 5000 &&
    e.facts.every(
      (f) => dictionary(f) && safeId(f.id) && typeof f.text === 'string' && f.text.length <= 100000,
    ) &&
    new Set(e.facts.map((f) => f.id)).size === e.facts.length &&
    Array.isArray(e.materials) &&
    e.materials.length <= 2000 &&
    e.materials.every((p) => safeAssetPath(p, 'handouts')) &&
    new Set(e.materials).size === e.materials.length &&
    (e.showOnMap === undefined || typeof e.showOnMap === 'boolean') &&
    (e.status === undefined || Object.hasOwn(worldStatuses, e.status)) &&
    (e.portrait === undefined ||
      (safeAssetPath(e.portrait, 'handouts') && staticImage(e.portrait))) &&
    Array.isArray(e.links) &&
    e.links.length <= 5000 &&
    e.links.every(
      (l) => dictionary(l) && safeId(l.id) && l.id !== e.id && typeof l.reason === 'string',
    ) &&
    new Set(e.links.map((l) => l.id)).size === e.links.length &&
    (e.treasureItems === undefined ||
      (e.kind === 'item' &&
        Array.isArray(e.treasureItems) &&
        e.treasureItems.length <= 10000 &&
        e.treasureItems.every(
          (item) =>
            dictionary(item) &&
            safeId(item.itemId) &&
            typeof item.name === 'string' &&
            !!item.name.trim() &&
            item.name.length <= 1000 &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity >= 1 &&
            item.quantity <= 99999,
        ) &&
        new Set(e.treasureItems.map((item) => item.itemId)).size === e.treasureItems.length)) &&
    (e.stats === undefined ||
      (dictionary(e.stats) &&
        Number.isFinite(e.stats.ac) &&
        e.stats.ac >= 0 &&
        e.stats.ac <= 100 &&
        Number.isFinite(e.stats.hp) &&
        Number.isFinite(e.stats.maxHp) &&
        e.stats.hp >= 0 &&
        e.stats.maxHp > 0 &&
        e.stats.maxHp <= 99999 &&
        e.stats.hp <= e.stats.maxHp &&
        typeof e.stats.loot === 'string' &&
        (e.stats.cr === undefined || (typeof e.stats.cr === 'string' && e.stats.cr.length <= 20)) &&
        (e.stats.defeated === undefined || typeof e.stats.defeated === 'boolean')))
  );
}
export function validateJournal(campaign: Campaign) {
  if (
    campaign.journal !== undefined &&
    (!dictionary(campaign.journal) || Object.keys(campaign.journal).length > 20000)
  )
    throw new Error('Taccuino non valido.');
  for (const [id, entry] of Object.entries(campaign.journal || {})) {
    if (!safeId(id) || !validJournalEntry(entry) || entry.id !== id)
      throw new Error('Scheda del taccuino non valida.');
    if (entry.links.some((l) => !Object.hasOwn(campaign.journal!, l.id)))
      throw new Error('Collegamento del taccuino non valido.');
  }
  for (const map of Object.values(campaign.maps))
    for (const kind of [
      'creatures',
      'pins',
      'markers',
      'doors',
      'effects',
      'spells',
      'rooms',
    ] as const)
      for (const item of map[kind] || [])
        if (
          item.journalId !== undefined &&
          (!safeId(item.journalId) || !Object.hasOwn(campaign.journal || {}, item.journalId))
        )
          throw new Error('Riferimento alla scheda non valido.');
}
export function journalOwner(campaign: Campaign, owner: JournalOwner): AnyEntity | undefined {
  return campaign.maps[owner.mapId]?.[owner.kind]?.find((e) => e.id === owner.id);
}
export function entryFor(campaign: Campaign, entity: AnyEntity) {
  return entity.journalId ? campaign.journal?.[entity.journalId] : undefined;
}
export function entityTitle(campaign: Campaign, kind: EntityKind, entity: AnyEntity) {
  return (
    entryFor(campaign, entity)?.name ||
    (kind === 'pins' ? (entity as Pin).title : (entity as Creature).name) ||
    ''
  );
}
export function newJournalEntry(
  id: string,
  kind: JournalKind = 'npc',
  owner?: { kind: EntityKind; entity: AnyEntity },
): JournalEntry {
  const entity = owner?.entity;
  const e: JournalEntry = {
    id,
    kind,
    name: '',
    description: '',
    role: '',
    alignment: '',
    personality: '',
    location: '',
    status: 'active',
    attitude: 'neutral',
    facts: [],
    materials: [],
    links: [],
  };
  if (entity && owner) {
    e.name = owner.kind === 'pins' ? (entity as Pin).title : (entity as Creature).name || '';
    e.description = (entity as Creature).notes || '';
    if (owner.kind === 'creatures') {
      const c = entity as Creature;
      e.kind = kind === 'monster' ? 'monster' : 'npc';
      e.stats = { ac: c.ac, hp: c.hp, maxHp: c.maxHp, loot: c.loot, defeated: c.defeated };
    } else if (owner.kind === 'pins') e.kind = 'place';
    else if (owner.kind === 'markers') e.kind = (entity as Marker).kind === 'npc' ? 'npc' : 'item';
  }
  if (isCharacterKind(e.kind)) e.stats ||= { ac: 10, hp: 10, maxHp: 10, loot: '', defeated: false };
  return e;
}
export function journalAssets(entry: JournalEntry) {
  return [...entry.materials, ...(entry.portrait ? [entry.portrait] : [])];
}
export function journalUsesAsset(campaign: Campaign, path: string) {
  return Object.values(campaign.journal || {}).some((e) => journalAssets(e).includes(path));
}
export function applyJournalPatch(
  campaign: Campaign,
  patch: JournalPatch,
  direction: 'undo' | 'redo',
  activeMap: string,
) {
  const from = direction === 'undo' ? 'after' : 'before';
  const to = direction === 'undo' ? 'before' : 'after';
  for (const binding of patch.bindings)
    if (journalOwner(campaign, binding)?.journalId !== binding[from])
      throw new Error(
        'La scheda è stata modificata altrove. Annulla prima la modifica più recente.',
      );
  // An older map history must never overwrite a later edit made elsewhere.
  for (const change of patch.entries)
    if (JSON.stringify(campaign.journal?.[change.id]) !== JSON.stringify(change[from]))
      throw new Error(
        'La scheda è stata modificata altrove. Annulla prima la modifica più recente.',
      );
  for (const change of patch.entries)
    if (!change[to]) {
      for (const [mapId, map] of Object.entries(campaign.maps))
        if (mapId !== activeMap)
          for (const kind of ['creatures', 'pins', 'markers', 'doors'] as const)
            for (const entity of map[kind])
              if (
                entity.journalId === change.id &&
                !patch.bindings.some(
                  (b) =>
                    b.mapId === mapId &&
                    b.kind === kind &&
                    b.id === entity.id &&
                    b[to] !== change.id,
                )
              )
                throw new Error(
                  'La scheda è usata su un’altra mappa. Rimuovi prima quel collegamento.',
                );
      if (
        Object.values(campaign.journal || {}).some(
          (e) =>
            e.id !== change.id &&
            e.links.some((l) => l.id === change.id) &&
            !patch.entries.some((c) => c.id === e.id),
        )
      )
        throw new Error(
          'La scheda è collegata ad altre informazioni. Rimuovi prima quei collegamenti.',
        );
    }
  campaign.journal ||= {};
  for (const change of patch.entries) {
    if (change[to]) campaign.journal[change.id] = structuredClone(change[to]!);
    else delete campaign.journal[change.id];
  }
  for (const change of patch.bindings) {
    const entity = journalOwner(campaign, change);
    if (entity) {
      if (change[to]) entity.journalId = change[to];
      else delete entity.journalId;
    }
  }
}
