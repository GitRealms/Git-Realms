import { test, expect, campaignAction, type Page } from './fixtures.ts';

async function wizard(page: Page) {
  await campaignAction(page, 'new-campaign');
  await expect(page.locator('#create-campaign-submit')).toBeVisible();
}
async function createLocal(page: Page, name: string) {
  // New campaigns are disk-first. The explicit guided demo remains the
  // browser-backed fixture used by offline/export flows.
  await campaignAction(page, 'guided-demo');
  await campaignAction(page, 'context');
  await page.locator('#context-campaign-name').fill(name);
  await page.locator('[data-action=save-context]').click();
  await campaignAction(page, 'save');
  await expect(page.locator('#campaign-name')).toHaveText(name);
}
async function menu(page: Page, action: string) {
  await page.locator('[data-action=campaign-menu]').click();
  await page.locator(`#modal [data-action=${action}]`).click();
}
async function state(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('gitrealms-local');
      r.onsuccess = () => resolve(r.result);
    });
    const result = await new Promise<any>((resolve) => {
      const r = db.transaction('session').objectStore('session').get('current');
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    return result.campaign;
  });
}

test('English UI and manual persist, Player follows language, authored content survives switches and browser campaigns reopen', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#language-select').selectOption('en');
  await expect(page.locator('.header-actions [data-action=new-campaign]')).toHaveText('New');
  await expect(page.locator('#campaign-name')).toHaveText('No campaign connected');
  await page.locator('[data-action=help]').first().click();
  await expect(page.locator('#modal')).toContainText('Create or connect a campaign');
  await page.locator('[data-action=close-modal]').first().click();
  await createLocal(page, 'Nuova campagna');
  await expect(page.locator('#save-status')).toContainText('Local browser backup');
  await expect(page.locator('#map-select option:checked')).toHaveText('Blank map');
  const first = await state(page);
  expect(first.curtain).toBe(true);
  expect(first.maps[first.activeMap].grid.visible).toBe(true);
  expect(first.maps[first.activeMap].fogInitialized).toBe(true);
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('html')).toHaveAttribute('lang', 'en');
  await expect(player.locator('#curtain')).toHaveText('');
  await page.locator('[data-tab=notes]').click();
  await page.locator('[data-action=edit-notes]').click();
  await page.locator('#notes-editor').fill('Nuova campagna\n\nMappe\n\nPorta');
  await page.locator('[data-action=edit-notes]').click();
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Local browser backup');
  await page.locator('#language-select').selectOption('it');
  await expect(page.locator('#notes-preview')).toContainText('Nuova campagna');
  await expect(page.locator('#campaign-name')).toHaveText('Nuova campagna');
  await expect(page.locator('#map-select option:checked')).toHaveText('Blank map');
  await expect(player.locator('html')).toHaveAttribute('lang', 'it');
  await page.locator('#language-select').selectOption('en');
  await createLocal(page, 'Mappe');
  await menu(page, 'local-campaigns');
  await page.locator('[data-local-campaign]').filter({ hasText: 'Nuova campagna' }).click();
  await expect(page.locator('#campaign-name')).toHaveText('Nuova campagna');
  await expect(page.locator('#notes-preview')).toContainText('Porta');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#campaign-name')).toHaveText('Nessuna campagna collegata');
  await menu(page, 'local-campaigns');
  await page.locator('[data-local-campaign]').filter({ hasText: 'Nuova campagna' }).click();
  await expect(page.locator('#campaign-name')).toHaveText('Nuova campagna');
  await expect(page.locator('#notes-preview')).toContainText('Nuova campagna');
  await page.locator('[data-action=help]').first().click();
  await page.locator('#language-select').evaluate((node: HTMLSelectElement) => {
    node.value = 'it';
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('#modal')).toContainText('Crea o collega una campagna');
  await page.locator('#language-select').evaluate((node: HTMLSelectElement) => {
    node.value = 'en';
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('#modal [data-action=close-modal]').first().click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#campaign-name')).toHaveText('Nessuna campagna collegata');
  await menu(page, 'local-campaigns');
  await page.locator('[data-local-campaign]').filter({ hasText: 'Nuova campagna' }).click();
  await expect(page.locator('#save-status')).toContainText('Local browser backup');
  await expect(page.locator('#campaign-name')).toHaveText('Nuova campagna');
  await page.locator('[data-action=help]').first().click();
  await expect(page.locator('#modal')).toContainText('Create or connect a campaign');
  await context.setOffline(false);
});

test('campaign context stores multiple sessions and a separate DM diary', async ({ page }) => {
  await page.goto('/');
  await createLocal(page, 'Sessioni e diario');
  await page.locator('[data-action=campaign-menu]').click();
  await page.locator('#modal [data-action=context]').click();
  await page.locator('[data-action=new-session]').click();
  await page.locator('#new-session-title').fill('Arrivo a Daggerford');
  await page.locator('#new-session-place').fill('daggerford:porta');
  await page.locator('#new-session-notes').fill('Il gruppo entra in città.');
  await page.locator('[data-action=create-session]').click();
  await expect(page.locator('#modal')).toContainText('Arrivo a Daggerford');
  await page.locator('[data-action=close-modal]').first().click();
  await page.locator('[data-action=journal]').first().click();
  await page.locator('[data-journal-action=dm-diary]').click();
  await page.locator('#dm-journal').fill('Decisioni private del Master.');
  await page.locator('[data-action=save-dm-journal]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  const saved = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('gitrealms-local');
      request.onsuccess = () => resolve(request.result);
    });
    const value = await new Promise<any>((resolve) => {
      const request = database.transaction('session').objectStore('session').get('current');
      request.onsuccess = () => resolve(request.result.campaign);
    });
    database.close();
    return value;
  });
  expect(saved.sessions).toHaveLength(1);
  expect(saved.sessions[0].title).toBe('Arrivo a Daggerford');
  expect(saved.activeSessionId).toBe(saved.sessions[0].id);
  expect(saved.dmJournal).toBe('Decisioni private del Master.');
});

