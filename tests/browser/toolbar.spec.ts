import { test, expect, campaignAction } from './fixtures.ts';

async function importLegacyCreatures(page: import('@playwright/test').Page) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-beast-action=import]').click();
  await (await chooser).setFiles('src/data/bestiary-srd51.json');
}

test('one compact map toolbar has action tooltips, a map count and a synchronized accessible day-night toggle', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await expect(page.locator('#map-count')).toHaveText('1');
  await expect(page.locator('#map-title, #map-caption, .map-heading, .master-badge')).toHaveCount(
    0,
  );
  await expect(page.locator('[data-action=media]')).toHaveCount(1);
  await expect(page.locator('.rail [data-action=media]')).toBeVisible();
  for (const action of [
    'import-maps',
    'map-browser',
    'undo',
    'redo',
    'player-lock',
    'player-send',
    'curtain',
  ]) {
    const button = page.locator(`.mapbar [data-action=${action}]`);
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute('title', /\S/);
    await expect(button).toHaveAttribute('aria-label', /\S/);
  }
  const player = await context.newPage();
  await player.addInitScript(() => {
    const channel = new BroadcastChannel('gitrealms-table-v1');
    channel.onmessage = ({ data }) => {
      if (data.state) (window as any).toolbarState = data.state;
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  const toggle = page.getByRole('switch', { name: 'Modalità notte' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(toggle).toHaveAttribute('title', 'Passa alla notte');
  await expect(toggle.locator('svg')).toHaveCount(1);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(toggle).toHaveAttribute('title', 'Passa al giorno');
  await expect.poll(() => player.evaluate(() => (window as any).toolbarState?.phase)).toBe('night');
  await page.locator('[data-action=undo]').click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => player.evaluate(() => (window as any).toolbarState?.phase)).toBe('day');
  await page.locator('[data-action=redo]').click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.locator('#language-select').selectOption('en');
  await expect(page.getByRole('switch', { name: 'Night mode' })).toHaveAttribute(
    'title',
    'Switch to day',
  );
  await campaignAction(page, 'new-campaign');
  const cancel = page.locator('#modal').getByRole('button', { name: 'Cancel', exact: true });
  await cancel.hover();
  await expect(cancel).toHaveAttribute('title', 'Cancel');
  await cancel.click();
  await page.mouse.move(2, 2);
  await page.screenshot({ path: 'test-results/master-compact-toolbar.png' });
});

test('creation tools live below media in the rail, separate pin and area menus and support keyboard dismissal', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await expect(page.locator('#stage .map-tools')).toHaveCount(0);
  const toolbar = page.locator('.rail .map-tools');
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator('[data-tool]')).toHaveCount(4);
  const media = (await page.locator('.rail [data-action=media]').boundingBox())!;
  expect((await toolbar.boundingBox())!.y).toBeGreaterThan(media.y + media.height);
  const plus = page.locator('#create-element');
  await plus.click();
  const menu = page.locator('#create-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('button')).toHaveText([
    'NPCN',
    'CreaturaB',
    'PortaD',
    'TesoroL',
    'PericoloT',
    'InfoP',
  ]);
  const npcIcon = await menu.locator('[data-tool=creature] svg').innerHTML();
  expect(await menu.locator('[data-tool=monster] svg').innerHTML()).not.toBe(npcIcon);
  for (const item of await menu.locator('button').all())
    await expect(item).toHaveAttribute('title', /\S/);
  await page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(plus).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[data-tool=creature]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).not.toBeVisible();
  await expect(plus).toHaveAttribute('title', 'Aggiungi pin · Porta');
  await expect(page.locator('#contextbar')).toContainText('Crea una porta');
  await expect(page.locator('#stage canvas')).toBeFocused();
  await page.keyboard.press('v');
  await expect(toolbar.locator('[data-tool=select]')).toHaveAttribute('aria-pressed', 'true');
  await plus.click();
  await page.locator('#create-menu [data-tool=pin]').click();
  await expect(page.locator('#contextbar')).toContainText('Info');
  await page.locator('#language-select').selectOption('en');
  await plus.click();
  await expect(menu.locator('[data-tool=monster]')).toContainText('Creature');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 720 });
  await plus.click();
  const rect = (await menu.boundingBox())!;
  expect(rect.x).toBeGreaterThanOrEqual(0);
  expect(rect.x + rect.width).toBeLessThanOrEqual(1280);
  expect(rect.y + rect.height).toBeLessThanOrEqual(720);
});

