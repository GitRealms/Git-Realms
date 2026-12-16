import { test, expect, campaignAction, chooseTool, type Page } from './fixtures.ts';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
}
async function snapshot(page: Page) {
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('gitrealms-local');
      request.onsuccess = () => resolve(request.result);
    });
    const value = await new Promise<any>((resolve) => {
      const request = db.transaction('session').objectStore('session').get('current');
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return value.campaign;
  });
}

test('dialog padding, content, backdrop and Escape keep drafts intact; explicit X discards', async ({
  page,
}) => {
  await ready(page);
  await campaignAction(page, 'new-campaign');
  const modal = page.locator('#modal');
  const name = modal.locator('input[name=campaignName]');
  await name.fill('Bozza da conservare');
  await modal.locator('h2').click();
  await modal.dispatchEvent('click'); // Padding targets the dialog, not the inner form.
  await page.mouse.click(2, 2); // Native backdrop.
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  await expect(name).toHaveValue('Bozza da conservare');
  await modal.locator('[data-action=close-modal]').first().click();
  await expect(modal).not.toBeVisible();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=bestiary]').click();
  await page.locator('[data-beast-action=new]').click();
  await page.locator('#beast-form [name=name]').fill('Bozza bestiario');
  await page.locator('#bestiary-dialog h2').click();
  await page.mouse.click(2, 2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#beast-form [name=name]')).toHaveValue('Bozza bestiario');
  await page.locator('#bestiary-dialog [data-beast-action=close]').first().click();
  await expect(page.locator('#bestiary-dialog')).not.toBeVisible();
});

test('treasure is a private chest pin created directly, with one undoable save and no trap area', async ({
  page,
  context,
}) => {
  await ready(page);
  const before = await snapshot(page);
  const player = await context.newPage();
  await player.addInitScript(() => {
    new BroadcastChannel('gitrealms-table-v1').onmessage = ({ data }) => {
      if (data.state) (window as any).state = data.state;
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await chooseTool(page, 'treasure');
  const canvas = (await page.locator('#stage canvas').boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width * 0.4, canvas.y + canvas.height * 0.5);
  await expect(page.locator('#journal-drawer')).toBeVisible();
  await page.locator('#journal-drawer [name=name]').fill('Scrigno segreto');
  await page.locator('#journal-drawer [name=description]').fill('Tre rubini e una chiave');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  const saved = await snapshot(page);
  const map = saved.maps[saved.activeMap];
  const chest = map.markers.find((m: any) => m.name === 'Scrigno segreto');
  expect(chest.kind).toBe('treasure');
  expect(chest.details).toEqual({});
  expect(map.markers.length).toBe(before.maps[before.activeMap].markers.length + 1);
  expect(JSON.stringify(await player.evaluate(() => (window as any).state))).not.toMatch(
    /Scrigno segreto|rubini/,
  );
  await page.locator('[data-action=undo]').click();
  expect((await snapshot(page)).maps[saved.activeMap].markers).toHaveLength(map.markers.length - 1);
  await page.locator('[data-action=redo]').click();
  expect((await snapshot(page)).maps[saved.activeMap].markers).toHaveLength(map.markers.length);
});

test('NPC portrait sharing is opt-in and saved, stripped of private data, hidden by fog and revoked on uncheck', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.addInitScript(() => {
    new BroadcastChannel('gitrealms-table-v1').onmessage = ({ data }) => {
      if (data.state) (window as any).state = data.state;
      if (data.portraits) (window as any).portraits = Object.keys(data.portraits);
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('#journal-drawer [name=name]').fill('Nome privato');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-journal-action=portrait-upload]').click();
  await (
    await chooser
  ).setFiles({
    name: 'portrait.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#ff00ff"/></svg>',
    ),
  });
  await expect(page.locator('.journal-portrait img')).toBeVisible();
  await page.locator('[name=showOnMap]').check();
  expect(await player.evaluate(() => (window as any).state.creatures)).toEqual([]);
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await expect.poll(() => player.evaluate(() => (window as any).state.creatures.length)).toBe(1);
  const state = await player.evaluate(() => (window as any).state);
  expect(Object.keys(state.creatures[0]).sort()).toEqual(['appearance', 'id', 'x', 'y']);
  expect(JSON.stringify(state)).not.toContain('Nome privato');
  await expect.poll(() => player.evaluate(() => (window as any).portraits)).toEqual(['creature-1']);
  // Read the displayed Player pixel; fog must cover the portrait, not just its anchor.
  const { x, y } = state.creatures[0];
  const colorAtNpc = async () => {
    const r = (await player.locator('#stage canvas').boundingBox())!;
    const scale = Math.min(r.width / 1500, r.height / 1080);
    const png = await player.screenshot({
      clip: {
        x: Math.floor(r.x + r.width / 2 + (x - 0.5) * 1500 * scale),
        y: Math.floor(r.y + r.height / 2 + (y - 0.5) * 1080 * scale),
        width: 1,
        height: 1,
      },
    });
    return player.evaluate(
      async (data) => {
        const image = new Image();
        image.src = data;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      },
      `data:image/png;base64,${png.toString('base64')}`,
    );
  };
  await page.locator('[data-journal-action=close]').click();
  await page.locator('[data-action=cover-all]').click();
  await page.locator('[data-action=confirm-cover]').click();
  await expect.poll(colorAtNpc).toEqual([0, 0, 0]);
  await page.locator('[data-action=reveal-all]').click();
  await page.locator('[data-action=confirm-reveal]').click();
  await expect.poll(colorAtNpc).toEqual([255, 0, 255]);
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await page.locator('[name=showOnMap]').uncheck();
  await page.locator('#journal-save').click();
  await expect.poll(() => player.evaluate(() => (window as any).state.creatures)).toEqual([]);
  await expect.poll(() => player.evaluate(() => (window as any).portraits)).toEqual([]);
});
