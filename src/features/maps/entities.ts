import type {
  AreaGeometry,
  EntityExtensions,
  Marker,
  MarkerExtensions,
  MarkerKind,
  Point,
  TrapDetails,
} from '../../domain/types.ts';

/** Registry shared by validation, defaults, UI and rendering. JSON keeps its existing collections. */
export const entityDefinitions = {
  doors: { label: 'Porte e oggetti', glyph: 'door' },
  creatures: { label: 'Creature', glyph: 'creature' },
  markers: { label: 'Segnalini', glyph: 'marker' },
  pins: { label: 'Pin numerati', glyph: 'pin' },
  spells: { label: 'Aree incantesimo', glyph: 'spell' },
  effects: { label: 'Animazioni', glyph: 'flame' },
  rooms: { label: 'Stanze', glyph: 'grid' },
} satisfies Record<keyof EntityExtensions, { label: string; glyph: string }>;
export const entityCollections = Object.keys(entityDefinitions) as (keyof EntityExtensions)[];

export const trapStatuses = {
  armed: { label: 'Armata', color: '#f06565' },
  discovered: { label: 'Scoperta', color: '#ff8b67' },
  disarmed: { label: 'Disinnescata', color: '#8bbf9d' },
  triggered: { label: 'Scattata', color: '#d9a55f' },
} satisfies Record<TrapDetails['status'], { label: string; color: string }>;
export const defaultTrap = (): TrapDetails => ({
  status: 'armed',
  trigger: '',
  detection: '',
  disarm: '',
  effect: '',
  showPlayers: false,
  area: null,
});

export interface MarkerField<K extends string = string> {
  key: K;
  label: string;
  control: 'memo' | 'select' | 'checkbox';
  options?: [string, string][];
}
interface MarkerDefinition<K extends MarkerKind> {
  label: string;
  glyph: string;
  color: string;
  defaults: () => MarkerExtensions[K];
  validate: (details: unknown) => boolean;
  fields?: MarkerField<Extract<keyof MarkerExtensions[K], string>>[];
}
const emptyDetails = (details: unknown) =>
  !!details &&
  typeof details === 'object' &&
  !Array.isArray(details) &&
  !Object.keys(details).length;
export const markerDefinitions = {
  trap: {
    label: 'Trappola',
    glyph: '✕',
    color: '#f06565',
    defaults: defaultTrap,
    validate: validTrap,
    fields: [
      {
        key: 'status',
        label: 'Stato della trappola',
        control: 'select',
        options: Object.entries(trapStatuses).map(([k, v]) => [k, v.label]),
      },
      { key: 'trigger', label: 'Innesco', control: 'memo' },
      { key: 'detection', label: 'Scoperta / CD', control: 'memo' },
      { key: 'disarm', label: 'Disinnesco / CD', control: 'memo' },
      { key: 'effect', label: 'Effetto / Danni', control: 'memo' },
      { key: 'showPlayers', label: 'Mostra ai giocatori', control: 'checkbox' },
    ],
  },
  danger: {
    label: 'Pericolo',
    glyph: '△',
    color: '#cdbb8b',
    defaults: () => ({}),
    validate: emptyDetails,
  },
  treasure: {
    label: 'Tesoro',
    glyph: '◆',
    color: '#cdbb8b',
    defaults: () => ({}),
    validate: emptyDetails,
  },
  npc: { label: 'PNG', glyph: '●', color: '#cdbb8b', defaults: () => ({}), validate: emptyDetails },
} satisfies { [K in MarkerKind]: MarkerDefinition<K> };

export function trapDetails(marker: Marker): TrapDetails {
  return marker.kind === 'trap' ? { ...defaultTrap(), ...marker.details } : defaultTrap();
}
export function validArea(value: unknown): value is AreaGeometry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const a = value as AreaGeometry;
  const size = (n: number) => Number.isFinite(n) && n > 0 && n <= 2;
  if (a.shape === 'rectangle') return size(a.width) && size(a.height);
  if (a.shape === 'circle') return size(a.radius);
  return (
    a.shape === 'polygon' &&
    Array.isArray(a.points) &&
    a.points.length >= 3 &&
    a.points.length <= 2000 &&
    a.points.every(
      (p) =>
        p &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Math.abs(p.x) <= 1 &&
        Math.abs(p.y) <= 1,
    ) &&
    Math.abs(
      a.points.reduce((sum, p, i) => {
        const next = a.points[(i + 1) % a.points.length];
        return sum + p.x * next.y - next.x * p.y;
      }, 0),
    ) > 1e-10
  );
}
export function validTrap(value: unknown): value is TrapDetails {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const d = value as TrapDetails;
  return (
    Object.hasOwn(trapStatuses, d.status) &&
    ['trigger', 'detection', 'disarm', 'effect'].every(
      (k) => typeof d[k as keyof TrapDetails] === 'string',
    ) &&
    typeof d.showPlayers === 'boolean' &&
    (d.area === null || validArea(d.area))
  );
}

export const componentDefinitions = {
  trap: { defaults: defaultTrap, validate: validTrap },
} satisfies Record<
  keyof import('../../domain/types.ts').EntityComponents,
  { defaults: () => unknown; validate: (value: unknown) => boolean }
>;

/** Polygon vertices are offsets from the shared pin, so the common drag behavior moves the area too. */
export function areaPoints(
  anchor: Point,
  area: AreaGeometry,
  width: number,
  height: number,
): Point[] {
  if (area.shape === 'polygon')
    return area.points.map((p) => ({ x: anchor.x + p.x, y: anchor.y + p.y }));
  if (area.shape === 'rectangle')
    return [
      { x: anchor.x - area.width / 2, y: anchor.y - area.height / 2 },
      { x: anchor.x + area.width / 2, y: anchor.y - area.height / 2 },
      { x: anchor.x + area.width / 2, y: anchor.y + area.height / 2 },
      { x: anchor.x - area.width / 2, y: anchor.y + area.height / 2 },
    ];
  return Array.from({ length: 64 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2;
    return {
      x: anchor.x + Math.cos(a) * area.radius,
      y: anchor.y + (Math.sin(a) * area.radius * width) / height,
    };
  });
}

export function markerFields(kind: MarkerKind): MarkerField[] {
  const definition = markerDefinitions[kind];
  return 'fields' in definition ? definition.fields : [];
}
