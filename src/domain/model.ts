import { validateJournal } from '../features/journal/journal.ts';
import { entityCollections, markerDefinitions, trapDetails } from '../features/maps/entities.ts';
import { safeAssetPath } from '../features/media/media-paths.ts';
import {
  attachedTrap,
  doorDiscovered,
  isDoor,
  validComponents,
  validDoor,
} from '../features/maps/doors.ts';
import { validBeast } from '../features/catalogs/bestiary.ts';
import { currentSession } from './campaign/campaign-context.ts';
import type { CampaignWorldReference } from './campaign/types.ts';
import type { SessionContext } from './session/types.ts';
import type { WorldContext } from './world/types.ts';
// Schema 2 protects journal/PDF data from being rewritten by older readers.
export const VERSION = 2;
export const clone = <T>(value: T): T => structuredClone(value);
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const uid = () => crypto.randomUUID();
export const titleFromId = (id: string) =>
  id
    .replace(/^\d+[_ -]*/, '')
    .replace(/[_-]/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

const validText = (value: unknown, max = 200): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const validWorldContext = (value: unknown): value is WorldContext => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const world = value as WorldContext;
  return (
    validText(world.id) &&
    validText(world.name) &&
    validText(world.areaId) &&
    validText(world.areaName)
  );
};
const validCampaignWorld = (value: unknown): value is CampaignWorldReference => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const reference = value as CampaignWorldReference;
  return (
    validText(reference.campaignId) &&
    validText(reference.worldId) &&
    Array.isArray(reference.areaIds) &&
    reference.areaIds.length <= 100 &&
    reference.areaIds.every((id) => validText(id))
  );
};
const validSessionContext = (value: unknown): value is SessionContext => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const session = value as SessionContext;
  return (
    validText(session.id) &&
    validText(session.title) &&
    (session.number === undefined || (Number.isInteger(session.number) && session.number > 0)) &&
    (session.date === undefined ||
      (typeof session.date === 'string' && session.date.length <= 40)) &&
    (session.placeId === undefined || validText(session.placeId)) &&
    (session.notes === undefined ||
      (typeof session.notes === 'string' && session.notes.length <= 50000))
  );
};
export function activeSession(campaign: Campaign): SessionContext | undefined {
  return currentSession(campaign);
}
export const escapeHTML = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function groupMapFiles(files: Map<string, Blob>): MapInfo[] {
  const grouped = new Map<string, MapInfo>();
  for (const [path] of files) {
    if (!/^(?:maps\/)?[^/]+\.(?:png|jpe?g|webp|avif|svg)$/i.test(path)) continue;
    const stem = path
      .split('/')
      .pop()!
      .replace(/\.[^.]+$/, '');
    const match = stem.match(/^(.*?)[_ -](giorno|notte|day|night)$/i);
    const id = match ? match[1] : stem;
    if (['__proto__', 'constructor', 'prototype'].includes(id)) continue;
    const phase = /^(night|notte)$/i.test(match?.[2] || '') ? 'night' : 'day';
    if (!grouped.has(id)) grouped.set(id, { id, title: titleFromId(id), sources: {} });
    const item = grouped.get(id)!;
    // Prefer /maps when the same image is also present at the root.
    if (!item.sources[phase] || path.startsWith('maps/')) item.sources[phase] = path;
  }
  return [...grouped.values()].sort((a, b) => a.id.localeCompare(b.id, 'it', { numeric: true }));
}

export function newMap(info: MapInfo): MapState {
  return {
    title: info.title,
    sources: info.sources,
    phase: info.sources.day ? 'day' : 'night',
    viewport: { x: 0, y: 0, zoom: 1 },
    rotation: 0,
    playerView: defaultPlayerView(),
    grid: {
      pixels: 60,
      meters: 1.5,
      visible: false,
      offsetX: 0,
      offsetY: 0,
      color: '#c6f34a',
      opacity: 0.25,
    },
    fogFile: `state/${encodeURIComponent(info.id)}_fow.png`,
    fogInitialized: false,
    doors: [],
    creatures: [],
    markers: [],
    pins: [],
    spells: [],
    rooms: [],
    effects: [],
    notes: '',
    atmosphere: false,
  };
}

