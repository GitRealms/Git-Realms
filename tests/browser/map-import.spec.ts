import { test, expect, campaignAction, type Page } from './fixtures.ts';

async function create(page: Page, disk = false) {
  await page.goto('/');
  if (!disk) {
    await campaignAction(page, 'guided-demo');
    return;
  }
  await campaignAction(page, 'new-campaign');
  await page.locator('[name=campaignName]').fill('Campagna PNG');
  await page.locator('#choose-campaign-parent').click();
  await page.locator('#create-campaign-submit').click();
  await expect(page.locator('#modal')).not.toBeVisible();
}
async function png(page: Page, width = 800, height = 600, color = '#ff2222') {
  const data = await page.evaluate(
    ({ width, height, color }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    { width, height, color },
  );
  return Buffer.from(data, 'base64');
}
async function cached(page: Page) {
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
    if (session)
      return { campaign: session.campaign, paths: [...session.files.keys()] as string[] };
    const root = await navigator.storage.getDirectory();
    const folder = await (
      await root.getDirectoryHandle('campaigns')
    ).getDirectoryHandle('Campagna PNG');
    const campaign = JSON.parse(
      await (await folder.getFileHandle('campaign.json')).getFile().then((file) => file.text()),
    );
    const paths: string[] = [];
    for (const directory of ['maps', 'state']) {
      const child = await folder.getDirectoryHandle(directory);
      for await (const name of (child as any).keys()) paths.push(`${directory}/${name}`);
    }
    paths.push('campaign.json');
    return { campaign, paths };
  });
}
async function openImport(page: Page) {
  await page.locator('.mapbar [data-action=import-maps]').click();
  await expect(page.locator('[name=mapDay]')).toBeVisible();
}

test('loads PNG day/night into a blank campaign, validates before mutation, preserves old map and writes original bytes to disk', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('campaigns', { create: true });
  });
  await create(page, true);
  const before = await cached(page),
    blank = before.campaign.activeMap;
  await page.locator('[data-action=edit-notes]').click();
  await page.locator('#notes-editor').fill('Appunti del tavolo da conservare');
  await page.locator('[data-action=edit-notes]').click();
  await openImport(page);
  await page.locator('[name=mapTitle]').fill('La fortezza');
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#map-import-error')).toContainText('almeno un’immagine');
  const day = await png(page),
    night = await png(page, 800, 600, '#112233');
  await page
    .locator('[name=mapDay]')
    .setInputFiles({ name: 'fortezza.png', mimeType: 'image/png', buffer: day });
  await page
    .locator('[name=mapNight]')
    .setInputFiles({ name: 'fortezza.png', mimeType: 'image/png', buffer: await png(page, 500) });
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#map-import-error')).toContainText('stesse dimensioni');
  expect(Object.keys((await cached(page)).campaign.maps)).toEqual([blank]);
  await page
    .locator('[name=mapNight]')
    .setInputFiles({ name: 'fortezza.png', mimeType: 'image/png', buffer: night });
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#map-select option:checked')).toHaveText('La fortezza');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const after = await cached(page),
    imported = after.campaign.maps[after.campaign.activeMap];
  expect(Object.keys(after.campaign.maps)).toHaveLength(2);
  expect(imported.phase).toBe('day');
  expect(after.campaign.maps[blank].notes).toBe('Appunti del tavolo da conservare');
  expect(after.paths).toEqual(expect.arrayContaining(Object.values(imported.sources)));
  const disk = await page.evaluate(async () => {
    const folder = await (
      await (await navigator.storage.getDirectory()).getDirectoryHandle('campaigns')
    ).getDirectoryHandle('Campagna PNG');
    const campaign = JSON.parse(
      await (await (await folder.getFileHandle('campaign.json')).getFile()).text(),
    );
    const map = campaign.maps[campaign.activeMap],
      files: Record<string, number[]> = {};
    const maps = await folder.getDirectoryHandle('maps');
    for (const phase of ['day', 'night'])
      files[phase] = [
        ...new Uint8Array(
          await (
            await (await maps.getFileHandle(map.sources[phase].split('/')[1])).getFile()
          ).arrayBuffer(),
        ),
      ];
    return { campaign, files };
  });
  expect(Buffer.from(disk.files.day)).toEqual(day);
  expect(Buffer.from(disk.files.night)).toEqual(night);
  await page.locator('#map-select').selectOption(blank);
  await expect(page.locator('#notes-preview')).toContainText('Appunti del tavolo da conservare');
  await page.locator('#map-select').selectOption(after.campaign.activeMap);
  await page.reload();
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'Campagna PNG' }).click();
  await expect(page.locator('#map-select option:checked')).toHaveText('La fortezza');
  await expect(page.locator('[data-action=phase-toggle]')).toBeEnabled();
});

test('day and night are independently optional, English UI works, repeat imports never overwrite earlier maps', async ({
  page,
}) => {
  await create(page);
  await page.locator('#language-select').selectOption('en');
  await openImport(page);
  await expect(page.locator('#modal')).toContainText('Night (optional)');
  await page
    .locator('[name=mapNight]')
    .setInputFiles({ name: 'moon_night.png', mimeType: 'image/png', buffer: await png(page) });
  await expect(page.locator('[name=mapTitle]')).toHaveValue('Moon');
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('[data-action=phase-toggle]')).toBeDisabled();
  await expect(page.locator('[data-action=phase-toggle]')).toHaveAttribute('aria-checked', 'true');
  const first = await cached(page),
    nightId = first.campaign.activeMap;
  expect(first.campaign.maps[nightId].sources.day).toBeUndefined();
  await page.locator('[data-action=map-browser]').click();
  await page.locator('#modal [data-action=import-maps]').click();
  await page
    .locator('[name=mapDay]')
    .setInputFiles({ name: 'moon_day.png', mimeType: 'image/png', buffer: await png(page) });
  await page.locator('#modal button[type=submit]').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('[data-action=phase-toggle]')).toBeDisabled();
  const second = await cached(page);
  expect(Object.keys(second.campaign.maps)).toHaveLength(3);
  expect(second.campaign.maps[nightId]).toEqual(first.campaign.maps[nightId]);
  expect(second.campaign.maps[second.campaign.activeMap].sources.night).toBeUndefined();
});

test('Player popup finishes loading behind the black curtain and Show TV reveals the blank table', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).getScreenDetails = undefined;
  });
  await create(page);
  const popup = page.waitForEvent('popup');
  await page.locator('[data-action=player]').click();
  const player = await popup;
  await expect(player.locator('.map-base-image')).toHaveCount(1);
  await expect(player.locator('#curtain')).toBeVisible();
  await expect(player.locator('#curtain')).toHaveText('');
  await expect(page.locator('[data-action=curtain]')).toHaveText('Riapri TV');
  const black = await player.locator('#stage').screenshot();
  await page.locator('[data-action=curtain]').click();
  await expect(player.locator('#curtain')).toBeHidden();
  await expect
    .poll(async () => (await player.locator('#stage').screenshot()).equals(black))
    .toBe(false);
  await page.locator('[data-action=curtain]').click();
  await expect(player.locator('#curtain')).toBeVisible();
  await expect(player.locator('#curtain')).toHaveText('');
  await player.reload();
  await expect(player.locator('.map-base-image')).toHaveCount(1);
  await expect(player.locator('#curtain')).toBeVisible();
  await expect(player.locator('#curtain')).toHaveText('');
});
