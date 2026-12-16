import { loadEntityIcon } from './entity-icons.ts';
import { isCharacterKind, attitudes } from './journal.ts';
import type { JournalEntry } from './types.ts';
import { areaPoints, markerDefinitions, trapDetails, trapStatuses } from './entities.ts';
import { tr } from './i18n.ts';
import { RenderScheduler } from './render-scheduler.ts';
import {
  attachedTrap,
  isDoor,
  doorDiscovered,
  doorEnds,
  doorGeometry,
  doorPaint,
  doorLeaves,
  segmentDistance,
  spanGeometry,
} from './doors.ts';
import { visibleGridLines } from './grid-geometry.ts';
import { clamp, distance, tableScale, pointInRoom } from './model.ts';
import type {
  MapState,
  Point,
  BrushStroke,
  Measure,
  Entity,
  EntityKind,
  AnyEntity,
  Grid,
  AnimatedEffect,
  Door,
} from './types.ts';

export const loadImage = (blob: Blob) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Immagine illeggibile o formato non supportato.'));
    };
    image.src = url;
  });
export const canvasBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Impossibile codificare la nebbia in PNG.')),
      'image/png',
    ),
  );

export class Fog {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  constructor(width: number, height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.fill(true);
  }
  async restore(blob?: Blob) {
    if (!blob) return;
    const image = await loadImage(blob);
    if (image.width !== this.canvas.width || image.height !== this.canvas.height)
      throw new Error(
        'Le dimensioni della mappa sono cambiate rispetto alla nebbia salvata. Ripristina l’immagine originale per non perdere la calibrazione.',
      );
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(image, 0, 0);
  }
  fill(covered: boolean) {
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (covered) {
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
  stroke({ from, to, size, shape, mode }: BrushStroke) {
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height;
    const a = { x: from.x * w, y: from.y * h },
      b = { x: to.x * w, y: to.y * h };
    ctx.globalCompositeOperation = mode === 'reveal' ? 'destination-out' : 'source-over';
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, size / 5));
      for (let i = 0; i <= count; i++) {
        const t = count ? i / count : 0;
        ctx.fillRect(
          a.x + (b.x - a.x) * t - size / 2,
          a.y + (b.y - a.y) * t - size / 2,
          size,
          size,
        );
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  region(points: Point[], covered: boolean) {
    if (points.length < 3) return;
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height;
    ctx.globalCompositeOperation = covered ? 'source-over' : 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    points.forEach((p, i) => {
      if (!i) ctx.moveTo(p.x * w, p.y * h);
      else ctx.lineTo(p.x * w, p.y * h);
    });
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  blob() {
    return canvasBlob(this.canvas);
  }
}

export class Stage {
  journal: Record<string, JournalEntry> = {};
  private iconImages = {
    chest: loadEntityIcon('chest', () => this.render()),
    creature: loadEntityIcon('creature', () => this.render()),
  };
  characterKinds: Record<string, 'npc' | 'monster'> = {};
  private portraits = new Map<string, { blob: Blob; url: string; image: HTMLImageElement }>();
  setPortraitAssets(images: Record<string, Blob>) {
    for (const [id, asset] of this.portraits) {
      if (images[id] === asset.blob) continue;
      asset.image.onload = null;
      URL.revokeObjectURL(asset.url);
      this.portraits.delete(id);
    }
    for (const [id, blob] of Object.entries(images)) {
      if (this.portraits.has(id)) continue;
      const image = new Image();
      const url = URL.createObjectURL(blob);
      image.onload = () => this.render();
      this.portraits.set(id, { blob, url, image });
      image.src = url;
    }
  }
  element: HTMLElement;
  player: boolean;
  onFrame: () => void;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  world: HTMLDivElement;
  assets = new Map<string, { blob: Blob; url: string }>();
  effectNodes = new Map<string, HTMLImageElement>();
  laser: (Point & { until: number }) | null;
  measure: Measure | null;
  cursor: (Point & { size: number; shape: 'circle' | 'square'; mode: string }) | null;
  observer: ResizeObserver;
  width = 0;
  height = 0;
  dpr = 1;
  image?: HTMLImageElement;
  fog?: Fog;
  map?: MapState;
  private scheduler: RenderScheduler;
  private gridPath?: { key: string; path: Path2D };
  selected: string | null = null;
  gridPreview?: Grid;
  draftRegion: { points: Point[]; hover?: Point } | null = null;
  draftDoor: { from: Point; to: Point } | null = null;
  calibration = false;
  constructor(
    element: HTMLElement,
    { player = false, onFrame = () => {} }: { player?: boolean; onFrame?: () => void } = {},
  ) {
    this.element = element;
    this.player = player;
    this.onFrame = onFrame;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute(
      'aria-label',
      player ? 'Mappa dei giocatori' : 'Mappa interattiva del Master',
    );
    this.canvas.tabIndex = 0;
    this.world = document.createElement('div');
    this.world.className = 'map-world';
    element.prepend(this.world, this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.scheduler = new RenderScheduler(() => this.draw());
    this.laser = null;
    this.measure = null;
    this.cursor = null;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(element);
    this.resize();
  }
  resize() {
    const bounds = this.element.getBoundingClientRect();
    this.width = bounds.width;
    this.height = bounds.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(this.width * this.dpr),
      height = Math.round(this.height * this.dpr);
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.render();
  }
  set(image: HTMLImageElement, fog: Fog, map: MapState) {
    this.image = image;
    this.fog = fog;
    this.map = map;
    this.render();
  }
  get transform() {
    if (!this.image || !this.map) return { scale: 1, angle: 0 };
    const angle = ((this.map.rotation || 0) * Math.PI) / 180;
    const quarter = Math.round(angle / (Math.PI / 2)) % 2 !== 0;
    const iw = this.image.naturalWidth,
      ih = this.image.naturalHeight;
    const fit =
      Math.min(this.width / (quarter ? ih : iw), this.height / (quarter ? iw : ih)) *
      (this.player ? 1 : 0.9);
    return {
      scale:
        this.player && this.map.playerView.table.enabled
          ? tableScale(this.map.grid, this.map.playerView.table)
          : fit * this.map.viewport.zoom,
      angle,
    };
  }
  point(event: { clientX: number; clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect();
    const { scale, angle } = this.transform;
    const x = event.clientX - rect.left - this.width / 2,
      y = event.clientY - rect.top - this.height / 2;
    return {
      x:
        (Math.cos(angle) * x + Math.sin(angle) * y) / scale / this.image!.naturalWidth +
        0.5 -
        this.map!.viewport.x,
      y:
        (-Math.sin(angle) * x + Math.cos(angle) * y) / scale / this.image!.naturalHeight +
        0.5 -
        this.map!.viewport.y,
    };
  }
  zoomAt(event: { clientX: number; clientY: number }, factor: number) {
    const before = this.point(event);
    this.map!.viewport.zoom = clamp(this.map!.viewport.zoom * factor, 0.15, 12);
    const after = this.point(event);
    this.map!.viewport.x += after.x - before.x;
    this.map!.viewport.y += after.y - before.y;
    this.render();
  }
  panFrom(viewport: Point, dx: number, dy: number) {
    const { scale, angle } = this.transform;
    this.map!.viewport.x =
      viewport.x + (Math.cos(angle) * dx + Math.sin(angle) * dy) / scale / this.image!.naturalWidth;
    this.map!.viewport.y =
      viewport.y +
      (-Math.sin(angle) * dx + Math.cos(angle) * dy) / scale / this.image!.naturalHeight;
  }
  setEffectAssets(images: Record<string, Blob>) {
    for (const [id, asset] of this.assets)
      if (!images[id] || images[id] !== asset.blob) {
        URL.revokeObjectURL(asset.url);
        this.assets.delete(id);
        this.effectNodes.get(id)?.remove();
        this.effectNodes.delete(id);
      }
    for (const [id, blob] of Object.entries(images))
      if (!this.assets.has(id)) this.assets.set(id, { blob, url: URL.createObjectURL(blob) });
  }
  syncWorld(scale: number, angle: number) {
    const image = this.image!,
      map = this.map!,
      w = image.naturalWidth,
      h = image.naturalHeight;
    Object.assign(this.world.style, {
      width: `${w}px`,
      height: `${h}px`,
      transform: `translate(${this.width / 2}px, ${this.height / 2}px) rotate(${angle}rad) scale(${scale}) translate(${-w / 2 + map.viewport.x * w}px, ${-h / 2 + map.viewport.y * h}px)`,
    });
    if (this.world.firstElementChild !== image) {
      this.world.querySelector('.map-base-image')?.remove();
      image.className = 'map-base-image';
      image.alt = '';
      image.draggable = false;
      this.world.prepend(image);
    }
    const ids = new Set((map.effects || []).map((effect) => effect.id));
    for (const [id, node] of this.effectNodes)
      if (!ids.has(id)) {
        node.remove();
        this.effectNodes.delete(id);
      }
    for (const effect of map.effects || []) {
      const source = this.assets.get(effect.id);
      if (!source) continue;
      let node = this.effectNodes.get(effect.id);
      if (!node) {
        node = document.createElement('img');
        node.className = 'animated-effect';
        node.dataset.effectId = effect.id;
        node.alt = '';
        node.draggable = false;
        node.src = source.url;
        this.effectNodes.set(effect.id, node);
        this.world.append(node);
      }
      Object.assign(node.style, {
        left: `${effect.x * w}px`,
        top: `${effect.y * h}px`,
        width: `${effect.width * w}px`,
        height: `${effect.height * h}px`,
        opacity: String(effect.opacity * (!this.player && !effect.visible ? 0.35 : 1)),
        transform: `translate(-50%, -50%) rotate(${effect.rotation}deg)`,
      });
    }
  }
  effectHandle(point: Point): AnimatedEffect | undefined {
    const effect = this.map?.effects?.find((effect) => effect.id === this.selected);
    if (!effect || !this.image) return;
    const r = (effect.rotation * Math.PI) / 180,
      dx = (effect.width * this.image.naturalWidth) / 2,
      dy = (effect.height * this.image.naturalHeight) / 2;
    const x = effect.x * this.image.naturalWidth + Math.cos(r) * dx - Math.sin(r) * dy;
    const y = effect.y * this.image.naturalHeight + Math.sin(r) * dx + Math.cos(r) * dy;
    if (
      Math.hypot(point.x * this.image.naturalWidth - x, point.y * this.image.naturalHeight - y) <
      14 / this.transform.scale
    )
      return effect;
  }
  doorHandle(point: Point): { door: Door; end: 0 | 1 } | undefined {
    const door = this.map?.doors.find((d) => d.id === this.selected);
    if (!door || !isDoor(door) || !this.image) return;
    const ends = doorEnds(door, this.image.width, this.image.height, this.map!.grid.pixels);
    for (const end of [0, 1] as const)
      if (
        Math.hypot(
          (point.x - ends[end].x) * this.image.width,
          (point.y - ends[end].y) * this.image.height,
        ) <
        12 / this.transform.scale
      )
        return { door, end };
  }
  hit(point: Point): { kind: EntityKind; item: AnyEntity } | null {
    if (!this.map) return null;
    const radius = 19 / this.transform.scale;
    for (const door of [...this.map.doors].reverse()) {
      const width = this.image!.naturalWidth,
        height = this.image!.naturalHeight;
      if (
        (isDoor(door) &&
          doorLeaves(door, width, height, this.map.grid.pixels).some(
            ([a, b]) =>
              segmentDistance(point, a, b, width, height) <
              Math.max(
                9 / this.transform.scale,
                doorGeometry(door, width, this.map!.grid.pixels).width * width * 0.08,
              ),
          )) ||
        Math.hypot((point.x - door.x) * width, (point.y - door.y) * height) < radius
      )
        return { kind: 'doors', item: door };
    }
    for (const kind of ['pins', 'creatures', 'markers', 'spells'] as EntityKind[]) {
      const item = [...this.map[kind]]
        .reverse()
        .find(
          (item) =>
            Math.hypot(
              (point.x - item.x) * this.image!.naturalWidth,
              (point.y - item.y) * this.image!.naturalHeight,
            ) < radius,
        );
      if (item) return { kind, item };
    }
    for (const door of [...this.map.doors].reverse()) {
      const area = attachedTrap(door)?.area;
      if (area && pointInRoom(point, areaPoints(door, area, this.image!.width, this.image!.height)))
        return { kind: 'doors', item: door };
    }
    for (const marker of [...this.map.markers].reverse()) {
      const area = marker.kind === 'trap' ? trapDetails(marker).area : null;
      if (
        area &&
        pointInRoom(
          point,
          areaPoints(marker, area, this.image!.naturalWidth, this.image!.naturalHeight),
        )
      )
        return { kind: 'markers', item: marker };
    }
    for (const spell of [...this.map.spells].reverse()) {
      const dx = (point.x - spell.x) * this.image!.naturalWidth,
        dy = (point.y - spell.y) * this.image!.naturalHeight;
      const distance = Math.hypot(dx, dy);
      const r = (spell.radius / this.map.grid.meters) * this.map.grid.pixels;
      const angle = Math.atan2(
        Math.sin(Math.atan2(dy, dx) - spell.angle),
        Math.cos(Math.atan2(dy, dx) - spell.angle),
      );
      if (distance <= r && (spell.shape === 'circle' || Math.abs(angle) <= Math.PI / 6))
        return { kind: 'spells', item: spell };
    }
    for (const effect of [...(this.map.effects || [])].reverse()) {
      const r = (-effect.rotation * Math.PI) / 180,
        dx = (point.x - effect.x) * this.image!.naturalWidth,
        dy = (point.y - effect.y) * this.image!.naturalHeight;
      if (
        Math.abs(Math.cos(r) * dx - Math.sin(r) * dy) <=
          (effect.width * this.image!.naturalWidth) / 2 &&
        Math.abs(Math.sin(r) * dx + Math.cos(r) * dy) <=
          (effect.height * this.image!.naturalHeight) / 2
      )
        return { kind: 'effects', item: effect };
    }
    return null;
  }
  render() {
    this.scheduler.request();
  }
  dispose() {
    this.setPortraitAssets({});
    for (const image of Object.values(this.iconImages)) image.onload = null;
    this.scheduler.dispose();
    this.observer.disconnect();
    for (const asset of this.assets.values()) URL.revokeObjectURL(asset.url);
    this.assets.clear();
    this.effectNodes.clear();
    this.gridPath = undefined;
    this.world.remove();
    this.canvas.remove();
  }
  private draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.image || !this.map || this.width <= 0 || this.height <= 0) return;
    const { scale, angle } = this.transform;
    const w = this.image.naturalWidth,
      h = this.image.naturalHeight,
      map = this.map;
    ctx.save();
    ctx.translate(this.width / 2, this.height / 2);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2 + map.viewport.x * w, -h / 2 + map.viewport.y * h);
    this.syncWorld(scale, angle);
    // Clip all overlays to the actual map so off-map measurements reveal nothing.
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const grid = this.gridPreview || map.grid;
    if (grid.visible) {
      ctx.save();
      ctx.strokeStyle = grid.color || '#c6f34a';
      ctx.globalAlpha = grid.opacity ?? 0.25;
      ctx.lineWidth = 1 / scale;
      const key = [
        w,
        h,
        this.width,
        this.height,
        scale,
        angle,
        map.viewport.x,
        map.viewport.y,
        grid.pixels,
        grid.offsetX,
        grid.offsetY,
      ].join(',');
      if (this.gridPath?.key !== key) {
        const lines = visibleGridLines(grid, {
          mapWidth: w,
          mapHeight: h,
          width: this.width,
          height: this.height,
          scale,
          angle,
          viewport: map.viewport,
        });
        const path = new Path2D();
        for (const x of lines.x) {
          path.moveTo(x, 0);
          path.lineTo(x, h);
        }
        for (const y of lines.y) {
          path.moveTo(0, y);
          path.lineTo(w, y);
        }
        this.gridPath = { key, path };
      }
      ctx.stroke(this.gridPath.path);
      ctx.restore();
    }
    if (!this.player) this.drawFog(ctx, w, h, 0.55);
    if (!this.player) this.drawDraftRegion(ctx, w, h, scale);
    this.drawMarkerAreas(ctx, w, h, scale);
    this.drawSpells(ctx, w, h, scale);
    this.drawEntities(ctx, w, h, scale);
    if (this.draftDoor && !this.player) {
      const span = spanGeometry(this.draftDoor.from, this.draftDoor.to, w, h);
      this.drawDoor(
        ctx,
        { id: 'draft', name: '', type: 'normal', requirement: '', open: false, ...span },
        w,
        h,
        scale,
        true,
      );
    }
    if (this.player) this.drawFog(ctx, w, h, 1);
    this.drawMeasure(ctx, w, h, scale);
    if (!this.player) {
      const effect = map.effects?.find((effect) => effect.id === this.selected);
      if (effect) {
        ctx.save();
        ctx.translate(effect.x * w, effect.y * h);
        ctx.rotate((effect.rotation * Math.PI) / 180);
        ctx.strokeStyle = '#c6f34a';
        ctx.lineWidth = 1.5 / scale;
        ctx.strokeRect(
          (-effect.width * w) / 2,
          (-effect.height * h) / 2,
          effect.width * w,
          effect.height * h,
        );
        ctx.fillStyle = '#c6f34a';
        ctx.fillRect(
          (effect.width * w) / 2 - 5 / scale,
          (effect.height * h) / 2 - 5 / scale,
          10 / scale,
          10 / scale,
        );
        ctx.restore();
      }
    }
    if (this.laser && Date.now() < this.laser.until) {
      const x = this.laser.x * w,
        y = this.laser.y * h;
      const pulse = 14 + Math.sin(performance.now() / 100) * 4;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, 38 / scale);
      gradient.addColorStop(0, '#ffdc89b0');
      gradient.addColorStop(1, '#e7453100');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, 38 / scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffcb79';
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.arc(x, y, pulse / scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.cursor && !this.player) {
      const { x, y, size, shape, mode } = this.cursor;
      ctx.strokeStyle = mode === 'cover' ? '#e19c91' : '#d9f99d';
      ctx.lineWidth = 1.5 / scale;
      ctx.fillStyle = mode === 'cover' ? '#b54d361a' : '#c6f34a16';
      ctx.beginPath();
      if (shape === 'square') ctx.rect(x * w - size / 2, y * h - size / 2, size, size);
      else ctx.arc(x * w, y * h, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    this.onFrame();
    if (this.laser && Date.now() < this.laser.until) this.render();
  }
  drawDraftRegion(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
    const outline = (points: Point[]) => {
      if (!points.length) return;
      ctx.save();
      ctx.strokeStyle = '#c6f34a88';
      ctx.lineWidth = 1.5 / scale;
      ctx.setLineDash([5 / scale, 4 / scale]);
      ctx.beginPath();
      points.forEach((p, i) => {
        if (!i) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };
    if (this.draftRegion)
      outline([
        ...this.draftRegion.points,
        ...(this.draftRegion.hover ? [this.draftRegion.hover] : []),
      ]);
  }
  drawFog(ctx: CanvasRenderingContext2D, w: number, h: number, opacity: number) {
    if (this.fog) {
      ctx.globalAlpha = opacity;
      ctx.drawImage(this.fog.canvas, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
  drawEntities(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
    const radius = 14 / scale;
    const token = (
      item: Entity,
      glyph: string,
      color: string,
      secret: boolean,
      selected: boolean,
      portrait?: HTMLImageElement,
    ) => {
      ctx.save();
      ctx.translate(item.x * w, item.y * h);
      // Symbols, portraits and numbers face the screen, independently of map rotation.
      ctx.rotate(-this.transform.angle);
      ctx.globalAlpha = 1;
      ctx.shadowColor = '#0009';
      ctx.shadowBlur = 6 / scale;
      ctx.fillStyle = '#1b2025';
      ctx.strokeStyle = selected ? '#e5ffbd' : color;
      ctx.lineWidth = (selected ? 3 : 1.5) / scale;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (secret) {
        ctx.setLineDash([2 / scale, 2 / scale]);
        ctx.beginPath();
        ctx.arc(0, 0, radius + 4 / scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (portrait?.complete && portrait.naturalWidth) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, radius - 1 / scale, 0, Math.PI * 2);
        ctx.clip();
        const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
        ctx.drawImage(
          portrait,
          (portrait.naturalWidth - side) / 2,
          (portrait.naturalHeight - side) / 2,
          side,
          side,
          -radius,
          -radius,
          radius * 2,
          radius * 2,
        );
        ctx.restore();
        ctx.restore();
        return;
      }
      if (glyph === 'chest' || glyph === 'creature') {
        const image = this.iconImages[glyph];
        if (image.complete && image.naturalWidth)
          ctx.drawImage(image, -radius, -radius, radius * 2, radius * 2);
        ctx.restore();
        return;
      }
      if (glyph === 'npc') {
        ctx.save();
        ctx.scale(1 / scale, 1 / scale);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-3, -4, 4, 0, Math.PI * 2);
        ctx.moveTo(-10, 9);
        ctx.arc(-3, 9, 7, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = 'bold 12px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 7, -3);
        ctx.restore();
        ctx.restore();
        return;
      }
      ctx.fillStyle = color;
      ctx.font = `600 ${15 / scale}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, 0, 0);
      ctx.restore();
    };
    const attitudeBadge = (item: Point, attitude: { color: string; glyph: string }) => {
      if (this.player) return;
      ctx.save();
      ctx.translate(item.x * w, item.y * h);
      ctx.rotate(-this.transform.angle);
      ctx.fillStyle = attitude.color;
      ctx.font = `bold ${11 / scale}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(attitude.glyph, 12 / scale, 15 / scale);
      ctx.restore();
    };
    for (const d of this.map!.doors) {
      if (!isDoor(d)) {
        if (!this.player && !attachedTrap(d)?.area)
          token(
            d,
            attachedTrap(d) ? '✕' : '◆',
            attachedTrap(d) ? '#f06565' : '#cdbb8b',
            true,
            this.selected === d.id,
          );
        continue;
      }
      if (this.player && !doorDiscovered(d)) continue;
      this.drawDoor(ctx, d, w, h, scale, this.selected === d.id);
    }
    for (const c of this.map!.creatures) {
      const entry = c.journalId ? this.journal[c.journalId] : undefined;
      const kind = this.player ? this.characterKinds[c.id] : entry?.kind || 'npc';
      if (this.player && !this.characterKinds[c.id]) continue;
      const attitude =
        entry && isCharacterKind(entry.kind) ? attitudes[entry.attitude] : attitudes.neutral;
      const defeated = entry?.stats?.defeated ?? c.defeated;
      token(
        c,
        kind === 'monster' ? 'creature' : 'npc',
        this.player ? '#b7c9d1' : defeated ? '#d9bc7c' : attitude.color,
        !this.player && !entry?.showOnMap,
        this.selected === c.id,
        this.portraits.get(c.id)?.image,
      );
      // Attitude remains a private, color-and-symbol cue even when a portrait is present.
      if (kind === 'npc') attitudeBadge(c, attitude);
    }
    for (const m of this.map!.markers) {
      const definition = markerDefinitions[m.kind];
      const trap = m.kind === 'trap' ? trapDetails(m) : null;
      if ((this.player && !trap?.showPlayers) || trap?.area) continue;
      const entry = m.journalId ? this.journal[m.journalId] : undefined;
      const attitude =
        entry?.kind === 'npc'
          ? attitudes[entry.attitude]
          : m.kind === 'npc'
            ? attitudes.neutral
            : null;
      token(
        m,
        m.kind === 'treasure' ? 'chest' : m.kind === 'npc' ? 'npc' : definition.glyph,
        attitude?.color || (trap ? trapStatuses[trap.status].color : definition.color),
        !this.player && !(m.kind === 'npc' && entry?.showOnMap),
        this.selected === m.id,
        this.portraits.get(m.id)?.image,
      );
      if (attitude) attitudeBadge(m, attitude);
    }
    if (!this.player)
      for (const p of this.map!.pins) {
        const entry = p.journalId ? this.journal[p.journalId] : undefined;
        const attitude = entry && isCharacterKind(entry.kind) ? attitudes[entry.attitude] : null;
        token(
          p,
          attitude?.glyph || String(p.number),
          attitude?.color || '#b7c9d1',
          false,
          this.selected === p.id,
        );
      }
  }
  drawDoor(
    ctx: CanvasRenderingContext2D,
    door: Door,
    w: number,
    h: number,
    scale: number,
    selected = false,
  ) {
    const geometry = doorGeometry(door, w, this.map!.grid.pixels);
    const thickness = Math.max(4 / scale, geometry.width * w * 0.12);
    const paint = doorPaint(door);
    const trap = attachedTrap(door);
    const trapColor =
      trap && (!this.player || trap.showPlayers)
        ? ['armed', 'discovered'].includes(trap.status)
          ? '#f04444'
          : trapStatuses[trap.status].color
        : null;
    ctx.save();
    ctx.strokeStyle = selected && !this.player ? '#e5ffbd' : trapColor || paint.border;
    ctx.fillStyle = trapColor || (!door.style && door.type === 'secret' ? '#a447b9aa' : paint.fill);
    ctx.lineWidth = (selected ? 2 : 1.5) / scale;
    if (!doorDiscovered(door)) {
      ctx.globalAlpha = 0.65;
      ctx.setLineDash([4 / scale, 3 / scale]);
    }
    for (const [a, b] of doorLeaves(door, w, h, this.map!.grid.pixels)) {
      ctx.save();
      ctx.translate(a.x * w, a.y * h);
      ctx.rotate(Math.atan2((b.y - a.y) * h, (b.x - a.x) * w));
      const length = Math.hypot((b.x - a.x) * w, (b.y - a.y) * h);
      ctx.fillRect(0, -thickness / 2, length, thickness);
      ctx.strokeRect(0, -thickness / 2, length, thickness);
      ctx.restore();
    }
    ctx.setLineDash([]);
    if (selected && !this.player)
      for (const p of doorEnds(door, w, h, this.map!.grid.pixels)) {
        ctx.fillStyle = '#e5ffbd';
        ctx.fillRect(p.x * w - 4 / scale, p.y * h - 4 / scale, 8 / scale, 8 / scale);
      }
    if (trap && !this.player) {
      ctx.globalAlpha = 1;
      ctx.font = `bold ${12 / scale}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillStyle = trapStatuses[trap.status].color;
      ctx.fillText('✕', door.x * w, door.y * h - thickness / 2 - 7 / scale);
    }
    ctx.restore();
  }
  drawMarkerAreas(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
    const areas = [
      ...this.map!.markers.filter((m) => m.kind === 'trap').map((marker) => ({
        marker,
        details: trapDetails(marker),
      })),
      ...this.map!.doors.flatMap((marker) => {
        const details = attachedTrap(marker);
        return details ? [{ marker, details }] : [];
      }),
    ];
    for (const { marker, details } of areas) {
      if (!details.area || (this.player && !details.showPlayers)) continue;
      const points = areaPoints(marker, details.area, w, h);
      ctx.save();
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
      ctx.closePath();
      ctx.fillStyle = trapStatuses[details.status].color + '40';
      ctx.strokeStyle = trapStatuses[details.status].color;
      ctx.lineWidth = (this.selected === marker.id ? 3 : 1.5) / scale;
      if (details.status === 'disarmed') ctx.setLineDash([6 / scale, 4 / scale]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  drawSpells(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
    for (const s of this.map!.spells) {
      ctx.save();
      ctx.translate(s.x * w, s.y * h);
      ctx.rotate(s.angle || 0);
      const r = (s.radius / this.map!.grid.meters) * this.map!.grid.pixels;
      ctx.fillStyle = '#c6f34a33';
      ctx.strokeStyle = !this.player && this.selected === s.id ? '#e5ffbd' : '#c6f34abb';
      ctx.lineWidth = 2 / scale;
      ctx.setLineDash([5 / scale, 4 / scale]);
      ctx.beginPath();
      if (s.shape === 'cone') {
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, -Math.PI / 6, Math.PI / 6);
        ctx.closePath();
      } else ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ddf5a8';
      ctx.font = `${12 / scale}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(`${s.radius} m`, 0, -r - 8 / scale);
      ctx.restore();
    }
  }
  drawMeasure(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number) {
    if (!this.measure) return;
    const { from, to, calibrate } = this.measure;
    const x = from.x * w,
      y = from.y * h,
      tx = to.x * w,
      ty = to.y * h;
    ctx.strokeStyle = '#c6f34a';
    ctx.lineWidth = 2 / scale;
    ctx.setLineDash([6 / scale, 4 / scale]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of [
      [x, y],
      [tx, ty],
    ]) {
      ctx.fillStyle = '#c6f34a';
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4 / scale, 0, Math.PI * 2);
      ctx.fill();
    }
    const d = distance(from, to, w, h, this.map!.grid);
    const label = calibrate
      ? tr('1 quadretto')
      : `${d.meters.toFixed(1)} m · ${d.squares.toFixed(1)} ${tr('quadretti')}`;
    ctx.font = `500 ${12 / scale}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    const lx = (x + tx) / 2,
      ly = (y + ty) / 2 - 20 / scale;
    ctx.fillStyle = '#181e22ee';
    ctx.fillRect(lx - tw / 2 - 9 / scale, ly - 12 / scale, tw + 18 / scale, 24 / scale);
    ctx.fillStyle = '#c6f34a';
    ctx.fillText(label, lx, ly);
  }
}
