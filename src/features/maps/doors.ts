import { componentDefinitions } from './entities.ts';
import type { Door, DoorGeometry, Entity, Point, TrapDetails } from '../../domain/types.ts';

export const doorDiscovered = (door: Door) =>
  door.type !== 'secret' || (door.discovered ?? door.open);
export const doorLocked = (door: Door) => door.locked ?? door.type === 'locked';
export const attachedTrap = (entity: Entity): TrapDetails | undefined => entity.components?.trap;
export const isDoor = (door: Door) => door.enabled !== false;
export const validDoorColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export function validDoorStyle(value: unknown): value is NonNullable<Door['style']> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const style = value as NonNullable<Door['style']>;
  return validDoorColor(style.fill) && validDoorColor(style.border);
}
export const doorPaint = (door: Pick<Door, 'style' | 'type' | 'open'>) =>
  door.style || {
    fill: door.type === 'secret' ? '#a447b9' : '#6c5034',
    border: door.type === 'secret' ? '#e879f9' : door.open ? '#8bbf9d' : '#d6bd91',
  };
export const doorGeometry = (door: Door, mapWidth: number, gridPixels = 60): DoorGeometry =>
  door.geometry || { width: gridPixels / mapWidth, angle: 0 };

export function spanGeometry(from: Point, to: Point, width: number, height: number) {
  const dx = (to.x - from.x) * width,
    dy = (to.y - from.y) * height;
  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    geometry: { width: Math.hypot(dx, dy) / width, angle: (Math.atan2(dy, dx) * 180) / Math.PI },
  };
}
export function doorEnds(
  door: Door,
  width: number,
  height: number,
  gridPixels = 60,
): [Point, Point] {
  const geometry = doorGeometry(door, width, gridPixels),
    angle = (geometry.angle * Math.PI) / 180;
  const dx = (geometry.width * Math.cos(angle)) / 2;
  const dy = (((geometry.width * width) / height) * Math.sin(angle)) / 2;
  return [
    { x: door.x - dx, y: door.y - dy },
    { x: door.x + dx, y: door.y + dy },
  ];
}
export function validDoor(door: Door) {
  const geometry = door.geometry;
  return (
    (geometry === undefined ||
      (!!geometry &&
        typeof geometry === 'object' &&
        !Array.isArray(geometry) &&
        Number.isFinite(geometry.width) &&
        geometry.width > 0 &&
        geometry.width <= 2 &&
        Number.isFinite(geometry.angle) &&
        Math.abs(geometry.angle) <= 360)) &&
    (door.leaves === undefined || [1, 2].includes(door.leaves)) &&
    (door.swing === undefined || [1, -1].includes(door.swing)) &&
    (door.hinge === undefined || ['start', 'end'].includes(door.hinge)) &&
    (door.discovered === undefined || typeof door.discovered === 'boolean') &&
    (door.locked === undefined || typeof door.locked === 'boolean') &&
    (door.notes === undefined || typeof door.notes === 'string') &&
    (door.enabled === undefined || typeof door.enabled === 'boolean') &&
    (door.style === undefined || validDoorStyle(door.style))
  );
}
export function validComponents(components: unknown) {
  if (!components || typeof components !== 'object' || Array.isArray(components)) return false;
  const entries = Object.entries(components);
  return entries.every(
    ([key, value]) =>
      Object.hasOwn(componentDefinitions, key) &&
      componentDefinitions[key as keyof typeof componentDefinitions].validate(value),
  );
}

export function doorLeaves(door: Door, width: number, height: number, grid = 60): [Point, Point][] {
  const [start, end] = doorEnds(door, width, height, grid);
  const swing = door.swing || 1;
  const make = (from: Point, to: Point, side: number): [Point, Point] => {
    if (!door.open) return [from, to];
    const dx = (to.x - from.x) * width,
      dy = (to.y - from.y) * height;
    return [from, { x: from.x - (dy * side) / width, y: from.y + (dx * side) / height }];
  };
  if (door.leaves === 2) {
    const center = { x: door.x, y: door.y };
    return [make(start, center, swing), make(end, center, -swing)];
  }
  return [door.hinge === 'end' ? make(end, start, -swing) : make(start, end, swing)];
}
export function segmentDistance(
  point: Point,
  from: Point,
  to: Point,
  width: number,
  height: number,
) {
  const dx = (to.x - from.x) * width,
    dy = (to.y - from.y) * height;
  const px = (point.x - from.x) * width,
    py = (point.y - from.y) * height;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - t * dx, py - t * dy);
}
