import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const version = JSON.parse(await readFile('package.json', 'utf8')).version;

test('application version and build identity are visible in both languages and remain available offline', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.locator('#app-version')).toHaveText(`v${version}`);
  await page.locator('footer [data-action=help]').click();
  await expect(page.locator('#modal .source-description').first()).toContainText(
    `GitRealms v${version}`,
  );
  await expect(page.locator('#modal .source-description').first()).toContainText(
    /Build (?:[0-9a-f]{7,}|local)/,
  );
  await page.keyboard.press('Escape');
  await page.locator('#language-select').selectOption('en');
  await expect(page.locator('#app-version')).toHaveAttribute('title', 'GitRealms version');
  await page.locator('footer [data-action=help]').click();
  await expect(page.locator('#modal')).toContainText(`GitRealms v${version}`);
  await expect(page.locator('#modal')).toContainText('From your first folder');
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#app-version')).toHaveText(`v${version}`);
  await page.locator('footer [data-action=help]').click();
  await expect(page.locator('#modal')).toContainText(`GitRealms v${version}`);
  await expect(page.locator('#modal .source-description').first()).toContainText(
    /Build (?:[0-9a-f]{7,}|local)/,
  );
  await context.setOffline(false);
});
