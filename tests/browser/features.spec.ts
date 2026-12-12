import { test, expect, type Page } from '@playwright/test';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
}
async function point(page: Page, x: number, y: number, player = false) {
  const rect = (await page.locator('#stage canvas').boundingBox())!;
  const scale = Math.min(rect.width / 1500, rect.height / 1080) * (player ? 1 : 0.9);
  return {
    x: rect.x + rect.width / 2 + (x - 0.5) * 1500 * scale,
    y: rect.y + rect.height / 2 + (y - 0.5) * 1080 * scale,
  };
}
async function pixel(page: Page, x: number, y: number) {
  const p = await point(page, x, y, true);
  const png = await page.screenshot({
    clip: { x: Math.floor(p.x), y: Math.floor(p.y), width: 1, height: 1 },
  });
  return page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',');
    },
    'data:image/png;base64,' + png.toString('base64'),
  );
}
async function cachedMap(page: Page) {
  await page.locator('[data-action=save]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('gitrealms-local');
      r.onsuccess = () => resolve(r.result);
    });
    const session = await new Promise<any>((resolve) => {
      const r = db.transaction('session').objectStore('session').get('current');
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    return session.campaign.maps[session.campaign.activeMap];
  });
}
async function menu(page: Page, action: string) {
  await page.locator('[data-action=campaign-menu]').click();
  await page.locator(`[data-action=${action}]`).click();
}

