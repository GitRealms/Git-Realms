import { test, expect, campaignAction, chooseTool, type Page } from './fixtures.ts';
import { dismiss } from './fixtures.ts';

async function ready(page: Page) {
  await page.goto('/');
  if (await page.locator('#welcome').isVisible())
    await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await expect(page.locator('#map-select option:checked')).toContainText('abbazia');
}
async function mapPoint(page: Page, x: number, y: number) {
  const bounds = await page.locator('#stage canvas').boundingBox();
  if (!bounds) throw new Error('Canvas mancante');
  const scale = Math.min(bounds.width / 1500, bounds.height / 1080) * 0.9;
  return {
    x: bounds.x + bounds.width / 2 + (x - 0.5) * 1500 * scale,
    y: bounds.y + bounds.height / 2 + (y - 0.5) * 1080 * scale,
  };
}
async function campaignFile(page: Page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle('Test campaign');
    const file = await (await directory.getFileHandle('campaign.json')).getFile();
    return JSON.parse(await file.text());
  });
}

test('Master and Player: full sync, phase, viewport, fog, curtain, creature and live tools', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await ready(page);
  await page.screenshot({ path: 'test-results/master-desktop.png', fullPage: true });
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await expect(player.locator('button')).toHaveCount(0);
  expect(await player.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(0, 0, 0)',
  );
  const before = await player.locator('#stage').screenshot();
  await page.locator('[data-action=phase-toggle]').click();
  await expect
    .poll(async () => (await player.locator('#stage').screenshot()).equals(before))
    .toBe(false);
  await page.locator('[data-action=phase-toggle]').click();
  await page.locator('[data-action=curtain]').click();
  await expect(player.locator('#curtain')).toBeVisible();
  await page.locator('[data-action=curtain]').click();
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('[data-tool=reveal]').click();
  const start = await mapPoint(page, 0.28, 0.29),
    end = await mapPoint(page, 0.4, 0.45);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
  await campaignAction(page, 'save');
  const changedFog = await player.locator('#stage').screenshot();
  expect(changedFog.equals(before)).toBe(false);
  await page.locator('[data-action=undo]').click();
  await page.locator('[data-tool=select]').click();
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('.journal-stats summary').click();
  await expect(page.locator('#journal-drawer [name=hp]')).toHaveValue('32');
  await page.locator('#journal-drawer [name=hp]').fill('27');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await expect(page.locator('[data-action=creature-visible]')).toHaveCount(0);
  await page.locator('.journal-stats summary').click();
  await page.locator('#journal-drawer [name=defeated]').check();
  await expect(page.locator('#journal-drawer [name=hp]')).toHaveValue('0');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  const target = await mapPoint(page, 0.48, 0.5);
  await page.keyboard.down('Shift');
  await page.mouse.click(target.x, target.y);
  await page.keyboard.up('Shift');
  await page.locator('[data-tool=ruler]').click();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y);
  await page.mouse.up();
  await dismiss(page);
  await page.locator('[data-action=zoom-in]').click();
  await expect(page.locator('#zoom-label')).toHaveText('120%');
  await page.locator('[data-action=fit]').click();
  await page.locator('[data-action=rotate]').click();
  // A Player opened later receives the edited state immediately.
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('[data-tab=entities]').click();
  await expect(page.locator('[data-entity=creatures][data-id=creature-1]')).toContainText(
    'Bottino',
  );
  await player.screenshot({ path: 'test-results/player.png' });
  expect(errors).toEqual([]);
});

