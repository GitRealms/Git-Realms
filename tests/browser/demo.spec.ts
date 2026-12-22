import { test, expect } from '@playwright/test';
import { campaignAction } from './fixtures.ts';

// Deliberately use the real bundled demo, not the stable editing fixture.
test('public Valdombra demo matches the website scene, keeps secrets private and reopens offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#campaign-name')).toHaveText('Le rovine di Valdombra');
  await expect(page.locator('#map-select option:checked')).toHaveText(
    'Il santuario sotto le rovine',
  );
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser', {
    timeout: 15000,
  });
  await expect(page.locator('.map-base-image')).toHaveJSProperty('naturalWidth', 1536);
  await expect(page.locator('.map-base-image')).toHaveJSProperty('naturalHeight', 1024);
  const fogAlpha = await page.evaluate(async () => {
    const bitmap = await createImageBitmap(
      await (await fetch('/assets/demo/state/demo.png')).blob(),
    );
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [
      [200, 500],
      [600, 100],
      [750, 500],
    ].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]);
  });
  expect(fogAlpha).toEqual([0, 255, 0]);
  await page.locator('[data-tab=entities]').click();
  await expect(page.locator('[data-entity=doors]')).toHaveCount(5);
  await expect(page.locator('[data-entity=markers]')).toHaveCount(2);

  const player = await context.newPage();
  await player.addInitScript(() => {
    const channel = new BroadcastChannel('gitrealms-table-v1');
    channel.onmessage = ({ data }) => {
      if (data.state) (window as any).demoPublicState = data.state;
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await expect(player.locator('.map-base-image')).toHaveJSProperty('naturalWidth', 1536);
  await expect
    .poll(() => player.evaluate(() => (window as any).demoPublicState?.doors.length))
    .toBe(4);
  const state = await player.evaluate(() => (window as any).demoPublicState);
  expect(state.doors.filter((door: any) => door.type === 'secret')).toHaveLength(1);
  expect(state.markers).toHaveLength(1);
  expect(JSON.stringify(state)).not.toContain('Santuario · segreto nascosto');
  expect(JSON.stringify(state)).not.toContain('Premere il simbolo');
  expect(state.doors.some((door: any) => door.trap || door.notes)).toBe(false);
  expect(JSON.stringify(state)).not.toContain('demo-bram');

  await page.setViewportSize({ width: 1440, height: 800 });
  await page.locator('[data-entity=creatures][data-id=demo-bram-pin]').click();
  await expect(page.locator('#journal-name')).toHaveText('Bram, l’oste');
  await page.locator('[data-journal-tab=materials]').click();
  await expect(page.locator('.journal-material')).toHaveCount(1);
  await page.locator('.journal-material [data-journal-action^="present:"]').click();
  await expect(player.locator('#player-handout img')).toBeVisible();
  await page.locator('[data-action=stop-handout]').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  await page.screenshot({ path: 'test-results/valdombra-journal.png' });
  await page.locator('[data-journal-action=close]').click();

  const daySource = await player.locator('.map-base-image').getAttribute('src');
  await page.locator('[data-action=phase-toggle]').click();
  await expect
    .poll(() => player.evaluate(() => (window as any).demoPublicState?.phase))
    .toBe('night');
  await expect(player.locator('.map-base-image')).not.toHaveAttribute('src', daySource!);
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser', {
    timeout: 15000,
  });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator('#map-select option:checked')).toHaveText(
    'Il santuario sotto le rovine',
  );
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.map-base-image')).toHaveJSProperty('naturalWidth', 1536);
  await expect(page.locator('[data-action=phase-toggle]')).toHaveAttribute('aria-checked', 'true');
  await context.setOffline(false);
});

test('first-session guide is an independent original scenario with database content and private notes', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=guided-demo]').click();
  await expect(page.locator('#campaign-name')).toHaveText('La lanterna di Brumavia');
  await expect(page.locator('#map-select option:checked')).toHaveText('Piazza delle Lanterne');
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=brumavia-goblin-pin]').click();
  await expect(page.locator('#journal-name')).toHaveText('Goblin');
  await expect(page.locator('#journal-body')).toContainText('già copiato dal database');

  const player = await context.newPage();
  await player.addInitScript(() => {
    const channel = new BroadcastChannel('gitrealms-table-v1');
    channel.onmessage = ({ data }) => {
      if (data.state) (window as any).guidedPublicState = data.state;
    };
  });
  await player.goto('/?view=player');
  await expect
    .poll(() => player.evaluate(() => JSON.stringify((window as any).guidedPublicState || {})))
    .not.toContain('brumavia-goblin');
  await expect(player.locator('#curtain')).toBeVisible();

  await page.locator('[data-journal-action=close]').click();
  await page.locator('[data-tab=notes]').click();
  await page.locator('[data-entity=pins][data-id=brumavia-board-pin]').click();
  await page.locator('[data-journal-tab=materials]').click();
  await expect(page.locator('.journal-material')).toHaveCount(1);
  await page.locator('.journal-material [data-journal-action^="present:"]').click();
  await expect(player.locator('#player-handout img')).toBeVisible();
});
