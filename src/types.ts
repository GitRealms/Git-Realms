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
export interface Room extends Entity {
  name: string;
  points: Point[];
  revealed: boolean;
}
export interface Entity extends Point {
  id: string;
}
export interface Door extends Entity {
  name: string;
  type: 'normal' | 'locked' | 'secret';
  requirement: string;
  open: boolean;
}
export interface Creature extends Entity {
  name: string;
  ac: number;
  hp: number;
  maxHp: number;
  loot: string;
  notes: string;
  visible: boolean;
  defeated: boolean;
}
export interface Marker extends Entity {
  name: string;
  kind: 'trap' | 'danger' | 'treasure' | 'npc';
  notes: string;
  visible: boolean;
}
export interface Pin extends Entity {
  number: number;
  title: string;
  notes: string;
}
export interface Spell extends Entity {
  radius: number;
  shape: 'circle' | 'cone';
  angle: number;
}
export interface AnimatedEffect extends Entity {
  name: string;
  file: string;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
}
export interface MapInfo {
  id: string;
  title: string;
  sources: Partial<Record<'day' | 'night', string>>;
}
export interface MapState {
  title: string;
  sources: MapInfo['sources'];
  phase: 'day' | 'night';
  viewport: Viewport;
  playerView: PlayerView;
  rotation: number;
  grid: Grid;
  fogFile: string;
  fogInitialized: boolean;
  doors: Door[];
  creatures: Creature[];
  markers: Marker[];
  pins: Pin[];
  spells: Spell[];
  rooms: Room[];
  effects: AnimatedEffect[];
  notes: string;
  atmosphere: boolean;
}
export interface Campaign {
  version: number;
  name: string;
  activeMap: string;
  curtain: boolean;
  maps: Record<string, MapState>;
}
export interface DirectoryHandle {
  name: string;
  kind: 'directory';
  entries(): AsyncIterableIterator<[string, DirectoryHandle | LocalFileHandle]>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<LocalFileHandle>;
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
}
export type SaveStatus = 'dirty' | 'saving' | 'disk' | 'local' | 'error';
export type Tool =
  | 'select'
  | 'reveal'
  | 'cover'
  | 'door'
  | 'creature'
  | 'marker'
  | 'pin'
  | 'ruler'
  | 'calibrate'
  | 'spell'
  | 'room-rect'
  | 'room-poly';
export type EntityKind = 'doors' | 'creatures' | 'markers' | 'pins' | 'spells' | 'effects';
export type AnyEntity = Door | Creature | Marker | Pin | Spell | AnimatedEffect;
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
  doors: Pick<Door, 'id' | 'x' | 'y' | 'open' | 'type'>[];
  creatures: [];
  markers: [];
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