test('native directory handles write pretty JSON + binary PNG and restore after reopening', async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle('Test campaign', { create: true });
    const maps = await directory.getDirectoryHandle('maps', { create: true });
    for (const [phase, suffix] of [
      ['day', 'giorno'],
      ['night', 'notte'],
    ]) {
      const source = await (await fetch(`/assets/demo-${phase}.svg`)).blob();
      const stream = await (
        await maps.getFileHandle(`01_abbazia_${suffix}.svg`, { create: true })
      ).createWritable();
      await stream.write(source);
      await stream.close();
    }
    // Real Chromium directory handles in OPFS exercise the same API as the chooser.
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: async () => directory,
    });
  });
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'Test campaign' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await expect(page.locator('#campaign-name')).toHaveText('Test campaign');
  await page.locator('[data-action=edit-notes]').click();
  await page.locator('#notes-editor').fill('## Segreto\nPorta aperta dopo due anni.');
  await page.locator('[data-action=phase-toggle]').click();
  await chooseTool(page, 'creature');
  let point = await mapPoint(page, 0.52, 0.45);
  await page.mouse.click(point.x, point.y);
  await page.locator('#journal-drawer input[name=name]').fill('Capo Goblin');
  await page.locator('.journal-stats summary').click();
  await page.locator('input[name=maxHp]').fill('24');
  await page.locator('input[name=hp]').fill('19');
  await page.locator('input[name=ac]').fill('14');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  await chooseTool(page, 'door');
  point = await mapPoint(page, 0.45, 0.6);
  await page.mouse.click(point.x, point.y);
  await page.locator('input[name=name]').fill('Passaggio');
  await page.locator('[name=secret]').check();
  await page.locator('[name=discovered]').uncheck();
  await page.getByText('Configurazione della porta', { exact: true }).click();
  await page.locator('textarea[name=requirement]').fill('CD 15');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await page.locator('[data-tool=reveal]').click();
  point = await mapPoint(page, 0.5, 0.65);
  await page.mouse.click(point.x, point.y);
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const saved = await campaignFile(page);
  const active = saved.maps[saved.activeMap];
  expect(active.phase).toBe('night');
  expect(active.creatures[0].hp).toBe(19);
  expect(active.doors[0].requirement).toBe('CD 15');
  expect(active.notes).toContain('due anni');
  const bytes = await page.evaluate(async (path) => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('Test campaign');
    const state = await dir.getDirectoryHandle('state');
    const file = await (await state.getFileHandle(path.split('/')[1])).getFile();
    return [...new Uint8Array(await file.arrayBuffer()).slice(0, 8)];
  }, active.fogFile);
  expect(bytes).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'Test campaign' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  expect((await campaignFile(page)).maps[saved.activeMap]).toEqual(active);
  // Permission / write failures must never produce a false "saved on disk" state.
  await page.evaluate(() => {
    const proto = FileSystemFileHandle.prototype;
    const original = proto.createWritable;
    (window as any).__restoreWritable = () => {
      proto.createWritable = original;
    };
    proto.createWritable = async () => {
      throw new DOMException('Permesso revocato', 'NotAllowedError');
    };
  });
  await page.locator('[data-action=phase-toggle]').click();
  await expect(page.locator('#save-status')).toContainText('Salvataggio non riuscito');
  await page.evaluate(() => (window as any).__restoreWritable());
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  expect((await campaignFile(page)).maps[saved.activeMap].phase).toBe('day');
});

test('export, responsive layout and offline restart of the installed app shell', async ({
  page,
  context,
}) => {
  await ready(page);
  await page.locator('[data-action=campaign-menu]').click();
  const downloaded = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.zip$/);
  await file.saveAs('test-results/campaign.zip');
  await page.setViewportSize({ width: 720, height: 900 });
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 720);
  await page.screenshot({ path: 'test-results/master-small.png', fullPage: true });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#map-select option:checked')).toContainText('abbazia');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  expect(await page.locator('header button[data-action=open]').count()).toBe(1);
  await page.locator('footer [data-action=help]').click();
  await expect(page.getByRole('heading', { name: 'Manuale d’uso' })).toBeVisible();
  await expect(page.locator('.manual')).toContainText('repository esterni');
  await context.setOffline(false);
});

