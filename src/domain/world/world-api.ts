import { newJournalEntry, validJournalEntry } from '../../features/journal/journal.ts';
import { clone, parseCampaign, uid } from '../model.ts';
import type { Campaign, JournalEntry, JournalKind, Pin, WorldStatus, Attitude } from '../types.ts';

/** Operations exposed to an AI client. They are deliberately narrower than the internal model. */
export type WorldOperation =
  | { type: 'create-entry'; entry: WorldEntryInput }
  | { type: 'update-entry'; id: string; patch: WorldEntryPatch }
  | { type: 'link-entries'; fromId: string; toId: string; reason: string }
  | { type: 'add-pin'; mapId: string; pin: WorldPinInput };

export interface WorldEntryInput {
  id?: string;
  kind: JournalKind;
  name: string;
  description?: string;
  role?: string;
  alignment?: string;
  personality?: string;
  location?: string;
  status?: WorldStatus;
  attitude?: Attitude;
  facts?: JournalEntry['facts'];
  materials?: string[];
  showOnMap?: boolean;
  portrait?: string;
  stats?: JournalEntry['stats'];
}

export type WorldEntryPatch = Partial<Omit<WorldEntryInput, 'id' | 'kind'>>;

export interface WorldPinInput {
  id?: string;
  x: number;
  y: number;
  title: string;
  notes?: string;
  number?: number;
  journalId?: string;
}

export interface WorldDraft {
  operations: WorldOperation[];
}

export interface WorldChange {
  operation: WorldOperation['type'];
  summary: string;
}

export interface WorldPreview {
  campaign: Campaign;
  changes: WorldChange[];
}

const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,498}$/;
const assertId = (id: string, label: string) => {
  if (!idPattern.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id))
    throw new Error(`${label} non valido.`);
};

const text = (value: string | undefined) => value ?? '';

function entryFromInput(input: WorldEntryInput): JournalEntry {
  if (!input || !input.kind || !input.name?.trim())
    throw new Error('Un nuovo elemento deve avere tipo e nome.');
  const entry = newJournalEntry(input.id || uid(), input.kind);
  assertId(entry.id, 'Identificatore');
  Object.assign(entry, {
    name: input.name.trim(),
    description: text(input.description),
    role: text(input.role),
    alignment: text(input.alignment),
    personality: text(input.personality),
    location: text(input.location),
    status: input.status ?? 'active',
    attitude: input.attitude ?? 'neutral',
    facts: input.facts ?? [],
    materials: input.materials ?? [],
    ...(input.showOnMap === undefined ? {} : { showOnMap: input.showOnMap }),
    ...(input.portrait === undefined ? {} : { portrait: input.portrait }),
    ...(input.stats === undefined ? {} : { stats: input.stats }),
  });
  if (!validJournalEntry(entry)) throw new Error('Scheda non valida.');
  return entry;
}

function requireEntry(campaign: Campaign, id: string): JournalEntry {
  assertId(id, 'Identificatore scheda');
  const entry = campaign.journal?.[id];
  if (!entry) throw new Error(`Scheda non trovata: ${id}.`);
  return entry;
}

function addLink(entry: JournalEntry, id: string, reason: string) {
  if (entry.id === id) throw new Error('Una scheda non può collegarsi a se stessa.');
  const existing = entry.links.find((link) => link.id === id);
  if (existing) existing.reason = reason;
  else entry.links.push({ id, reason });
}

