import { test, expect, chooseTool, type Page } from './fixtures.ts';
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
async function clickMap(page: Page, x: number, y: number) {
  const p = await point(page, x, y);
  await page.mouse.click(p.x, p.y);
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await point(page, ...from),
    b = await point(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}
async function cached(page: Page) {
  await page.locator('[data-action=save]').dispatchEvent('click');
  await expect(page.locator('#save-status')).toHaveAttribute('data-status', 'local');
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
async function addTrap(page: Page, name: string, x = 0.8, y = 0.72) {
  await chooseTool(page, 'trap');
  for (const [px, py] of [
    [x - 0.04, y - 0.04],
    [x + 0.04, y - 0.04],
    [x, y + 0.04],
  ])
    await clickMap(page, px, py);
  await page.keyboard.press('Enter');
  await page.locator('[name=name]').fill(name);
}
async function saveTrap(page: Page) {
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#contextbar [data-action=edit-selected]')).toBeVisible();
}
async function closeEditor(page: Page) {
  if (await page.locator('#modal').isVisible())
    await page.locator('#modal [data-action=close-modal]').first().click();
}
async function configure(page: Page, state?: string, visible?: boolean) {
  if (!(await page.locator('#modal').isVisible()))
    await page.locator('#contextbar [data-action=edit-selected]').click();
  if (state) await page.locator('[name=markerDetail-status]').selectOption(state);
  if (visible !== undefined)
    await page.locator('[name=markerDetail-showPlayers]').setChecked(visible);
  await saveTrap(page);
}
async function draw(page: Page, from: [number, number], to: [number, number]) {
  await closeEditor(page);
  await page.locator('[data-action=trap-area]').click();
  for (const [x, y] of [from, [to[0], from[1]], to, [from[0], to[1]]]) await clickMap(page, x, y);
  await page.keyboard.press('Enter');
  await expect(page.locator('#contextbar [data-action=edit-selected]')).toBeVisible();
}

async function fog(page: Page, covered: boolean) {
  await page.locator('[data-tool=select]').click();
  await page.locator(`#contextbar [data-action=${covered ? 'cover-all' : 'reveal-all'}]`).click();
  await page.locator(`[data-action=${covered ? 'confirm-cover' : 'confirm-reveal'}]`).click();
}

test('trap states stay private until explicitly shared; areas respect fog and all secret fields stay off the Player channel', async ({
  page,
  context,
}) => {
  await ready(page);
  await fog(page, false);
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await player.evaluate(() => {
    const ch = new BroadcastChannel('gitrealms-table-v1');
    (window as any).trapMessages = [];
    ch.onmessage = ({ data }) => {
      if (data.state) (window as any).trapMessages.push(data.state);
    };
  });
  const baseline = await player.locator('#stage').screenshot();
  await addTrap(page, 'NOME SEGRETO');
  await page.locator('[name=markerDetail-trigger]').fill('INNESCO SEGRETO');
  await page.locator('[name=markerDetail-detection]').fill('CD SEGRETA');
  await page.locator('[name=markerDetail-disarm]').fill('METODO SEGRETO');
  await page.locator('[name=markerDetail-effect]').fill('DANNO SEGRETO');
  await saveTrap(page);
  await draw(page, [0.7, 0.64], [0.9, 0.8]);
  await configure(page, 'discovered');
  await cached(page);
  expect((await player.locator('#stage').screenshot()).equals(baseline)).toBe(true);
  await expect
    .poll(() => player.evaluate(() => (window as any).trapMessages.at(-1)?.markers))
    .toEqual([]);
  await configure(page, undefined, true);
  await expect
    .poll(() => player.evaluate(() => (window as any).trapMessages.at(-1)?.markers.length))
    .toBe(1);
  const shared = await player.evaluate(() => (window as any).trapMessages.at(-1).markers[0]);
  expect(Object.keys(shared).sort()).toEqual(['area', 'id', 'kind', 'status', 'x', 'y']);
  expect(JSON.stringify(shared)).not.toContain('SEGRETO');
  await expect
    .poll(async () => (await player.locator('#stage').screenshot()).equals(baseline))
    .toBe(false);
  await configure(page, 'disarmed');
  const saved = await cached(page),
    trap = saved.markers.find((m: any) => m.name === 'NOME SEGRETO');
  expect(trap.details).toMatchObject({
    status: 'disarmed',
    showPlayers: true,
    trigger: 'INNESCO SEGRETO',
    area: { shape: 'polygon' },
  });
  await fog(page, true);
  const p = await point(player, 0.84, 0.75, true);
  const pixel = await player.screenshot({
    clip: { x: Math.floor(p.x), y: Math.floor(p.y), width: 1, height: 1 },
  });
  expect(pixel.length).toBeGreaterThan(0);
  const rgb = await player.evaluate(
    async (data) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    },
    'data:image/png;base64,' + pixel.toString('base64'),
  );
  expect(rgb).toEqual([0, 0, 0]);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('[data-tab=entities]').click();
  await page.locator(`[data-entity=markers][data-id="${trap.id}"]`).click();
  await expect(page.locator('[name=markerDetail-status]')).toHaveValue('disarmed');
  await expect(page.locator('[name=markerDetail-showPlayers]')).toBeChecked();
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  await configure(page, undefined, false);
  expect((await cached(page)).markers.find((m: any) => m.id === trap.id).details.showPlayers).toBe(
    false,
  );
});

test('polygon areas, area selection, shared dragging, cancel and undo/redo reuse the marker model', async ({
  page,
}) => {
  await ready(page);
  await addTrap(page, 'Geometria', 0.3, 0.5);
  await saveTrap(page);
  const original = (await cached(page)).markers.find((m: any) => m.name === 'Geometria').details
    .area;
  await closeEditor(page);
  await page.locator('[data-action=trap-area]').click();
  for (const [x, y] of [
    [0.5, 0.5],
    [0.6, 0.5],
    [0.7, 0.5],
  ])
    await clickMap(page, x, y);
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('dimensioni valide');
  expect(
    (await cached(page)).markers.find((m: any) => m.name === 'Geometria').details.area,
  ).toEqual(original);
  await dismiss(page);
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=markers]').filter({ hasText: 'Geometria' }).click();
  await draw(page, [0.25, 0.45], [0.4, 0.6]);
  let trap = (await cached(page)).markers.find((m: any) => m.name === 'Geometria');
  expect(trap.details.area.shape).toBe('polygon');
  const previousArea = trap.details.area;
  await closeEditor(page);
  await page.locator('[data-action=trap-area]').click();
  for (const [x, y] of [
    [0.67, 0.67],
    [0.8, 0.67],
    [0.75, 0.83],
  ])
    await clickMap(page, x, y);
  await page.keyboard.press('Enter');
  await expect(page.locator('#contextbar [data-action=edit-selected]')).toBeVisible();
  trap = (await cached(page)).markers.find((m: any) => m.name === 'Geometria');
  expect(trap.details.area.shape).toBe('polygon');
  expect(trap.details.area.points).toHaveLength(3);
  await page.keyboard.press('ControlOrMeta+z');
  expect(
    (await cached(page)).markers.find((m: any) => m.name === 'Geometria').details.area,
  ).toEqual(previousArea);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(
    (await cached(page)).markers.find((m: any) => m.name === 'Geometria').details.area.shape,
  ).toBe('polygon');
  await expect(page.locator('#entity-popover')).toBeHidden();
  await drag(page, [0.72, 0.72], [0.62, 0.72]);
  const moved = (await cached(page)).markers.find((m: any) => m.name === 'Geometria');
  expect(moved.x).toBeCloseTo(trap.x - 0.1, 2);
  expect(moved.details.area).toEqual(trap.details.area);
  await page.locator('[data-tab=entities]').click();
  await page.locator(`[data-entity=markers][data-id="${trap.id}"]`).click();
  await closeEditor(page);
  await page.locator('[data-action=trap-area]').click();
  await clickMap(page, 0.1, 0.1);
  await clickMap(page, 0.2, 0.1);
  await dismiss(page);
  expect((await cached(page)).markers.find((m: any) => m.name === 'Geometria')).toEqual(moved);
  await page.locator(`[data-entity=markers][data-id="${trap.id}"]`).click();
  await closeEditor(page);
  await page.locator('[data-action=trap-area-remove]').click();
  expect(
    (await cached(page)).markers.find((m: any) => m.name === 'Geometria').details.area,
  ).toBeNull();
  await page.locator('#contextbar [data-action=delete-selected]').click();
  expect((await cached(page)).markers.some((m: any) => m.id === trap.id)).toBe(false);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await cached(page)).markers.some((m: any) => m.id === trap.id)).toBe(true);
});