test('empty startup, remembered external source, library selection and map history', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#welcome')).toBeVisible();
  await expect(page.locator('[data-action=save]')).toBeDisabled();
  await page.locator('footer [data-action=help]').click();
  await expect(page.locator('#modal-title')).toHaveText('Manuale d’uso');
  await page.getByRole('button', { name: 'Torniamo al tavolo' }).click();
  await page.screenshot({ path: 'test-results/welcome.png', fullPage: true });
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const source = await root.getDirectoryHandle('Repository esterni', { create: true });
    const blob = await (await fetch('/assets/demo-day.svg')).blob();
    for (const name of ['Campagna del nord', 'Campagna del sud']) {
      const campaign = await source.getDirectoryHandle(name, { create: true });
      const maps = await campaign.getDirectoryHandle('maps', { create: true });
      for (const image of [
        '01_abbazia_giorno.svg',
        '02_cripta_giorno.svg',
        '03_bosco_giorno.svg',
      ]) {
        const stream = await (await maps.getFileHandle(image, { create: true })).createWritable();
        await stream.write(blob);
        await stream.close();
      }
    }
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: async () => source,
    });
  });
  await campaignAction(page, 'open');
  await expect(page.locator('#modal-title')).toHaveText('Scegli la campagna da aprire');
  await expect(page.locator('.library-choice')).toHaveCount(2);
  await page.getByRole('button', { name: /Campagna del nord/ }).click();
  await expect(page.locator('#campaign-name')).toHaveText('Campagna del nord');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await expect(page.locator('#source-label')).toContainText('Repository esterni');
  await page.locator('#map-select').selectOption('02_cripta');
  await page.locator('[data-tool=reveal]').click();
  const p = await mapPoint(page, 0.5, 0.5);
  await page.mouse.click(p.x, p.y);
  await page.locator('#map-select').selectOption('03_bosco');
  await page.locator('#map-select').selectOption('01_abbazia');
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  // Opening the source again reuses its remembered handle and preserves all map histories.
  await campaignAction(page, 'open');
  await page.getByRole('button', { name: /Campagna del nord/ }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.reload();
  await expect(page.locator('#source-label')).toContainText('Repository esterni');
  await campaignAction(page, 'open');
  await expect(page.locator('.library-choice')).toHaveCount(2);
  await page.getByRole('button', { name: /Campagna del sud/ }).click();
  await expect(page.locator('#campaign-name')).toHaveText('Campagna del sud');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.locator('[data-action=map-browser]').click();
  await expect(page.locator('.map-card')).toHaveCount(3);
  await page.locator('#map-search').fill('bosco');
  await page.locator('.map-card:visible').click();
  await expect(page.locator('#map-select')).toHaveValue('03_bosco');
  await expect(page.locator('#map-select option:checked')).toHaveText('Bosco');
});

test('directory-input fallback imports collections without claiming a disk save', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#welcome')).toBeVisible();
  await page.evaluate(async () => {
    Object.defineProperty(window, 'showDirectoryPicker', { configurable: true, value: undefined });
    const blob = await (await fetch('/assets/demo-day.svg')).blob();
    const transfer = new DataTransfer();
    for (const campaign of ['Nord', 'Sud']) {
      const file = new File([blob], '01_sala_giorno.svg', { type: 'image/svg+xml' });
      Object.defineProperty(file, 'webkitRelativePath', {
        value: `Sorgente/${campaign}/maps/01_sala_giorno.svg`,
      });
      transfer.items.add(file);
    }
    const input = document.querySelector<HTMLInputElement>('#folder-input')!;
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('.library-choice')).toHaveCount(2);
  await page.getByRole('button', { name: /Nord/ }).click();
  await expect(page.locator('#campaign-name')).toHaveText('Nord');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('[data-action=campaign-menu]').click();
  await expect(page.locator('.file-warning')).toContainText('backup locale del browser');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-action=export-json]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('campaign.json');
});

test('notebook close arrow hides the inspector and the map button restores it on desktop and mobile', async ({
  page,
}) => {
  await ready(page);
  for (const width of [1440, 700]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.locator('#tab-notes').click();
    await expect(page.locator('#inspector')).toBeVisible();
    const before = (await page.locator('#stage').boundingBox())!.width;
    await page.locator('#inspector [data-action=sidebar]').click();
    await expect(page.locator('#inspector')).toBeHidden();
    if (width === 1440)
      await expect
        .poll(async () => (await page.locator('#stage').boundingBox())!.width)
        .toBeGreaterThan(before);
    await page.locator('#stage [data-action=sidebar]').click();
    await expect(page.locator('#inspector')).toBeVisible();
  }
});
