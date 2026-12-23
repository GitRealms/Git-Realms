import type { BeastTemplate, BestiaryCollection } from '../features/catalogs/bestiary.ts';
import type { CampaignWorldReference } from './campaign/types.ts';
import type { SessionContext } from './session/types.ts';
import type { WorldContext } from './world/types.ts';

export interface Point {
  x: number;
  y: number;
}
export interface Viewport extends Point {
  zoom: number;
}
export interface Grid {
  pixels: number;
  meters: number;
  visible: boolean;
  offsetX: number;
  offsetY: number;
  color: string;
  opacity: number;
}
export interface PlayerView {
  locked: boolean;
  viewport: Viewport;
  table: { enabled: boolean; pixelsPerMm: number; squareMm: number };
}
/** Shared identity and normalized map position for every map element. */
export interface Entity extends Point {
  id: string;
  journalId?: string;
  components?: EntityComponents;
}
/** Independent capabilities share their owning element's identity and position. */
export interface EntityComponents {
  trap?: TrapDetails;
}
export interface DoorGeometry {
  width: number;
  angle: number;
}
export type AreaGeometry =
  | { shape: 'rectangle'; width: number; height: number }
  | { shape: 'circle'; radius: number }
  | { shape: 'polygon'; points: Point[] };
export interface TrapDetails {
  status: 'armed' | 'discovered' | 'disarmed' | 'triggered';
  trigger: string;
  detection: string;
  disarm: string;
  effect: string;
  showPlayers: boolean;
  area: AreaGeometry | null;
}
/** Add a marker variant here and its runtime definition in entities.ts. */
export interface MarkerExtensions {
  trap: TrapDetails;
  danger: Record<string, never>;
  treasure: Record<string, never>;
  npc: Record<string, never>;
}
export type MarkerKind = keyof MarkerExtensions;
type MarkerVariant = { [K in MarkerKind]: { kind: K; details?: MarkerExtensions[K] } }[MarkerKind];
/** Specialized properties only: identity/position are provided by MapEntity<K>. */
export interface EntityExtensions {
  doors: {
    name: string;
    type: 'normal' | 'locked' | 'secret';
    requirement: string;
    open: boolean;
    geometry?: DoorGeometry;
    leaves?: 1 | 2;
    swing?: 1 | -1;
    hinge?: 'start' | 'end';
    discovered?: boolean;
    locked?: boolean;
    notes?: string;
    enabled?: boolean;
    style?: { fill: string; border: string };
  };
  creatures: {
    name: string;
    ac: number;
    hp: number;
    maxHp: number;
    loot: string;
    notes: string;
    visible: boolean;
    defeated: boolean;
  };
  markers: { name: string; notes: string; visible: boolean } & MarkerVariant;
  pins: { number: number; title: string; notes: string };
  spells: { radius: number; shape: 'circle' | 'cone'; angle: number };
  effects: {
    name: string;
    file: string;
    width: number;
    height: number;
    rotation: number;
    opacity: number;
    visible: boolean;
  };
  // Legacy campaign data, retained for round trips; fog polygons create no entities.
  rooms: { name: string; points: Point[]; revealed: boolean };
}
export type MapEntity<K extends keyof EntityExtensions> = Entity & EntityExtensions[K];
// Readable aliases share one model; they do not introduce independent hierarchies.
export type Door = MapEntity<'doors'>;
export type Creature = MapEntity<'creatures'>;
export type Marker = MapEntity<'markers'>;
export type Pin = MapEntity<'pins'>;
export type Spell = MapEntity<'spells'>;
export type AnimatedEffect = MapEntity<'effects'>;
export type Room = MapEntity<'rooms'>;
export type EntityCollections = { [K in keyof EntityExtensions]: MapEntity<K>[] };
export interface PublicMarker extends Entity {
  kind: 'trap';
  status: TrapDetails['status'];
  area: AreaGeometry | null;
}
export interface MapInfo {
  id: string;
  title: string;
  sources: Partial<Record<'day' | 'night', string>>;
}
export interface MapState extends EntityCollections {
  title: string;
  sources: MapInfo['sources'];
  phase: 'day' | 'night';
  viewport: Viewport;
  playerView: PlayerView;
  rotation: number;
  grid: Grid;
  fogFile: string;
  fogInitialized: boolean;
  notes: string;
  /** Legacy campaign field; retained for compatibility, no longer rendered. */
  atmosphere: boolean;
}
export interface Campaign {
  version: number;
  name: string;
  activeMap: string;
  curtain: boolean;
  maps: Record<string, MapState>;
  journal?: Record<string, JournalEntry>;
  /** Optional portable snapshot of catalog entries used by this campaign. */
  database?: CampaignDatabase;
  /** Private free-form notes for the Master, independent from map notes. */
  dmJournal?: string;
  /** World location selected by the Master; legacy campaigns may omit it. */
  world?: WorldContext;
  /** Campaign-to-world relationship; maps remain backward compatible for now. */
  campaignWorld?: CampaignWorldReference;
  /** Optional operational session currently being prepared. */
  /** @deprecated Use sessions + activeSessionId. Kept for older campaign files. */
  session?: SessionContext;
  /** Session history for the campaign. */
  sessions?: SessionContext[];
  /** Identity of the session currently active at the table. */
  activeSessionId?: string;
}
export interface CampaignDatabase {
  version: 1;
  collections: BestiaryCollection[];
  creatures: Record<string, BeastTemplate>;
}
export type JournalKind = 'npc' | 'monster' | 'place' | 'item' | 'event';
export type Attitude = 'friendly' | 'neutral' | 'hostile';
export type WorldStatus = 'active' | 'absent' | 'dead' | 'destroyed' | 'replaced' | 'unknown';
/** Private campaign information, independent of map positions and plot automation. */
export interface JournalEntry {
  id: string;
  kind: JournalKind;
  name: string;
  description: string;
  role: string;
  alignment: string;
  personality: string;
  location: string;
  /** Current world state, manually controlled by the Master. */
  status?: WorldStatus;
  attitude: Attitude;
  facts: { id: string; text: string }[];
  materials: string[];
  portrait?: string;
  showOnMap?: boolean;
  links: { id: string; reason: string }[];
  treasureItems?: { itemId: string; name: string; quantity: number }[];
  stats?: { ac: number; hp: number; maxHp: number; loot: string; defeated?: boolean; cr?: string };
}
export interface JournalOwner {
  mapId: string;
  kind: EntityKind;
  id: string;
}
export interface JournalPatch {
  entries: { id: string; before?: JournalEntry; after?: JournalEntry }[];
  bindings: (JournalOwner & { before?: string; after?: string })[];
}
export interface DirectoryHandle {
  name: string;
  kind: 'directory';
  entries(): AsyncIterableIterator<[string, DirectoryHandle | LocalFileHandle]>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<LocalFileHandle>;
  removeEntry(name: string): Promise<void>;
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
}
export interface LocalFileHandle {
  kind: 'file';
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStream>;
}
export interface Session {
  localId?: string;
  campaign: Campaign;
  files: Map<string, Blob>;
  fogs: Map<string, Blob>;
  handle: DirectoryHandle | null;
  reconnectHandle?: DirectoryHandle | null;
  infos: MapInfo[];
  demo: boolean;
  pendingAssets?: Map<string, Blob>;
  /** Files changed since the last successful disk commit, used by recovery only. */
  pendingFogs?: Map<string, Blob>;
  recoveredFromBackup?: boolean;
}
/** Small browser recovery record; it never duplicates the campaign's map assets. */
export interface RecoverySnapshot {
  kind: 'recovery';
  localId?: string;
  campaign: Campaign;
  sourceName: string;
  pendingAssets: Map<string, Blob>;
  pendingFogs: Map<string, Blob>;
  reconnectHandle?: DirectoryHandle | null;
}
export type SaveStatus = 'dirty' | 'saving' | 'disk' | 'local' | 'error';
export type Tool =
  | 'select'
  | 'reveal'
  | 'cover'
  | 'door'
  | 'creature'
  | 'monster'
  | 'marker'
  | 'treasure'
  | 'trap'
  | 'pin'
  | 'ruler'
  | 'calibrate'
  | 'spell'
  | 'area-poly';
