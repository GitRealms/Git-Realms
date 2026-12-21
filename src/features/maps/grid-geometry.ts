import { gridOrigin } from '../../domain/model.ts';
import type { Grid, Viewport } from '../../domain/types.ts';

export interface GridView {
  mapWidth: number;
  mapHeight: number;
  width: number;
  height: number;
  scale: number;
  angle: number;
  viewport: Viewport;
}

/** Lines outside the visible viewport cannot affect the clipped canvas. */
export function visibleGridLines(grid: Grid, view: GridView) {
  const { mapWidth, mapHeight, width, height, scale, angle, viewport } = view;
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(grid.pixels) || grid.pixels <= 0)
    return { x: [], y: [] };
  const cos = Math.abs(Math.cos(angle)),
    sin = Math.abs(Math.sin(angle));
  const halfWidth = (cos * width + sin * height + 1) / (2 * scale);
  const halfHeight = (sin * width + cos * height + 1) / (2 * scale);
  const centerX = mapWidth * (0.5 - viewport.x),
    centerY = mapHeight * (0.5 - viewport.y);
  const lines = (offset: number, min: number, max: number, extent: number) => {
    const origin = gridOrigin(offset, grid.pixels),
      result: number[] = [];
    const start =
      origin + Math.max(0, Math.ceil((Math.max(0, min) - origin) / grid.pixels)) * grid.pixels;
    for (let p = start; p < extent && p <= max; p += grid.pixels) result.push(p);
    return result;
  };
  return {
    x: lines(grid.offsetX || 0, centerX - halfWidth, centerX + halfWidth, mapWidth),
    y: lines(grid.offsetY || 0, centerY - halfHeight, centerY + halfHeight, mapHeight),
  };
}