test('campaign and bestiary menus separate import, management and placement; library survives reload outside a campaign', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#bestiary-actions-trigger').click();
  await expect(page.locator('#bestiary-actions [role=menuitem]')).toHaveText([
    'Carica',
    'Creature',
    'Catalogo oggetti',
    'Incantesimi',
    'Divinità',
  ]);
  await page.locator('#bestiary-actions [data-action=item-catalog]').click();
  await expect(page.locator('#bestiary-title')).toHaveText('Catalogo oggetti');
  await page.locator('[data-beast-action=load]').click();
  await expect(page.locator('#bestiary-dialog')).toBeVisible();
  await expect(page.locator('#bestiary-title')).toHaveText('Carica database');
  await expect(page.getByRole('button', { name: 'Scarica database completo' })).toBeVisible();
  await importLegacyCreatures(page);
  await expect(page.locator('#bestiary-dialog strong')).toHaveText('35');
  await importLegacyCreatures(page);
  await expect(page.locator('#bestiary-dialog')).toHaveAttribute('aria-busy', 'false');

  await page.locator('[data-beast-action=close]').first().click();
  await page.reload();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('#bestiary-actions [data-action=bestiary]').click();
  await expect(page.locator('[data-beast-row]')).toHaveCount(35);
  const portraits = page.locator('[data-beast-row] .catalog-portrait');
  const first = (await portraits.nth(0).boundingBox())!;
  const second = (await portraits.nth(1).boundingBox())!;
  expect(first.x).toBeCloseTo(second.x, 0);
  await expect(page.locator('[data-beast-row=srd51-bullywug] small')).toHaveCSS(
    'white-space',
    'normal',
  );

  await page.locator('[data-beast-row=srd51-zombie]').click();
  await expect(page.locator('[data-beast-action=place]')).toHaveCount(0);
  await expect(page.locator('#beast-preview img')).toBeVisible();
  await page.locator('[data-beast-action=edit]').click();
  await page.locator('#beast-form [name=name]').fill('Zombie delle paludi');
  await page.locator('#beast-form button[type=submit]').click();
  await expect(page.locator('[data-beast-row=srd51-zombie]')).toContainText('Zombie delle paludi');
  await page.locator('[data-beast-row=srd51-pixie]').click();
  await page.locator('[data-beast-action=edit]').click();
  await page.locator('[data-beast-action=delete]').click();
  await expect(page.locator('[data-beast-row]')).toHaveCount(34);
  await page.locator('[data-beast-action=close]').first().click();
  await page.locator('#campaign-actions-trigger').click();
  await expect(page.locator('#campaign-actions [role=menuitem]')).toHaveText([
    'Nuova',
    'Guidata',
    'Contesto',
    'Carica',
    'SalvaCtrl/⌘ S',
  ]);
  await page.keyboard.press('Escape');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#create-element').click();
  await page.locator('#create-menu [data-tool=monster]').click();
  await expect(page.locator('#bestiary-title')).toHaveText('Aggiungi creatura');
  await expect(page.locator('[data-beast-row]')).toHaveCount(34);
  await expect(
    page.locator(
      '[data-beast-action=import], [data-beast-action=starter], [data-beast-action=new]',
    ),
  ).toHaveCount(0);
  const player = await page.context().newPage();
  await player.goto('/?view=player');
  await expect(player.locator('.map-base-image')).toBeVisible();
  await page.locator('#beast-search').fill('Zombie');
  await page.locator('[data-beast-row=srd51-zombie]').click();
  const privateNotes = await page.locator('.catalog-reference-notes p').textContent();
  expect(privateNotes?.trim()).toBeTruthy();
  await page.getByRole('button', { name: 'Mostra scheda ai giocatori' }).click();
  await page
    .getByRole('textbox', { name: 'Nome mostrato ai giocatori' })
    .fill('Figura nella nebbia');
  await page.getByRole('checkbox', { name: 'Caratteristiche' }).check();
  await page.getByRole('button', { name: 'Mostra sulla TV', exact: true }).click();
  const handout = player.locator('#player-handout');
  await expect(handout.getByRole('heading', { name: 'Figura nella nebbia' })).toBeVisible();
  await expect(handout.getByText('PF massimi')).toBeVisible();
  await expect(handout.locator('article p')).toHaveCount(0);
  await expect(handout).not.toContainText('Zombie delle paludi');
  await page.getByRole('button', { name: 'Torna ai risultati' }).click();
  await expect(page.locator('#beast-search')).toHaveValue('Zombie');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi scheda sulla TV' }).click();
  await expect(handout).toBeHidden();
  await page.locator('[data-beast-row=srd51-zombie]').click();
  await page.locator('[data-beast-action=place]').click();
  await expect(page.locator('#bestiary-dialog')).not.toBeVisible();
  const rect = (await page.locator('#stage canvas').boundingBox())!;
  await page.mouse.click(rect.x + rect.width * 0.55, rect.y + rect.height * 0.55);
  await expect(page.locator('#journal-drawer [name=name]')).toHaveValue('Zombie delle paludi');
  await expect(page.locator('#journal-drawer [name=kind]')).toHaveCount(0);
  await expect(page.locator('#journal-binding')).toHaveCount(0);
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
});

