import type { Campaign, JournalEntry } from '../types.ts';

export type WorldDiagnosticKind = 'duplicate-name' | 'unplaced' | 'replacement-without-link';
export interface WorldDiagnostic {
  kind: WorldDiagnosticKind;
  severity: 'info' | 'warning';
  entryId: string;
  message: string;
}

/** Lightweight checks for a coherent world; it never mutates the campaign. */
export function diagnoseWorld(campaign: Campaign): WorldDiagnostic[] {
  const entries = Object.values(campaign.journal || {});
  const diagnostics: WorldDiagnostic[] = [];
  const byName = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    const key = entry.name.trim().toLocaleLowerCase('it');
    if (key) byName.set(key, [...(byName.get(key) || []), entry]);
    const bound = Object.values(campaign.maps).some((map) =>
      [...map.creatures, ...map.pins, ...map.markers, ...map.doors].some(
        (item) => item.journalId === entry.id,
      ),
    );
    if (entry.kind === 'place' && !bound)
      diagnostics.push({
        kind: 'unplaced',
        severity: 'info',
        entryId: entry.id,
        message: `${entry.name || 'Luogo senza nome'} non è collegato a un elemento sulla mappa.`,
      });
    if (entry.status === 'replaced' && !entry.links.length)
      diagnostics.push({
        kind: 'replacement-without-link',
        severity: 'warning',
        entryId: entry.id,
        message: `${entry.name || 'Scheda senza nome'} è sostituito ma non ha collegamenti.`,
      });
  }
  for (const group of byName.values())
    if (group.length > 1)
      for (const entry of group)
        diagnostics.push({
          kind: 'duplicate-name',
          severity: 'warning',
          entryId: entry.id,
          message: `Esiste più di una scheda chiamata “${entry.name}”.`,
        });
  return diagnostics;
}