/** Applies a draft to a clone and validates the complete resulting campaign. Never mutates input. */
export function previewWorldDraft(campaign: Campaign, draft: WorldDraft): WorldPreview {
  if (!draft || !Array.isArray(draft.operations) || draft.operations.length > 500)
    throw new Error('Bozza del mondo non valida.');
  const next = clone(campaign);
  next.journal ||= {};
  const changes: WorldChange[] = [];

  for (const operation of draft.operations) {
    switch (operation.type) {
      case 'create-entry': {
        const entry = entryFromInput(operation.entry);
        if (next.journal[entry.id]) throw new Error(`Identificatore già esistente: ${entry.id}.`);
        next.journal[entry.id] = entry;
        changes.push({ operation: operation.type, summary: `Crea ${entry.kind}: ${entry.name}` });
        break;
      }
      case 'update-entry': {
        const entry = requireEntry(next, operation.id);
        const patch = operation.patch;
        if (!patch || typeof patch !== 'object' || Array.isArray(patch))
          throw new Error('Modifica scheda non valida.');
        const before = clone(entry);
        Object.assign(entry, patch);
        if (entry.name !== before.name && !entry.name?.trim())
          throw new Error('Il nome della scheda non può essere vuoto.');
        if (!validJournalEntry(entry)) throw new Error('Scheda non valida.');
        changes.push({ operation: operation.type, summary: `Aggiorna: ${entry.name}` });
        break;
      }
      case 'link-entries': {
        const from = requireEntry(next, operation.fromId);
        const to = requireEntry(next, operation.toId);
        if (!operation.reason?.trim())
          throw new Error('Un collegamento deve avere una motivazione.');
        addLink(from, to.id, operation.reason.trim());
        addLink(to, from.id, operation.reason.trim());
        changes.push({ operation: operation.type, summary: `Collega ${from.name} e ${to.name}` });
        break;
      }
      case 'add-pin': {
        const map = next.maps[operation.mapId];
        if (!map) throw new Error(`Mappa non trovata: ${operation.mapId}.`);
        const pin = operation.pin;
        const id = pin.id || uid();
        assertId(id, 'Identificatore pin');
        if (
          !pin ||
          !Number.isFinite(pin.x) ||
          !Number.isFinite(pin.y) ||
          pin.x < 0 ||
          pin.x > 1 ||
          pin.y < 0 ||
          pin.y > 1 ||
          !pin.title?.trim()
        )
          throw new Error('Pin non valido: servono titolo e coordinate normalizzate.');
        if (pin.journalId) requireEntry(next, pin.journalId);
        const number = pin.number ?? Math.max(0, ...map.pins.map((item) => item.number)) + 1;
        if (!Number.isInteger(number) || number < 1) throw new Error('Numero pin non valido.');
        const created: Pin = {
          id,
          x: pin.x,
          y: pin.y,
          number,
          title: pin.title.trim(),
          notes: pin.notes ?? '',
          ...(pin.journalId ? { journalId: pin.journalId } : {}),
        };
        map.pins.push(created);
        changes.push({
          operation: operation.type,
          summary: `Aggiungi pin “${created.title}” a ${map.title}`,
        });
        break;
      }
      default:
        throw new Error('Operazione del mondo non supportata.');
    }
  }

  // parseCampaign runs the same schema and journal checks used by imports and disk loading.
  const validated = parseCampaign(JSON.stringify(next));
  return { campaign: validated, changes };
}

export function applyWorldDraft(campaign: Campaign, draft: WorldDraft): Campaign {
  return previewWorldDraft(campaign, draft).campaign;
}

export interface WorldSearchResult {
  id: string;
  kind: JournalKind;
  name: string;
  status: WorldStatus | undefined;
  location: string;
  description: string;
}

export function searchWorld(campaign: Campaign, query: string): WorldSearchResult[] {
  const needle = query.trim().toLocaleLowerCase('it');
  if (!needle) return [];
  return Object.values(campaign.journal || {})
    .filter((entry) =>
      [
        entry.name,
        entry.description,
        entry.role,
        entry.location,
        ...entry.facts.map((fact) => fact.text),
      ]
        .join('\n')
        .toLocaleLowerCase('it')
        .includes(needle),
    )
    .map(({ id, kind, name, status, location, description }) => ({
      id,
      kind,
      name,
      status,
      location,
      description,
    }));
}

export function worldContext(campaign: Campaign) {
  return {
    campaign: campaign.name,
    maps: Object.entries(campaign.maps).map(([id, map]) => ({ id, title: map.title })),
    entries: Object.values(campaign.journal || {}).map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      name: entry.name,
      status: entry.status,
      location: entry.location,
      attitude: entry.attitude,
    })),
  };
}
