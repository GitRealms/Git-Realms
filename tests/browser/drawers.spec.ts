import { test, expect, campaignAction, chooseTool, type Page } from './fixtures.ts';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
}
const rect = async (page: Page, selector: string) => {
  await expect(page.locator(selector)).toBeVisible();
  const box = (await page.locator(selector).boundingBox())!;
  expect(box).toBeTruthy();
  return box;
};

test('creation, editing, bestiary and confirmations use the same right drawer geometry without changing the map camera', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  const stage = await rect(page, '#stage canvas');
  await page.locator('[data-tab=entities]').click();
  const inspector = await rect(page, '#inspector');
  await page.locator('[data-entity=creatures]').first().click();
  const reference = await rect(page, '#journal-drawer');
  expect(inspector.width).toBeCloseTo(reference.width, 0);
  await expect(page.locator('#inspector [aria-label="Chiudi pannello"] svg')).toHaveCount(1);
  await page.locator('[data-journal-action=close]').click();
  const matches = async (selector: string) => {
    const panel = await rect(page, selector);
    expect(panel.x).toBeCloseTo(reference.x, 0);
    expect(panel.y).toBeCloseTo(reference.y, 0);
    expect(panel.width).toBeCloseTo(reference.width, 0);
    expect(panel.height).toBeCloseTo(reference.height, 0);
    expect(await rect(page, '#stage canvas')).toEqual(stage);
  };
  await page.locator('[data-entity=doors]').first().click();
  await matches('#modal');
  await expect(page.locator('#modal [name=name]')).toHaveCSS('font-size', '16px');
  await page.locator('#modal [name=name]').fill('Bozza porta');
  const expand = page.locator('#modal [data-drawer-expand]');
  await expand.click();
  expect((await rect(page, '#modal')).width).toBeGreaterThan(reference.width);
  await expect(page.locator('#modal [name=name]')).toHaveValue('Bozza porta');
  await expand.click();
  await matches('#modal');
  await page.locator('#modal [data-action=close-modal]').first().click();
  await chooseTool(page, 'door');
  const canvas = await rect(page, '#stage canvas');
  await page.mouse.click(canvas.x + canvas.width * 0.55, canvas.y + canvas.height * 0.45);
  await matches('#modal');
  await expect(page.locator('[data-door-controls]')).toBeVisible();
  await page.locator('#modal [data-action=close-modal]').first().click();
  await campaignAction(page, 'new-campaign');
  await matches('#modal');
  await page.locator('#modal [data-action=close-modal]').first().click();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=bestiary]').click();
  await matches('#bestiary-dialog');
  await page.locator('[data-beast-action=new]').click();
  await matches('#bestiary-dialog');
  await page.locator('#beast-form [name=name]').fill('Bozza bestiario');
  await page.locator('#bestiary-dialog [data-drawer-expand]').click();
  await expect(page.locator('#beast-form [name=name]')).toHaveValue('Bozza bestiario');
  await page.locator('#bestiary-dialog [data-beast-action=close]').first().click();
  await page.locator('[data-entity=creatures]').first().click();
  await page.locator('#journal-drawer [name=name]').fill('Bozza NPC');
  await page.locator('[data-journal-action=close]').click();
  await matches('.journal-dialog');
  await page.locator('.journal-dialog [data-journal-action=stay]').click();
  await expect(page.locator('#journal-drawer [name=name]')).toHaveValue('Bozza NPC');
});

test('drawer headers and save actions stay reachable while only the body scrolls, including narrow and short windows', async ({
  page,
}) => {
  await ready(page);
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=doors]').first().click();
  for (const [width, height] of [
    [1280, 720],
    [1024, 600],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const editor = await rect(page, '.editor');
    await expect
      .poll(async () => (await rect(page, '#modal')).y)
      .toBeCloseTo(editor.height >= 160 ? editor.y : 0, 0);
    const heading = await rect(page, '#modal .drawer-heading');
    const footer = await rect(page, '#modal .drawer-actions');
    await page.locator('#modal .drawer-body').evaluate((body) => {
      body.scrollTop = body.scrollHeight;
    });
    expect(await rect(page, '#modal .drawer-heading')).toEqual(heading);
    expect(await rect(page, '#modal .drawer-actions')).toEqual(footer);
    expect(footer.y + footer.height).toBeLessThanOrEqual(height + 1);
    expect(footer.x + footer.width).toBeLessThanOrEqual(width + 1);
    await expect(page.locator('#modal [data-action=close-modal]').first()).toBeInViewport();
    await expect(page.locator('#modal button[type=submit]')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