export function parseCampaign(text: string): Campaign {
  const data = JSON.parse(text);
  if (
    !data ||
    ![1, VERSION].includes(data.version) ||
    !data.maps ||
    typeof data.maps !== 'object' ||
    Array.isArray(data.maps)
  ) {
    throw new Error(
      'campaign.json non valido o versione non supportata. Il file originale non è stato modificato.',
    );
  }
  if (
    (data.name != null && typeof data.name !== 'string') ||
    (data.activeMap != null && typeof data.activeMap !== 'string') ||
    (data.curtain != null && typeof data.curtain !== 'boolean') ||
    (data.dmJournal !== undefined &&
      (typeof data.dmJournal !== 'string' || data.dmJournal.length > 200000))
  )
    throw new Error('Metadati campagna non validi.');
  if (
    (data.world !== undefined && !validWorldContext(data.world)) ||
    (data.campaignWorld !== undefined && !validCampaignWorld(data.campaignWorld)) ||
    (data.session !== undefined && !validSessionContext(data.session)) ||
    (data.sessions !== undefined &&
      (!Array.isArray(data.sessions) ||
        data.sessions.length > 10000 ||
        !data.sessions.every(validSessionContext))) ||
    (data.activeSessionId !== undefined && !validText(data.activeSessionId))
  )
    throw new Error('Contesto mondo, campagna o sessione non valido.');
  if (
    data.activeSessionId !== undefined &&
    Array.isArray(data.sessions) &&
    !data.sessions.some((item: SessionContext) => item.id === data.activeSessionId)
  )
    throw new Error('La sessione attiva non esiste nello storico della campagna.');
  if (data.database !== undefined) {
    const database = data.database;
    if (
      !database ||
      typeof database !== 'object' ||
      Array.isArray(database) ||
      database.version !== 1 ||
      !Array.isArray(database.collections) ||
      !database.collections.every(
        (c: unknown) =>
          c && typeof c === 'object' && typeof (c as { id?: unknown }).id === 'string',
      ) ||
      !database.creatures ||
      typeof database.creatures !== 'object' ||
      Array.isArray(database.creatures)
    )
      throw new Error('Snapshot del database campagna non valido.');
    for (const [id, creature] of Object.entries(database.creatures)) {
      if (id !== (creature as { id?: unknown })?.id || !validBeast(creature))
        throw new Error('Creatura non valida nello snapshot del database campagna.');
    }
  }
  for (const [id, m] of Object.entries(data.maps) as [string, MapState][]) {
    if (
      ['__proto__', 'constructor', 'prototype'].includes(id) ||
      !m ||
      typeof m !== 'object' ||
      Array.isArray(m)
    )
      throw new Error('Metadati mappa non validi.');
    const ids = new Set<string>();
    for (const key of entityCollections) {
      if (m[key] != null && !Array.isArray(m[key]))
        throw new Error(`Elenco ${key} non valido in ${id}.`);
      for (const item of m[key] || []) {
        if (
          !item ||
          !Number.isFinite(item.x) ||
          !Number.isFinite(item.y) ||
          item.x < 0 ||
          item.x > 1 ||
          item.y < 0 ||
          item.y > 1
        )
          throw new Error(`Coordinate non valide in ${id}/${key}.`);
        if (typeof item.id !== 'string' || !item.id)
          throw new Error(`Identificatore non valido in ${id}/${key}.`);
        if (ids.has(item.id)) throw new Error(`Identificatore duplicato in ${id}.`);
        ids.add(item.id);
        if (item.components !== undefined && !validComponents(item.components))
          throw new Error('Componenti elemento non validi.');
        if (key === 'doors' && !validDoor(item as Door))
          throw new Error('Geometria o stato porta non validi.');
        if (key === 'doors' && !['normal', 'locked', 'secret'].includes((item as Door).type))
          throw new Error('Tipo porta non valido.');
        if (key === 'pins' && (!Number.isInteger((item as Pin).number) || (item as Pin).number < 1))
          throw new Error('Numero del pin non valido.');
        for (const prop of ['visible', 'open', 'defeated', 'revealed']) {
          const value = (item as unknown as Record<string, unknown>)[prop];
          if (value != null && typeof value !== 'boolean')
            throw new Error(`Campo ${prop} non valido.`);
        }
        if (key === 'creatures') {
          const c = item as MapState['creatures'][number];
          if (
            !Number.isFinite(c.hp) ||
            !Number.isFinite(c.maxHp) ||
            c.hp < 0 ||
            c.maxHp <= 0 ||
            c.hp > c.maxHp ||
            !Number.isFinite(c.ac)
          )
            throw new Error(`PF o CA non validi in ${id}.`);
        }
        if (key === 'markers') {
          const marker = item as MapState['markers'][number];
          if (
            !Object.hasOwn(markerDefinitions, marker.kind) ||
            (marker.details !== undefined &&
              !markerDefinitions[marker.kind].validate(marker.details))
          )
            throw new Error('Dati del segnalino non validi.');
        }
        if (key === 'effects') {
          const effect = item as MapState['effects'][number];
          if (
            !safeAssetPath(effect.file, 'effects') ||
            ![effect.width, effect.height].every(
              (n) => Number.isFinite(n) && n >= 0.005 && n <= 2,
            ) ||
            !Number.isFinite(effect.rotation) ||
            !Number.isFinite(effect.opacity) ||
            effect.opacity < 0 ||
            effect.opacity > 1 ||
            typeof effect.visible !== 'boolean'
          )
            throw new Error('Animazione non valida.');
        }
        if (key === 'rooms') {
          const room = item as MapState['rooms'][number];
          if (
            !Array.isArray(room.points) ||
            room.points.length < 3 ||
            room.points.length > 2000 ||
            room.points.some((p) => !validPoint(p))
          )
            throw new Error('Contorno stanza non valido.');
        }
        if (key === 'spells') {
          const s = item as MapState['spells'][number];
          if (
            !Number.isFinite(s.radius) ||
            s.radius <= 0 ||
            !Number.isFinite(s.angle) ||
            !['circle', 'cone'].includes(s.shape)
          )
            throw new Error('Area incantesimo non valida.');
        }
        for (const prop of ['name', 'title', 'notes', 'loot', 'requirement']) {
          const value = (item as unknown as Record<string, unknown>)[prop];
          if (value != null && typeof value !== 'string')
            throw new Error(`Campo ${prop} non valido.`);
        }
      }
    }
    if (m.notes != null && typeof m.notes !== 'string') throw new Error('Appunti non validi.');
    if (m.title != null && typeof m.title !== 'string') throw new Error('Titolo non valido.');
    if (m.phase != null && !['day', 'night'].includes(m.phase))
      throw new Error('Stato giorno/notte non valido.');
    if (m.rotation != null && (!Number.isFinite(m.rotation) || m.rotation % 90 !== 0))
      throw new Error('Rotazione non valida.');
    if (
      m.viewport &&
      (!Number.isFinite(m.viewport.x) ||
        !Number.isFinite(m.viewport.y) ||
        !Number.isFinite(m.viewport.zoom) ||
        m.viewport.zoom <= 0)
    )
      throw new Error('Viewport non valido.');
    if (
      m.grid &&
      (!Number.isFinite(m.grid.pixels) ||
        !Number.isFinite(m.grid.meters) ||
        !(m.grid.pixels > 0) ||
        !(m.grid.meters > 0))
    )
      throw new Error('Calibrazione griglia non valida.');
    if (m.grid) {
      if (m.grid.pixels < 1 || m.grid.pixels > 100000 || m.grid.meters > 1000)
        throw new Error('Dimensione griglia non valida.');
      for (const key of ['offsetX', 'offsetY'] as const)
        if (m.grid[key] != null && !Number.isFinite(m.grid[key]))
          throw new Error('Allineamento griglia non valido.');
      if (m.grid.color != null && !/^#[0-9a-f]{6}$/i.test(m.grid.color))
        throw new Error('Colore griglia non valido.');
      if (
        m.grid.opacity != null &&
        (!Number.isFinite(m.grid.opacity) || m.grid.opacity < 0 || m.grid.opacity > 1)
      )
        throw new Error('Opacità griglia non valida.');
    }
    if (m.playerView) {
      const p = m.playerView;
      if (
        typeof p.locked !== 'boolean' ||
        !validViewport(p.viewport) ||
        !p.table ||
        typeof p.table.enabled !== 'boolean' ||
        !Number.isFinite(p.table.pixelsPerMm) ||
        p.table.pixelsPerMm <= 0 ||
        p.table.pixelsPerMm > 100 ||
        !Number.isFinite(p.table.squareMm) ||
        p.table.squareMm < 1 ||
        p.table.squareMm > 200
      )
        throw new Error('Calibrazione TV non valida.');
    }
    if (m.fogFile && !/^state\/[^/\\]+\.png$/.test(m.fogFile))
      throw new Error('Percorso nebbia non valido.');
    for (const prop of ['atmosphere', 'fogInitialized'] as const)
      if (m[prop] != null && typeof m[prop] !== 'boolean')
        throw new Error('Metadati mappa non validi.');
    if (m.grid?.visible != null && typeof m.grid.visible !== 'boolean')
      throw new Error('Calibrazione griglia non valida.');
  }
  validateJournal(data as Campaign);
  return data;
}

export function reconcileCampaign(data: Campaign | null, infos: MapInfo[], name: string): Campaign {
  const campaign = data || {
    version: VERSION,
    name,
    activeMap: infos[0]?.id,
    curtain: false,
    maps: {},
  };
  campaign.name ||= name;
  if (campaign.session && !campaign.sessions?.some((item) => item.id === campaign.session?.id))
    campaign.sessions = [...(campaign.sessions || []), campaign.session];
  if (campaign.sessions?.length) {
    campaign.activeSessionId ||= campaign.session?.id || campaign.sessions.at(-1)!.id;
    campaign.session = activeSession(campaign);
  }
  for (const info of infos) {
    const defaults = newMap(info);
    const saved = campaign.maps[info.id];
    campaign.maps[info.id] = {
      ...defaults,
      ...saved,
      sources: info.sources,
      grid: { ...defaults.grid, ...saved?.grid },
      playerView: {
        ...defaults.playerView,
        ...saved?.playerView,
        viewport: {
          ...saved?.viewport,
          ...defaults.playerView.viewport,
          ...saved?.playerView?.viewport,
        },
        table: { ...defaults.playerView.table, ...saved?.playerView?.table },
      },
      viewport: { ...defaults.viewport, ...saved?.viewport },
    };
    for (const key of entityCollections) campaign.maps[info.id][key] ||= [];
    for (const marker of campaign.maps[info.id].markers) {
      if (marker.kind === 'trap') marker.details = trapDetails(marker);
    }
    if (!info.sources[campaign.maps[info.id].phase])
      campaign.maps[info.id].phase = info.sources.day ? 'day' : 'night';
  }
  if (!infos.some((i) => i.id === campaign.activeMap)) campaign.activeMap = infos[0]?.id;
  return campaign;
}

// Explicit allowlist: no names, HP, notes, requirements, loot or secret pins cross the channel.
const publicTrapArea = (a: import('./types.ts').AreaGeometry | null) =>
  a === null
    ? null
    : a.shape === 'polygon'
      ? { shape: a.shape, points: a.points.map((p) => ({ x: p.x, y: p.y })) }
      : a.shape === 'circle'
        ? { shape: a.shape, radius: a.radius }
        : { shape: a.shape, width: a.width, height: a.height };

export function playerState(campaign: Campaign): PlayerState {
  const m = campaign.maps[campaign.activeMap];
  const view = m.playerView?.locked ? m.playerView.viewport : m.viewport;
  const table = m.playerView?.table || defaultPlayerView().table;
  return {
    mapId: campaign.activeMap,
    phase: m.phase,
    curtain: !!campaign.curtain,
    viewport: { x: view.x, y: view.y, zoom: view.zoom },
    table: { enabled: table.enabled, pixelsPerMm: table.pixelsPerMm, squareMm: table.squareMm },
    rotation: m.rotation,
    grid: {
      pixels: m.grid.pixels,
      meters: m.grid.meters,
      visible: m.grid.visible,
      offsetX: m.grid.offsetX,
      offsetY: m.grid.offsetY,
      color: m.grid.color,
      opacity: m.grid.opacity,
    },
    atmosphere: false,
    doors: m.doors
      .filter((d) => isDoor(d) && doorDiscovered(d))
      .map((d) => ({
        id: d.id,
        x: d.x,
        y: d.y,
        open: d.open,
        type: d.type === 'secret' ? 'secret' : 'normal',
        ...(d.geometry ? { geometry: { width: d.geometry.width, angle: d.geometry.angle } } : {}),
        ...(d.leaves ? { leaves: d.leaves } : {}),
        ...(d.swing ? { swing: d.swing } : {}),
        ...(d.hinge ? { hinge: d.hinge } : {}),
        ...(d.style ? { style: { fill: d.style.fill, border: d.style.border } } : {}),
        ...(attachedTrap(d)?.showPlayers
          ? {
              trap: {
                status: attachedTrap(d)!.status,
                area: publicTrapArea(attachedTrap(d)!.area),
              },
            }
          : {}),
      })),
    // Explicit journal opt-in only; legacy visible flags never reveal private characters.
    creatures: [...m.creatures, ...m.markers.filter((m) => m.kind === 'npc')].flatMap((c) => {
      const entry = c.journalId ? campaign.journal?.[c.journalId] : undefined;
      return entry && (entry.kind === 'npc' || entry.kind === 'monster') && entry.showOnMap
        ? [{ id: c.id, x: c.x, y: c.y }]
        : [];
    }),
    markers: [
      ...m.markers
        .filter((marker) => marker.kind === 'trap' && trapDetails(marker).showPlayers)
        .map((marker) => ({ marker, details: trapDetails(marker) })),
      ...m.doors
        .filter((door) => !isDoor(door) && attachedTrap(door)?.showPlayers)
        .map((marker) => ({ marker, details: attachedTrap(marker)! })),
    ].map(({ marker, details }) => {
      const a = details.area;
      const area = publicTrapArea(a);
      return {
        id: marker.id,
        x: marker.x,
        y: marker.y,
        kind: 'trap' as const,
        status: details.status,
        area,
      };
    }),
    spells: m.spells.map(({ id, x, y, radius, shape, angle }) => ({
      id,
      x,
      y,
      radius,
      shape,
      angle,
    })),
    effects: (m.effects || [])
      .filter((effect) => effect.visible)
      .map(({ id, x, y, width, height, rotation, opacity }) => ({
        id,
        x,
        y,
        width,
        height,
        rotation,
        opacity,
        visible: true,
      })),
  };
}

export function distance(a: Point, b: Point, width: number, height: number, grid: Grid) {
  const pixels = Math.hypot((b.x - a.x) * width, (b.y - a.y) * height);
  return { squares: pixels / grid.pixels, meters: (pixels / grid.pixels) * grid.meters };
}

export function markdown(text: string) {
  return escapeHTML(text)
    .split('\n')
    .map((line) => {
      let result = line
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>');
      if (/^###? /.test(line)) return `<h4>${result.replace(/^###? /, '')}</h4>`;
      if (line.startsWith('- ')) result = `<span class="note-bullet">• ${result.slice(2)}</span>`;
      return result || '<br>';
    })
    .join('\n');
}
import type {
  Door,
  Pin,
  Campaign,
  MapInfo,
  MapState,
  Grid,
  Point,
  PlayerState,
  PlayerView,
  Viewport,
} from './types.ts';

export function defaultPlayerView(): PlayerView {
  return {
    locked: false,
    viewport: { x: 0, y: 0, zoom: 1 },
    table: { enabled: false, pixelsPerMm: 4, squareMm: 25 },
  };
}
export function validPoint(p: Point) {
  return (
    p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= 0 &&
    p.x <= 1 &&
    p.y >= 0 &&
    p.y <= 1
  );
}
export function validViewport(p: Viewport) {
  return (
    p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Number.isFinite(p.zoom) &&
    p.zoom >= 0.15 &&
    p.zoom <= 12
  );
}
export function gridOrigin(offset: number, pixels: number) {
  return ((offset % pixels) + pixels) % pixels;
}
export function tableScale(grid: Grid, table: PlayerView['table']) {
  return (table.pixelsPerMm * table.squareMm) / grid.pixels;
}
export function pointInRoom(point: Point, points: Point[]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