test('new campaign writes complete folder, imports day/night and rejects collisions without touching the old campaign', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('campaigns', { create: true });
  });
  await page.goto('/');
  await wizard(page);
  await page.locator('[name=campaignName]').fill('La cripta');
  await page.locator('[name=mapMode][value=images]').check();
  const image = (size: number) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="600"><rect width="100%" height="100%" fill="green"/></svg>`,
    );
  await page.locator('#campaign-map-files').setInputFiles([
    { name: 'cripta_day.svg', mimeType: 'image/svg+xml', buffer: image(900) },
    { name: 'cripta_night.svg', mimeType: 'image/svg+xml', buffer: image(800) },
  ]);
  await page.locator('#choose-campaign-parent').click();
  await page.locator('#create-campaign-submit').click();
  await expect(page.locator('#campaign-create-error')).toContainText('stesse dimensioni');
  expect(
    await page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('campaigns');
      const names = [];
      for await (const name of (root as any).keys()) names.push(name);
      return names;
    }),
  ).toEqual([]);
  await page.locator('#campaign-map-files').setInputFiles([
    { name: 'cripta_day.svg', mimeType: 'image/svg+xml', buffer: image(900) },
    { name: 'cripta_night.svg', mimeType: 'image/svg+xml', buffer: image(900) },
  ]);
  await page.locator('#create-campaign-submit').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const readDisk = () =>
    page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('campaigns');
      const folder = await root.getDirectoryHandle('La cripta');
      const json = await (await folder.getFileHandle('campaign.json')).getFile();
      const text = await json.text();
      const campaign = JSON.parse(text);
      const map = campaign.maps[campaign.activeMap];
      const fog = await (
        await (await folder.getDirectoryHandle('state')).getFileHandle(map.fogFile.split('/')[1])
      ).getFile();
      const dirs = [];
      for await (const name of (folder as any).keys()) dirs.push(name);
      return { text, campaign, fogSize: fog.size, dirs: dirs.sort() };
    });
  const before = await readDisk();
  expect(before.dirs).toEqual(['campaign.json', 'effects', 'handouts', 'maps', 'state']);
  expect(before.fogSize).toBeGreaterThan(0);
  expect(Object.keys(before.campaign.maps)).toHaveLength(1);
  const map = before.campaign.maps[before.campaign.activeMap];
  expect(map.sources).toEqual({ day: 'maps/cripta_day.svg', night: 'maps/cripta_night.svg' });
  await wizard(page);
  await page.locator('[name=campaignName]').fill('La cripta');
  await page.locator('#choose-campaign-parent').click();
  await page.locator('#create-campaign-submit').click();
  await expect(page.locator('#campaign-create-error')).toContainText('Esiste già');
  expect((await readDisk()).text).toBe(before.text);
  await page.locator('[data-action=close-modal]').first().click();
  await page.reload();
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'La cripta' }).click();
  await expect(page.locator('#campaign-name')).toHaveText('La cripta');
});

test('blank campaign works without folder API and ZIP contains initial map, state and metadata', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = undefined;
  });
  await page.goto('/');
  await createLocal(page, 'Tavolo fisico');
  const campaign = await state(page),
    map = campaign.maps[campaign.activeMap];
  expect(map.grid.pixels).toBe(60);
  expect(map.grid.visible).toBe(true);
  const download = page.waitForEvent('download');
  await page.locator('[data-action=campaign-menu]').click();
  await page.locator('[data-action=export]').click();
  const zip = await download;
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile((await zip.path())!);
  expect(bytes.includes(Buffer.from('maps/01_tavolo_vuoto.svg'))).toBe(true);
  expect(bytes.includes(Buffer.from('campaign.json'))).toBe(true);
  expect(bytes.includes(Buffer.from(map.fogFile))).toBe(true);
});

test('creates a revealed blank table directly in an empty Git repository while preserving README', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = async () => {
      const folder = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle('new-repo', { create: true });
      await folder.getDirectoryHandle('.git', { create: true });
      const file = await folder.getFileHandle('README.md', { create: true });
      const stream = await file.createWritable();
      await stream.write('# My campaign repository');
      await stream.close();
      return folder;
    };
  });
  await page.goto('/');
  await wizard(page);
  await page.locator('[name=campaignName]').fill('La città perduta');
  await page.locator('[name=columns]').fill('12');
  await page.locator('[name=rows]').fill('8');
  await page.locator('[name=meters]').fill('2');
  await page.locator('[name=curtain]').uncheck();
  await page.locator('#choose-campaign-parent').click();
  await page.locator('[name=useSelectedFolder]').check();
  await page.locator('#create-campaign-submit').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const disk = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('new-repo');
    const json = JSON.parse(
      await (await (await folder.getFileHandle('campaign.json')).getFile()).text(),
    );
    const map = json.maps[json.activeMap];
    const fog = await (
      await (await folder.getDirectoryHandle('state')).getFileHandle(map.fogFile.split('/')[1])
    ).getFile();
    const bitmap = await createImageBitmap(fog);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const alpha = ctx.getImageData(100, 100, 1, 1).data[3];
    bitmap.close();
    return {
      readme: await (await (await folder.getFileHandle('README.md')).getFile()).text(),
      git: (await folder.getDirectoryHandle('.git')).name,
      json,
      alpha,
      size: [canvas.width, canvas.height],
    };
  });
  expect(disk.readme).toBe('# My campaign repository');
  expect(disk.git).toBe('.git');
  expect(disk.json.name).toBe('La città perduta');
  expect(disk.json.curtain).toBe(false);
  expect(disk.json.maps[disk.json.activeMap].grid.meters).toBe(2);
  expect(disk.size).toEqual([720, 480]);
  expect(disk.alpha).toBe(0);
});
