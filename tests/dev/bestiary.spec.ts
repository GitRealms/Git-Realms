import { test, expect } from '@playwright/test';

test('Vite development loads the starter portraits and reopens the personal bestiary without JSON MIME errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=load-bestiary]').click();
  await page.locator('[data-beast-action=starter]').click();
  await expect(page.locator('#bestiary-dialog strong[data-user-text]')).toHaveText('32');
  await page.locator('[data-beast-action=library]').click();
  await expect(page.locator('#beast-select option')).toHaveCount(32);
  await expect(page.locator('#beast-preview img')).toBeVisible();
  await expect
    .poll(() =>
      page.locator('#beast-preview img').evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(512);
  await page.reload();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=bestiary]').click();
  await expect(page.locator('#beast-select option')).toHaveCount(32);
  expect(errors).toEqual([]);
});
