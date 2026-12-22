import { test, expect, campaignAction, type Page } from './fixtures.ts';
import { dismiss } from './fixtures.ts';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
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
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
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

test('fog polygons reveal and cover pixels only on completion, create no rooms and support history and reload', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  expect(await pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await expect(page.locator('[data-tool=room-rect], [data-tool=room-poly]')).toHaveCount(0);
  await page.locator('[data-tool=reveal]').click();
  await page.locator('[data-fog-mode=polygon]').click();
  await expect(page.locator('#brush-size')).toHaveCount(0);
  const vertices = [
    [0.21, 0.22],
    [0.35, 0.22],
    [0.35, 0.39],
    [0.21, 0.39],
  ];
  const draw = async (points: number[][]) => {
    for (const [x, y] of points) {
      const p = await point(page, x, y);
      await page.mouse.click(p.x, p.y);
    }
  };
  await draw(vertices);
  expect(await pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.keyboard.press('Enter');
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  expect((await cachedMap(page)).rooms).toHaveLength(0);
  await page.locator('[data-action=undo]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.locator('[data-action=redo]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  await page.locator('[data-tool=cover]').click();
  await expect(page.locator('[data-fog-mode=polygon]')).toHaveAttribute('aria-pressed', 'true');
  await draw(vertices);
  expect(await pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  await page.locator('[data-action=finish-polygon]').click();
  await expect.poll(() => pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  await page.locator('[data-tool=reveal]').click();
  await draw([
    [0.65, 0.24],
    [0.79, 0.24],
    [0.76, 0.39],
  ]);
  const last = await point(page, 0.65, 0.36);
  await page.mouse.dblclick(last.x, last.y);
  await expect.poll(() => pixel(player, 0.7, 0.3)).not.toBe('0,0,0');
  expect((await cachedMap(page)).rooms).toHaveLength(0);
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('.journal-stats summary').click();
  await page.locator('#journal-drawer [name=hp]').fill('27');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  await page.locator('[data-action=undo]').click();
  expect((await cachedMap(page)).creatures[0].hp).toBe(32);
  await page.locator('[data-action=redo]').click();
  expect((await cachedMap(page)).creatures[0].hp).toBe(27);
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('summary').filter({ hasText: 'Posizione sulla mappa' }).click();
  await page.locator('[data-journal-action=remove-owner]').click();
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
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  expect((await cachedMap(page)).rooms).toHaveLength(0);
});

test('fog method cancels drafts, validates polygons, retains brush settings and reads legacy rooms without exposing room controls', async ({
  page,
  context,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('gitrealms-local');
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction('session', 'readwrite');
    const request = tx.objectStore('session').get('current');
    request.onsuccess = () => {
      const session = request.result;
      session.campaign.maps[session.campaign.activeMap].rooms.push({
        id: 'legacy-room',
        name: 'Stanza precedente',
        x: 0.25,
        y: 0.3,
        points: [
          { x: 0.2, y: 0.2 },
          { x: 0.35, y: 0.2 },
          { x: 0.35, y: 0.4 },
        ],
        revealed: true,
      });
      tx.objectStore('session').put(session, 'current');
    };
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('[data-tab=entities]').click();
  await expect(page.locator('[data-room-id]')).toHaveCount(0);
  const p = await point(page, 0.25, 0.27);
  await page.mouse.dblclick(p.x, p.y);
  await expect(page.locator('#modal')).not.toBeVisible();
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  // Legacy revealed flags never overwrite the existing fog PNG.
  expect(await pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await page.locator('[data-tool=reveal]').click();
  await page.locator('#brush-size').evaluate((input: HTMLInputElement) => {
    input.value = '240';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-shape=square]').click();
  await page.locator('[data-fog-mode=polygon]').click();
  // Responsive fog controls may resize the canvas beside the wider inspector.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const click = async (x: number, y: number) => {
    const p = await point(page, x, y);
    await page.mouse.click(p.x, p.y);
  };
  await click(0.21, 0.22);
  await click(0.35, 0.22);
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('Servono almeno tre vertici');
  await click(0.4, 0.22);
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('dimensioni valide');
  expect(await pixel(player, 0.25, 0.27)).toBe('0,0,0');
  await dismiss(page);
  await click(0.21, 0.22);
  await click(0.35, 0.22);
  await click(0.35, 0.39);
  await page.locator('[data-fog-mode=brush]').click();
  await expect(page.locator('#brush-size')).toHaveValue('240');
  await expect(page.locator('[data-shape=square]')).toHaveClass('active');
  await page.locator('[data-fog-mode=polygon]').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('Servono almeno tre vertici');
  await click(0.21, 0.22);
  await click(0.35, 0.22);
  await click(0.35, 0.39);
  await page.locator('[data-tool=cover]').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('Servono almeno tre vertici');
  await page.locator('[data-tool=reveal]').click();
  for (const [x, y] of [
    [0.21, 0.22],
    [0.35, 0.22],
    [0.35, 0.39],
    [0.21, 0.39],
    [0.6, 0.6],
  ])
    await click(x, y);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await expect.poll(() => pixel(player, 0.25, 0.27)).not.toBe('0,0,0');
  expect((await cachedMap(page)).rooms.map((r: any) => r.id)).toEqual(['legacy-room']);
  await page.locator('#language-select').selectOption('en');
  await expect(page.locator('[data-fog-mode=polygon]')).toHaveText('Polygon');
  await expect(page.locator('[data-fog-mode=brush]')).toHaveText('Brush');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#inspector [data-action=sidebar]').click();
  await page.screenshot({ path: 'test-results/fog-polygon-mobile.png' });
  for (const mode of ['polygon', 'brush']) {
    const box = (await page.locator(`[data-fog-mode=${mode}]`).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  }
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
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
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
