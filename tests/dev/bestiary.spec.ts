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
  const file = page.waitForEvent('filechooser');
  await page.locator('[data-beast-action=import]').click();
  await (await file).setFiles('src/data/bestiary-srd51.json');
  await expect(page.locator('#bestiary-dialog strong[data-user-text]')).toHaveText('35');
  await page.locator('[data-beast-action=library]').click();
  await expect(page.locator('[data-beast-row]')).toHaveCount(35);
  await page.locator('[data-beast-row=srd51-owlbear]').click();
  await expect(page.locator('#beast-preview h3')).toHaveText('Orsogufo');
  await expect(page.locator('#beast-preview p')).toHaveText(
    'Mostruosità Grande, senza allineamento.',
  );
  await expect(page.locator('#beast-preview img')).toBeVisible();
  await expect
    .poll(() =>
      page.locator('#beast-preview img').evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(512);
  await page.locator('[data-beast-action=edit]').click();
  const descriptionIt = page.locator('#beast-form [name=descriptionIt]');
  const descriptionEn = page.locator('#beast-form [name=description]');
  await expect(descriptionIt).toHaveValue('Mostruosità Grande, senza allineamento.');
  await expect(descriptionEn).toHaveValue('Large monstrosity, unaligned');
  await descriptionIt.fill('Un orsogufo di montagna.');
  await descriptionEn.fill('A mountain owlbear.');
  await page.locator('#beast-form button[type=submit]').click();
  await expect(page.locator('[data-beast-row=srd51-owlbear] small')).toHaveText(
    'Un orsogufo di montagna.',
  );
  await page.evaluate(() => localStorage.setItem('gitrealms-language', 'en'));
  await page.reload();
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=bestiary]').click();
  await expect(page.locator('[data-beast-row]')).toHaveCount(35);
  await page.locator('[data-beast-row=srd51-owlbear]').click();
  await expect(page.locator('#beast-preview h3')).toHaveText('Owlbear');
  await expect(page.locator('#beast-preview p')).toHaveText('A mountain owlbear.');
  await page.locator('[data-beast-action=edit]').click();
  await page.locator('[data-beast-action=remove-avatar]').click();
  await expect(page.locator('#beast-portrait .beast-no-image')).toHaveText('No image');
  await page.locator('#beast-form button[type=submit]').click();
  await expect(page.locator('[data-beast-row=srd51-owlbear] img')).toHaveCount(0);
  await expect(
    page.locator('[data-beast-row=srd51-owlbear] .catalog-portrait .icon'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