test('top-level dropdown rows share icon and text alignment, and each menu sits below its trigger', async ({
  page,
}) => {
  await page.goto('/');
  for (const id of ['campaign-actions', 'bestiary-actions']) {
    await page.locator(`#${id}-trigger`).click();
    const trigger = (await page.locator(`#${id}-trigger`).boundingBox())!;
    const menu = (await page.locator(`#${id}`).boundingBox())!;
    expect(Math.abs(menu.x - trigger.x)).toBeLessThan(1);
    expect(Math.abs(menu.y - trigger.y - trigger.height - 6)).toBeLessThan(1);
    const positions = await page.locator(`#${id} .creation-item`).evaluateAll((items) =>
      items.map((item) => ({
        icon: item.querySelector('svg')!.getBoundingClientRect().x,
        text: item.querySelector('.menu-label')!.getBoundingClientRect().x,
      })),
    );
    for (const position of positions) {
      expect(Math.abs(position.icon - positions[0].icon)).toBeLessThan(1);
      expect(Math.abs(position.text - positions[0].text)).toBeLessThan(1);
    }
    await page.keyboard.press('Escape');
  }
});

test('add creature offers bestiary choice or an independent map-only creature without adding a personal template', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#create-element').click();
  await page.locator('#create-menu [data-tool=monster]').click();
  await expect(page.locator('#bestiary-title')).toHaveText('Aggiungi creatura');
  await expect(page.locator('[data-beast-action=custom]')).toBeVisible();
  await expect(page.locator('[data-beast-row]')).toHaveCount(0);
  await page.locator('[data-beast-action=custom]').click();
  await expect(page.locator('#bestiary-dialog')).not.toBeVisible();
  const rect = (await page.locator('#stage canvas').boundingBox())!;
  await page.mouse.click(rect.x + rect.width * 0.6, rect.y + rect.height * 0.6);
  await expect(page.locator('#journal-name')).toHaveText('Nuovo mostro');
  await page.locator('#journal-drawer [name=name]').fill('Guardiano inventato');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('#bestiary-actions [data-action=bestiary]').click();
  await expect(page.locator('#bestiary-title')).toHaveText('Gestisci creature');
  await expect(page.locator('[data-beast-row]')).toHaveCount(0);
  await expect(page.locator('[data-beast-action=new]')).toBeVisible();
  await expect(page.locator('[data-beast-action=place], [data-beast-action=custom]')).toHaveCount(
    0,
  );
});

test('map clipboard preserves entity geometry and undo; Delete stays disabled during fog and text editing', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#create-area').click();
  await page.locator('#create-area-menu [data-tool=spell]').click();
  const rect = (await page.locator('#stage canvas').boundingBox())!;
  const x = rect.x + rect.width * 0.55,
    y = rect.y + rect.height * 0.55;
  await page.mouse.click(x, y);
  await page.locator('#dialog-form [name=radius]').fill('8');
  await page.locator('#dialog-form button[type=submit]').click();
  await page.locator('[data-tool=select]').click();
  await page.mouse.click(x, y);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  const snapshot = async () => {
    await page.keyboard.press('ControlOrMeta+s');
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
  };
  let scene = await snapshot();
  expect(scene.spells).toHaveLength(2);
  expect(scene.spells[0].id).not.toBe(scene.spells[1].id);
  expect(scene.spells[1].radius).toBe(8);
  await page.locator('[data-tool=cover]').click();
  await page.keyboard.press('Delete');
  expect((await snapshot()).spells).toHaveLength(2);
  await page.locator('[data-tool=select]').click();
  await page.locator('#stage canvas').focus();
  await page.keyboard.press('Delete');
  expect((await snapshot()).spells).toHaveLength(1);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await snapshot()).spells).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+z');
  scene = await snapshot();
  expect(scene.spells).toHaveLength(1);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect((await snapshot()).spells).toHaveLength(2);
  await page.locator('[data-action=edit-notes]').click();
  await page.locator('#notes-editor').fill('Appunti protetti');
  await page.keyboard.press('Delete');
  await expect(page.locator('#notes-editor')).toHaveValue('Appunti protetti');
});

