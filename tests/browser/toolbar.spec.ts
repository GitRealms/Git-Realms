import { test, expect } from '@playwright/test';

test('one compact map toolbar has action tooltips, a map count and a synchronized accessible day-night toggle', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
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
  await page.locator('.header-actions [data-action=new-campaign]').click();
  const cancel = page.locator('#modal').getByRole('button', { name: 'Cancel', exact: true });
  await cancel.hover();
  await expect(cancel).toHaveAttribute('title', 'Cancel');
  await cancel.click();
  await page.mouse.move(2, 2);
  await page.screenshot({ path: 'test-results/master-compact-toolbar.png' });
});
