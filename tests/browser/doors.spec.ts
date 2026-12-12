import { test, expect, type Page } from '@playwright/test';
async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  await page.locator('[data-action=reveal-all]').click();
  await page.locator('[data-action=confirm-reveal]').click();
}
async function point(page: Page, x: number, y: number) {
  const r = (await page.locator('#stage canvas').boundingBox())!;
  const scale = Math.min(r.width / 1500, r.height / 1080) * 0.9;
  return {
    x: r.x + r.width / 2 + (x - 0.5) * 1500 * scale,
    y: r.y + r.height / 2 + (y - 0.5) * 1080 * scale,
  };
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await point(page, ...from),
    b = await point(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
async function saved(page: Page) {
  await page.locator('[data-action=save]').dispatchEvent('click');
  // Fog PNG encoding and the IndexedDB write can exceed the default wait on CI.
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser', {
    timeout: 15000,
  });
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
async function open(page: Page, id: string) {
  await page.keyboard.press('Escape');
  await page.locator('[data-tab=entities]').click();
  await page.locator(`[data-entity=doors][data-id="${id}"]`).click();
  await expect(page.locator('[data-door-controls]')).toBeVisible();
}

test('one element uses feature checkboxes and radio states, commits only on Save, and preserves private trap data', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.addInitScript(() => {
    const spy = new BroadcastChannel('gitrealms-table-v1');
    spy.onmessage = ({ data }) => {
      if (data.state) Object.assign(window, { publicState: data.state });
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  const before = await saved(page);
  await page.locator('[data-tool=door]').click();
  await drag(page, [0.25, 0.55], [0.4, 0.55]);
  await page.locator('[name=name]').fill('Porta della cripta');
  await page.getByText('Note del Master', { exact: true }).last().click();
  await page.locator('[name=notes]').fill('SPOILER appunti');
  await page.locator('[name=has-trap]').check();
  await page.getByText('Configurazione della trappola', { exact: true }).click();
  await page.locator('[name=trap-trigger]').fill('SPOILER innesco');
  await page.locator('[name=trap-detection]').fill('SPOILER CD');
  await page.getByText('Configurazione della porta', { exact: true }).click();
  await page.locator('[name=leaves]').selectOption('2');
  await page.locator('[name=secret]').check();
  await page.locator('[name=discovered]').uncheck();
  await page.locator('[name=door-state][value=locked]').check();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  let map = await saved(page);
  let door = map.doors.find((d: any) => d.name === 'Porta della cripta');
  expect(map.doors).toHaveLength(before.doors.length + 1);
  expect(map.markers).toHaveLength(before.markers.length);
  expect(door.geometry.width).toBeCloseTo(0.15, 2);
  expect(door.geometry.angle).toBeCloseTo(0, 2);
  const state = () => player.evaluate(() => (window as any).publicState);
  await expect
    .poll(async () => (await state()).doors.some((d: any) => d.id === door.id))
    .toBe(false);
  await open(page, door.id);
  await page.locator('[name=discovered]').check();
  expect((await state()).doors.some((d: any) => d.id === door.id)).toBe(false);
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect
    .poll(async () => (await state()).doors.find((d: any) => d.id === door.id)?.type)
    .toBe('secret');
  expect((await state()).doors.find((d: any) => d.id === door.id).trap).toBeUndefined();
  await open(page, door.id);
  await page.locator('[name=door-state][value=open]').check();
  expect((await state()).doors.find((d: any) => d.id === door.id).open).toBe(false);
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect
    .poll(async () => (await state()).doors.find((d: any) => d.id === door.id)?.open)
    .toBe(true);
  expect((await saved(page)).doors.find((d: any) => d.id === door.id).components.trap.status).toBe(
    'armed',
  );
  await open(page, door.id);
  await page.locator('[name=door-state][value=closed]').check();
  await page.locator('[name=trap-visible]').check();
  await page.locator('[name=trap-state][value=disarmed]').check();
  await page.screenshot({ path: 'test-results/door-editor.png', fullPage: true });
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect
    .poll(async () => (await state()).doors.find((d: any) => d.id === door.id)?.trap?.status)
    .toBe('disarmed');
  expect(JSON.stringify(await state())).not.toContain('SPOILER');
  expect((await state()).doors.find((d: any) => d.id === door.id).locked).toBeUndefined();
  map = await saved(page);
  door = map.doors.find((d: any) => d.id === door.id);
  expect(door.open).toBe(false);
  expect(door.discovered).toBe(true);
  await player.screenshot({ path: 'test-results/doors-player.png' });
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  await open(page, door.id);
  await page.getByText('Note del Master', { exact: true }).last().click();
  await expect(page.locator('[name=notes]')).toHaveValue('SPOILER appunti');
  await expect(page.locator('[name=trap-state][value=disarmed]')).toBeChecked();
  await page.locator('[name=has-trap]').uncheck();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  expect((await saved(page)).doors.find((d: any) => d.id === door.id).components).toBeUndefined();
  await page.locator('[data-action=undo]').click();
  expect((await saved(page)).doors.find((d: any) => d.id === door.id).components.trap.status).toBe(
    'disarmed',
  );
});

test('jamb handles align one door, drafts cancel and attached traps share one owner', async ({
  page,
  context,
}) => {
  await ready(page);
  await page.locator('[data-tool=door]').click();
  await drag(page, [0.2, 0.6], [0.35, 0.6]);
  await page.locator('[name=name]').fill('Porta');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  let map = await saved(page);
  const door = map.doors.at(-1),
    id = door.id;
  await drag(page, [0.35, 0.6], [0.35, 0.7]);
  await page.keyboard.press('Escape');
  map = await saved(page);
  expect(map.doors).toHaveLength(4);
  const aligned = map.doors.find((d: any) => d.id === id);
  expect(aligned.geometry.angle).toBeGreaterThan(0);
  await page.locator('[data-action=undo]').click();
  expect((await saved(page)).doors.find((d: any) => d.id === id).geometry.angle).toBeCloseTo(0);
  await open(page, id);
  await page.locator('[name=name]').fill('Non salvare');
  await page.locator('[name=has-trap]').check();
  await page.locator('[name=trap-state][value=triggered]').check();
  await page.locator('#modal').getByRole('button', { name: 'Annulla', exact: true }).click();
  expect((await saved(page)).doors.find((d: any) => d.id === id).name).toBe('Porta');
  expect((await saved(page)).doors.find((d: any) => d.id === id).components).toBeUndefined();
  await open(page, id);
  await page.locator('[name=has-trap]').check();
  await page.getByText('Configurazione della trappola', { exact: true }).click();
  await page.locator('[data-door-area]').click();
  for (const [x, y] of [
    [0.4, 0.5],
    [0.6, 0.5],
    [0.6, 0.65],
    [0.4, 0.65],
  ]) {
    const p = await point(page, x, y);
    await page.mouse.click(p.x, p.y);
  }
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  map = await saved(page);
  const area = map.doors.find((d: any) => d.id === id).components.trap.area;
  expect(area.shape).toBe('polygon');
  expect(area.points).toHaveLength(4);
  await page.locator('[data-tool=select]').click();
  await drag(page, [0.275, 0.6], [0.3, 0.65]);
  map = await saved(page);
  expect(map.doors.find((d: any) => d.id === id).components.trap.area).toEqual(area);
  expect(map.doors.find((d: any) => d.id === id).x).toBeCloseTo(0.3, 2);
  await open(page, id);
  await expect(page.locator('[name=has-door]')).toHaveCount(0);
  await page.locator('[name=trap-visible]').check();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  map = await saved(page);
  expect(map.doors.find((d: any) => d.id === id).enabled).toBe(true);
  expect(map.doors).toHaveLength(4);
  expect(map.markers).toHaveLength(1);
  const player = await context.newPage();
  await player.addInitScript(() => {
    const spy = new BroadcastChannel('gitrealms-table-v1');
    spy.onmessage = ({ data }) => {
      if (data.state) Object.assign(window, { publicState: data.state });
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  const projected = await player.evaluate(() => (window as any).publicState);
  expect(projected.doors.some((d: any) => d.id === id)).toBe(true);
  expect(projected.markers.filter((d: any) => d.id === id)).toHaveLength(0);
  await page.locator('#language-select').selectOption('en');
  await open(page, id);
  await expect(page.locator('[data-door-controls]')).toBeVisible();
  await page.getByText('Door configuration', { exact: true }).click();
  await expect(page.locator('[name=leaves]')).toContainText('Single leaf');
  await page.setViewportSize({ width: 700, height: 900 });
  await page.screenshot({ path: 'test-results/door-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('map selection, dragging and jamb alignment stay direct while cards and fog block object movement', async ({
  page,
}) => {
  await ready(page);
  await expect(page.locator('[data-action=atmosphere]')).toHaveCount(0);
  await page.locator('[data-tool=door]').click();
  await drag(page, [0.2, 0.6], [0.35, 0.6]);
  await page.locator('[name=name]').fill('Porta da allineare');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  const id = (await saved(page)).doors.at(-1).id;
  const current = async () => (await saved(page)).doors.find((d: any) => d.id === id);
  let p = await point(page, 0.1, 0.85);
  await page.mouse.click(p.x, p.y);
  p = await point(page, 0.275, 0.6);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#entity-popover')).toBeHidden();
  await expect(page.locator('#contextbar [data-action=edit-selected]')).toBeVisible();
  await drag(page, [0.35, 0.6], [0.35, 0.7]);
  await expect(page.locator('#modal')).not.toBeVisible();
  expect((await current()).geometry.angle).toBeGreaterThan(0);
  await page.locator('[data-action=undo]').click();
  expect((await current()).geometry.angle).toBeCloseTo(0);
  await drag(page, [0.275, 0.6], [0.325, 0.65]);
  await expect(page.locator('#modal')).not.toBeVisible();
  const moved = await current();
  expect(moved.x).toBeCloseTo(0.325, 2);
  expect(moved.y).toBeCloseTo(0.65, 2);
  p = await point(page, moved.x, moved.y);
  await page.mouse.dblclick(p.x, p.y);
  await expect(page.locator('[data-door-controls]')).toBeVisible();
  await drag(page, [0.325, 0.65], [0.4, 0.7]);
  expect(await current()).toEqual(moved);
  await page.keyboard.press('Escape');
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await expect(page.locator('#entity-popover')).toBeVisible();
  await drag(page, [0.325, 0.65], [0.4, 0.7]);
  expect(await current()).toEqual(moved);
  await expect(page.locator('#entity-popover')).toBeVisible();
  await page.locator('[data-action=close-popover]').click();
  await page.locator('[data-tool=cover]').click();
  await drag(page, [0.325, 0.65], [0.4, 0.7]);
  expect(await current()).toEqual(moved);
  await page.locator('[data-tool=select]').click();
  p = await point(page, moved.x, moved.y);
  await page.mouse.click(p.x, p.y);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-door-controls]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.click(p.x, p.y);
  await page.locator('#contextbar [data-action=edit-selected]').click();
  await expect(page.locator('[data-door-controls]')).toBeVisible();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  expect(await current()).toEqual(moved);
});

test('door colors apply on Save, reach players and are reused after reload with campaign palette and automatic reset', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.addInitScript(() => {
    const channel = new BroadcastChannel('gitrealms-table-v1');
    channel.onmessage = ({ data }) => {
      if (data.state) (window as any).paintState = data.state;
    };
  });
  await player.goto('/?view=player');
  await page.locator('[data-tool=door]').click();
  await drag(page, [0.2, 0.6], [0.35, 0.6]);
  await page.locator('[name=name]').fill('Porta blu');
  await page.getByText('Configurazione della porta', { exact: true }).click();
  await page.locator('[name=custom-colors]').check();
  await page.locator('[name=door-fill]').fill('#1255aa');
  await page.locator('[name=door-border]').fill('#c6f34a');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  const d = (await saved(page)).doors.at(-1);
  expect(d.style).toEqual({ fill: '#1255aa', border: '#c6f34a' });
  await expect
    .poll(() =>
      player.evaluate(
        (id) => (window as any).paintState?.doors.find((d: any) => d.id === id)?.style,
        d.id,
      ),
    )
    .toEqual(d.style);
  await open(page, d.id);
  await page.getByText('Configurazione della porta', { exact: true }).click();
  await page.locator('[name=door-fill]').fill('#ff0000');
  await page.locator('#modal').getByRole('button', { name: 'Annulla', exact: true }).click();
  expect((await saved(page)).doors.find((door: any) => door.id === d.id).style).toEqual(d.style);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  await page.locator('[data-tool=door]').click();
  await drag(page, [0.4, 0.6], [0.5, 0.6]);
  await page.getByText('Configurazione della porta', { exact: true }).click();
  await expect(page.locator('[name=custom-colors]')).toBeChecked();
  await expect(page.locator('[name=door-fill]')).toHaveValue('#1255aa');
  await expect(page.locator('[name=door-border]')).toHaveValue('#c6f34a');
  await expect(page.locator('#door-palette option[value="#1255aa"]')).toHaveCount(1);
  await page.locator('[name=custom-colors]').uncheck();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  expect((await saved(page)).doors.at(-1).style).toBeUndefined();
});
