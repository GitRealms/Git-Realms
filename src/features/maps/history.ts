import { entityCollections } from './entities.ts';
import { clone } from '../../domain/model.ts';
import type { MapState, JournalPatch } from '../../domain/types.ts';

const keys = ['title', 'phase', 'grid', ...entityCollections, 'notes', 'atmosphere'] as const;
export type EditState = Pick<MapState, (typeof keys)[number]>;
export const editState = (map: MapState): EditState =>
  clone(Object.fromEntries(keys.map((key) => [key, map[key]])) as EditState);
interface Entry {
  before: EditState;
  after: EditState;
  label: string;
  merge?: string;
  time: number;
  beforeFog?: Promise<Blob>;
  afterFog?: Promise<Blob>;
  bytes: number;
  journal?: JournalPatch;
}
export class History {
  past: Entry[] = [];
  future: Entry[] = [];
  baseline: EditState;
  busy = false;
  constructor(map: MapState) {
    this.baseline = editState(map);
  }
  record(
    map: MapState,
    {
      label = 'Modifica mappa',
      merge,
      beforeFog,
      afterFog,
      journal,
    }: {
      label?: string;
      merge?: string;
      beforeFog?: Promise<Blob>;
      afterFog?: Promise<Blob>;
      journal?: JournalPatch;
    } = {},
  ) {
    const after = editState(map);
    if (!beforeFog && !journal && JSON.stringify(after) === JSON.stringify(this.baseline)) return;
    const last = this.past.at(-1),
      now = Date.now();
    if (
      merge &&
      last?.merge === merge &&
      now - last.time < 1000 &&
      !this.future.length &&
      !beforeFog &&
      !journal
    ) {
      last.after = after;
      last.time = now;
    } else {
      const entry: Entry = {
        before: this.baseline,
        after,
        label,
        merge,
        time: now,
        beforeFog,
        afterFog,
        bytes: 0,
        journal: journal ? clone(journal) : undefined,
      };
      this.past.push(entry);
      if (beforeFog && afterFog) {
        // Observe encoding failures immediately; undo will surface them to the caller.
        void Promise.all([beforeFog, afterFog])
          .then((blobs) => {
            entry.bytes = blobs.reduce((sum, blob) => sum + blob.size, 0);
            this.trim();
          })
          .catch(() => {});
      }
    }
    this.baseline = after;
    this.future = [];
    this.trim();
  }
  trim() {
    const entries = () => [...this.past, ...this.future];
    while (
      entries().length > 40 ||
      (entries().length > 1 &&
        entries().reduce((n, entry) => n + entry.bytes, 0) > 64 * 1024 * 1024)
    ) {
      if (this.past.length) this.past.shift();
      else this.future.shift();
    }
  }
  usesAsset(path: string) {
    return (
      [
        this.baseline,
        ...[...this.past, ...this.future].flatMap((entry) => [entry.before, entry.after]),
      ].some((state) => state.effects.some((effect) => effect.file === path)) ||
      [...this.past, ...this.future].some((e) =>
        e.journal?.entries.some((c) =>
          [c.before, c.after].some((v) => v && (v.portrait === path || v.materials.includes(path))),
        ),
      )
    );
  }
  async step(
    direction: 'undo' | 'redo',
    apply: (state: EditState, fog?: Blob, journal?: JournalPatch) => Promise<void>,
  ) {
    if (this.busy) return false;
    const source = direction === 'undo' ? this.past : this.future;
    const target = direction === 'undo' ? this.future : this.past;
    const entry = source.at(-1);
    if (!entry) return false;
    this.busy = true;
    try {
      const state = direction === 'undo' ? entry.before : entry.after;
      const fog = await (direction === 'undo' ? entry.beforeFog : entry.afterFog);
      await apply(clone(state), fog, entry.journal ? clone(entry.journal) : undefined);
      source.pop();
      target.push(entry);
      this.baseline = clone(state);
      return true;
    } finally {
      this.busy = false;
    }
  }
}
