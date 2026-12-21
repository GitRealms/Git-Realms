import { uid, clamp } from '../domain/model.ts';
import type { Campaign, AnyEntity, EntityKind, JournalEntry } from '../domain/types.ts';

export interface EntityCopy {
  source: Campaign;
  kind: EntityKind;
  item: AnyEntity;
  entry?: JournalEntry;
  pastes: number;
}
export function copyEntity(source: Campaign, kind: EntityKind, item: AnyEntity): EntityCopy {
  return {
    source,
    kind,
    item: structuredClone(item),
    entry: item.journalId ? structuredClone(source.journal?.[item.journalId]) : undefined,
    pastes: 0,
  };
}
/** Local clipboard: campaign assets and private data never enter the system clipboard. */
export function pasteEntity(copy: EntityCopy, target: Campaign) {
  if (copy.source !== target) throw new Error('Copia un elemento della campagna aperta.');
  const item = structuredClone(copy.item);
  item.id = uid();
  const offset = 0.025 * ++copy.pastes;
  item.x = clamp(item.x + offset, 0, 1);
  item.y = clamp(item.y + offset, 0, 1);
  let entry: JournalEntry | undefined;
  if (copy.entry?.kind === 'monster') {
    entry = structuredClone(copy.entry);
    entry.id = uid();
    entry.facts = entry.facts.map((f) => ({ ...f, id: uid() }));
    entry.links = entry.links.filter((link) => !!target.journal?.[link.id]);
    item.journalId = entry.id;
  } else if (item.journalId && !target.journal?.[item.journalId]) {
    throw new Error('La scheda originale non esiste più.');
  }
  if (copy.kind === 'pins') {
    Object.assign(item, {
      number: Math.max(0, ...target.maps[target.activeMap].pins.map((p) => p.number)) + 1,
    });
  }
  return { kind: copy.kind, item, entry };
}