test('rectangle and polygon rooms reveal pixels, stay private and undo/redo restore metadata and fog', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  expect(await pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.locator('[data-tool=room-rect]').click();
  const a = await point(page, 0.21, 0.22),
    b = await point(page, 0.35, 0.39);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await page.locator('input[name=name]').fill('Sala segreta');
  await page.getByRole('button', { name: 'Salva stanza' }).click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  expect((await cachedMap(page)).rooms[0].name).toBe('Sala segreta');
  await page.locator('[data-action=undo]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).toBe('0,0,0');
  expect((await cachedMap(page)).rooms).toHaveLength(0);
  await page.locator('[data-action=redo]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  expect((await cachedMap(page)).rooms).toHaveLength(1);
  await page.locator('[data-tool=select]').click();
  const c = await point(page, 0.25, 0.27);
  await page.mouse.dblclick(c.x, c.y);
  await page.locator('[data-action=room-cover]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  await page.locator('[data-tool=room-poly]').click();
  for (const [x, y] of [
    [0.65, 0.24],
    [0.79, 0.24],
    [0.76, 0.39],
    [0.65, 0.36],
  ]) {
    const p = await point(page, x, y);
    await page.mouse.click(p.x, p.y);
  }
  await page.keyboard.press('Enter');
  await page.locator('input[name=name]').fill('Cripta');
  await page.getByRole('button', { name: 'Salva stanza' }).click();
  expect((await cachedMap(page)).rooms).toHaveLength(2);
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('[data-hp="-5"]').click();
  await page.locator('[data-action=close-popover]').click();
  await page.locator('[data-action=undo]').click();
  expect((await cachedMap(page)).creatures[0].hp).toBe(32);
  await page.locator('[data-action=redo]').click();
  expect((await cachedMap(page)).creatures[0].hp).toBe(27);
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('[data-action=edit-selected]').click();
  await page.locator('[data-action=delete-selected]').click();
  expect((await cachedMap(page)).creatures).toHaveLength(1);
  await page.locator('[data-action=undo]').click();
  expect((await cachedMap(page)).creatures[0].hp).toBe(27);
  await page.locator('[data-tool=select]').click();
  const markerStart = await point(page, 0.49, 0.64),
    markerEnd = await point(page, 0.55, 0.65);
  await page.mouse.move(markerStart.x, markerStart.y);
  await page.mouse.down();
  await page.mouse.move(markerEnd.x, markerEnd.y, { steps: 6 });
  await page.mouse.up();
  expect((await cachedMap(page)).markers[0].x).toBeCloseTo(0.55, 2);
  await page.locator('[data-action=undo]').click();
  expect((await cachedMap(page)).markers[0].x).toBeCloseTo(0.49, 2);
  await page.locator('[data-action=redo]').click();
  expect((await cachedMap(page)).markers[0].x).toBeCloseTo(0.55, 2);
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  expect((await cachedMap(page)).rooms).toHaveLength(2);
});

test('grid preview is cancellable, settings persist, camera freeze and physical calibration work together', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await menu(page, 'grid-settings');
  await page.locator('input[name=offsetX]').fill('17');
  await page.locator('#modal').getByRole('button', { name: 'Annulla', exact: true }).click();
  expect((await cachedMap(page)).grid.offsetX).toBe(0);
  await menu(page, 'grid-settings');
  await page.locator('input[name=visible]').check();
  await page.locator('input[name=pixels]').fill('75');
  await page.locator('input[name=offsetX]').fill('17');
  await page.locator('input[name=offsetY]').fill('-8');
  await page.locator('input[name=color]').fill('#ffffff');
  await page.locator('input[name=opacity]').fill('.5');
  await page.getByRole('button', { name: 'Applica', exact: true }).click();
  let saved = await cachedMap(page);
  expect(saved.grid).toMatchObject({
    pixels: 75,
    offsetX: 17,
    offsetY: -8,
    color: '#ffffff',
    opacity: 0.5,
    visible: true,
  });
  await page.locator('[data-action=player-lock]').click();
  await expect(page.locator('[data-action=player-lock]')).toHaveAttribute('aria-pressed', 'true');
  // Take the Player image after a round trip, so pending grid updates have completed.
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  const frozen = await player.locator('#stage').screenshot();
  await page.locator('[data-action=zoom-in]').click();
  await expect(page.locator('#zoom-label')).toHaveText('120%');
  expect((await player.locator('#stage').screenshot()).equals(frozen)).toBe(true);
  await page.locator('[data-action=player-send]').click();
  await expect
    .poll(async () => (await player.locator('#stage').screenshot()).equals(frozen))
    .toBe(false);
  await page.locator('[data-action=curtain]').click();
  await menu(page, 'table-settings');
  await expect(player.locator('#tv-calibration')).toBeVisible();
  await expect(player.locator('#curtain')).toBeVisible();
  expect((await player.locator('.calibration-line').boundingBox())!.width).toBe(200);
  await page.locator('input[name=measuredMm]').fill('50');
  await page.locator('input[name=squareMm]').fill('25');
  await page.getByRole('button', { name: 'Applica', exact: true }).click();
  await expect(player.locator('#tv-calibration')).toBeHidden();
  await page.locator('[data-action=curtain]').click();
  saved = await cachedMap(page);
  expect(saved.playerView.table).toEqual({ enabled: true, pixelsPerMm: 4, squareMm: 25 });
  expect(saved.playerView.locked).toBe(true);
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  const scaled = await player.locator('#stage').screenshot();
  await page.locator('[data-action=zoom-in]').click();
  expect((await player.locator('#stage').screenshot()).equals(scaled)).toBe(true);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  expect((await cachedMap(page)).playerView.table.enabled).toBe(true);
  await page.locator('[data-action=player-lock]').click();
  expect((await cachedMap(page)).playerView.table.enabled).toBe(false);
  await page.locator('[data-action=map-browser]').click();
  await expect(page.locator('.map-card img')).toBeVisible();
  await page.locator('#map-search').fill('nessuna-mappa');
  await expect(page.locator('#map-no-results')).toBeVisible();
  await page.locator('#map-search').fill('abbazia');
  await expect(page.locator('.map-card:visible')).toHaveCount(1);
  await page.locator('.map-card:visible').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await page.screenshot({ path: 'test-results/completed-table.png', fullPage: true });
});
