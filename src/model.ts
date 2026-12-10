import { safeAssetPath } from './media-paths.ts';
export const VERSION = 1;
export const clone = <T>(value: T): T => structuredClone(value);
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const uid = () => crypto.randomUUID();
export const titleFromId = (id: string) =>
  id
    .replace(/^\d+[_ -]*/, '')
    .replace(/[_-]/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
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
    data.version !== VERSION ||
    !data.maps ||
    typeof data.maps !== 'object' ||
    Array.isArray(data.maps)
  ) {
    throw new Error(
      'campaign.json non valido o versione non supportata. Il file originale non è stato modificato.',
    );
  }
  for (const [id, m] of Object.entries(data.maps) as [string, MapState][]) {
    if (['__proto__', 'constructor', 'prototype'].includes(id) || !m || typeof m !== 'object')
      throw new Error('Metadati mappa non validi.');
    for (const key of [
      'doors',
      'creatures',
      'markers',
      'pins',
      'spells',
      'rooms',
      'effects',
    ] as const) {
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
    if (m.phase && !['day', 'night'].includes(m.phase))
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
  }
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
    for (const key of [
      'doors',
      'creatures',
      'markers',
      'pins',
      'spells',
      'rooms',
      'effects',
    ] as const)
      campaign.maps[info.id][key] ||= [];
    if (!info.sources[campaign.maps[info.id].phase])
      campaign.maps[info.id].phase = info.sources.day ? 'day' : 'night';
  }
  if (!infos.some((i) => i.id === campaign.activeMap)) campaign.activeMap = infos[0]?.id;
  return campaign;
}

// Explicit allowlist: no names, HP, notes, requirements, loot or secret pins cross the channel.
export function playerState(campaign: Campaign): PlayerState {
  const m = campaign.maps[campaign.activeMap];
  return {
    mapId: campaign.activeMap,
    phase: m.phase,
    curtain: !!campaign.curtain,
    viewport: clone(m.playerView?.locked ? m.playerView.viewport : m.viewport),
    table: clone(m.playerView?.table || defaultPlayerView().table),
    rotation: m.rotation,
    grid: clone(m.grid),
    atmosphere: !!m.atmosphere,
    doors: m.doors
      .filter((d) => d.type !== 'secret' || d.open)
      .map((d) => ({
        id: d.id,
        x: d.x,
        y: d.y,
        open: d.open,
        type: d.type === 'locked' ? 'locked' : 'normal',
      })),
    // Physical miniatures are used on the TV; legacy visibility flags are ignored.
    creatures: [],
    markers: [],
    spells: clone(m.spells),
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