export type EntityKind = Exclude<keyof EntityExtensions, 'rooms'>;
export type AnyEntity = MapEntity<EntityKind>;
export interface BrushStroke {
  from: Point;
  to: Point;
  size: number;
  shape: 'circle' | 'square';
  mode: 'reveal' | 'cover';
}
export interface Measure {
  from: Point;
  to: Point;
  calibrate?: boolean;
}
export interface PlayerState {
  mapId: string;
  phase: 'day' | 'night';
  curtain: boolean;
  viewport: Viewport;
  rotation: number;
  grid: Grid;
  table: PlayerView['table'];
  atmosphere: boolean;
  doors: (Pick<
    Door,
    'id' | 'x' | 'y' | 'open' | 'type' | 'geometry' | 'leaves' | 'swing' | 'hinge' | 'style'
  > & {
    trap?: { status: TrapDetails['status']; area: AreaGeometry | null };
  })[];
  creatures: { id: string; x: number; y: number }[];
  markers: PublicMarker[];
  spells: Spell[];
  effects: Omit<AnimatedEffect, 'name' | 'file'>[];
}
declare global {
  interface Window {
    showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<DirectoryHandle>;
    getScreenDetails?: () => Promise<{
      screens: Array<{
        isPrimary: boolean;
        availLeft: number;
        availTop: number;
        availWidth: number;
        availHeight: number;
      }>;
      currentScreen: unknown;
    }>;
  }
}