test('personal library distinguishes collections, exports provenance and rejects conflicting collection IDs atomically', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('#bestiary-actions [data-action=load-bestiary]').click();
  await importLegacyCreatures(page);
  await expect(page.locator('#bestiary-dialog strong')).toHaveText('35');
  const beast = {
    id: 'test-zombie',
    name: 'Zombie',
    englishName: 'Zombie',
    category: 'undead',
    cr: '1/4',
    ac: 8,
    hp: 22,
    description: 'Synthetic test fixture',
    notes: '',
    source: 'Test fixture',
    incomplete: false,
  };
  const pack = {
    format: 'gitrealms-bestiary',
    version: 1,
    name: 'Test',
    attribution: 'Test attribution',
    collection: { id: 'test-2024', name: 'Test 2024', edition: '2024', version: '1.0.0' },
    entries: [beast, { ...beast, id: 'draft-zombie', incomplete: true }],
  };
  const upload = async (value: unknown) => {
    const chooser = page.waitForEvent('filechooser');
    await page.locator('[data-beast-action=import]').click();
    await (
      await chooser
    ).setFiles({
      name: 'collection.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(value)),
    });
  };
  await upload(pack);
  await expect(page.locator('#bestiary-dialog strong')).toHaveText('37');
  // Even earlier requests in this batch must roll back if a later record conflicts.
  await upload({
    ...pack,
    collection: { ...pack.collection, id: 'conflicting' },
    entries: [{ ...beast, id: 'must-rollback' }, beast],
  });
  await expect(page.locator('#toast')).toContainText('Un’altra collection usa già questo ID');
  await page.locator('[data-beast-action=library]').click();
  await expect(page.locator('[data-beast-row]')).toHaveCount(36);
  await page.locator('#beast-collection').selectOption('test-2024');
  await expect(page.locator('[data-beast-row]')).toHaveCount(1);
  const incomplete = page.getByRole('checkbox', { name: 'Mostra voci da completare' });
  await expect(page.locator('[data-beast-row=draft-zombie]')).toHaveCount(0);
  await incomplete.check();
  await expect(page.locator('[data-beast-row=draft-zombie]')).toBeVisible();
  await incomplete.uncheck();
  await page.locator('[data-beast-row=test-zombie]').click();
  await expect(page.locator('#beast-preview')).toContainText('Test 2024');
  await page.locator('[data-beast-action=results]').click();
  const download = page.waitForEvent('download');
  await page.locator('[data-beast-action=export]').click();
  const saved = await download;
  const path = await saved.path();
  const { readFile } = await import('node:fs/promises');
  const exported = JSON.parse(await readFile(path!, 'utf8'));
  expect(exported.entries).toHaveLength(37);
  expect(exported.entries.find((entry: any) => entry.id === 'test-zombie').collection.id).toBe(
    'test-2024',
  );
  expect(exported.entries.some((entry: any) => entry.id === 'must-rollback')).toBe(false);
  await page.locator('[data-beast-action=new]').click();
  await page.locator('#beast-form [name=name]').fill('Creatura personale');
  await page.locator('#beast-form [name=cr]').fill('1');
  await page.locator('#beast-form [name=ac]').fill('12');
  await page.locator('#beast-form [name=hp]').fill('20');
  await page.locator('#beast-avatar').setInputFiles('public/assets/icon-192.png');

  await page.locator('#beast-form button[type=submit]').click();
  await expect(page.locator('#beast-collection')).toHaveValue('@personal');
  await expect(page.locator('[data-beast-row]')).toContainText('Creatura personale');
  await page.locator('[data-beast-row]').click();
  await expect(page.locator('#beast-preview img')).toHaveJSProperty('naturalWidth', 192);

  await page.locator('[data-beast-action=close]').first().click();
  await page.reload();
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#create-element').click();
  await page.locator('#create-menu [data-tool=monster]').click();
  await page.locator('#beast-collection').selectOption('test-2024');
  await expect(page.locator('[data-beast-row=test-zombie]')).toBeVisible();
  await expect(page.locator('[data-beast-row=draft-zombie]')).toHaveCount(0);
  await page.locator('#beast-collection').selectOption('DND-2014-Starter');
  await expect(page.locator('[data-beast-row]')).toHaveCount(35);
  await page.locator('#beast-search').fill('Zombie');
  await expect(page.locator('[data-beast-row]')).toHaveCount(1);
  await page.locator('[data-beast-row=srd51-zombie]').click();
  await expect(page.locator('#beast-preview')).toContainText('D&D 2014');
});