test('area traps keep their type, private authored text and public geometry while English configuration stays a draft', async ({
  page,
}) => {
  await ready(page);
  await page.locator('#language-select').selectOption('en');
  await addTrap(page, 'Armata');
  await expect(page.locator('#modal')).toContainText('Trap status');
  await expect(page.locator('[name=kind] option')).toHaveCount(1);
  await expect(page.locator('[name=kind]')).toHaveValue('trap');
  await page.locator('[name=markerDetail-trigger]').fill('Innesco originale');
  await page.locator('[name=markerDetail-showPlayers]').check();
  await page.mouse.click(2, 2);
  await page.keyboard.press('Escape');
  await expect(page.locator('[name=markerDetail-trigger]')).toHaveValue('Innesco originale');
  await saveTrap(page);
  await expect(page.locator('#modal')).not.toBeVisible();
  const trap = (await cached(page)).markers.find((m: any) => m.name === 'Armata');
  expect(trap.kind).toBe('trap');
  expect(trap.details.area.shape).toBe('polygon');
  await page.locator('[data-action=edit-selected]').click();
  await page.locator('[name=markerDetail-trigger]').fill('Bozza da annullare');
  await dismiss(page);
  const unchanged = (await cached(page)).markers.find((m: any) => m.id === trap.id);
  expect(unchanged).toEqual(trap);
  await page.locator('[data-action=help]').first().click();
  await expect(page.locator('.manual')).toContainText('Trap');
});

test('new trap draws a polygon before configuration and cancellation never creates a ghost or shares a draft', async ({
  page,
}) => {
  await ready(page);
  const before = (await cached(page)).markers;
  await chooseTool(page, 'trap');
  await clickMap(page, 0.7, 0.6);
  await clickMap(page, 0.9, 0.6);
  await expect(page.locator('#modal')).not.toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast')).toContainText('almeno tre vertici');
  await page.keyboard.press('Backspace');
  await dismiss(page);
  expect((await cached(page)).markers).toEqual(before);
  await addTrap(page, 'Da annullare');
  expect((await cached(page)).markers).toEqual(before);
  await page.locator('#modal').getByRole('button', { name: 'Annulla', exact: true }).click();
  expect((await cached(page)).markers).toEqual(before);
  await chooseTool(page, 'trap');
  await clickMap(page, 0.7, 0.6);
  await clickMap(page, 0.9, 0.6);
  const p = await point(page, 0.8, 0.8);
  await page.mouse.dblclick(p.x, p.y);
  await expect(page.locator('[name=markerDetail-trigger]')).toBeVisible();
  await page.locator('[name=name]').fill('Poligono prima');
  await saveTrap(page);
  await expect(page.locator('#trap-area-shape')).toHaveCount(0);
  const trap = (await cached(page)).markers.find((m: any) => m.name === 'Poligono prima');
  expect(trap.details.area.shape).toBe('polygon');
  expect(trap.details.area.points).toHaveLength(3);
  await page.locator('[data-action=undo]').click();
  expect((await cached(page)).markers).toEqual(before);
});
