import { expect, test } from '@playwright/test';

test('a treasure saves private item quantities from the imported catalog', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bestiary-actions-trigger').click();
  await page.locator('[data-action=load-bestiary]').click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-beast-action=import]').click();
  await (
    await chooser
  ).setFiles({
    name: 'items.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'gitrealms-items',
        version: 1,
        name: 'SRD',
        attribution: 'Browser fixture',
        entries: [
          {
            id: 'potion-healing',
            name: 'Potion of Healing',
            category: 'potion',
            price: { amount: 50, currency: 'GP' },
            pricing: 'listed',
            description: 'Drink it to regain Hit Points.',
            properties: 'Healing: 2d4 + 2 HP',
            rarity: 'Common',
            attunement: false,
          },
        ],
      }),
    ),
  });
  const database = page.locator('#bestiary-dialog');
  await expect(database.getByRole('status')).toHaveText('Importazione completata.');
  await expect(database).toContainText('Oggetti nel catalogo: 1');
  await database.locator('[data-beast-action=close]').first().click();

  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#create-element').click();
  await page.locator('#create-menu [data-tool=treasure]').click();
  const rect = (await page.locator('#stage canvas').boundingBox())!;
  await page.mouse.click(rect.x + rect.width * 0.6, rect.y + rect.height * 0.6);
  const drawer = page.locator('#journal-drawer');
  await drawer.locator('[name=name]').fill('Scrigno di prova');
  const add = drawer.getByRole('button', { name: 'Aggiungi dal catalogo' });
  await add.click();
  await expect(
    database.getByRole('heading', { name: 'Scegli un oggetto per il tesoro' }),
  ).toBeVisible();
  await database.locator('#item-search').fill('healing');
  const item = database.getByRole('button', { name: 'Potion of Healing' });
  await expect(item.locator('.catalog-portrait .icon')).toBeVisible();
  await item.click();
  const detail = database.locator('#item-detail');
  await expect(detail.getByText('Drink it to regain Hit Points.')).toBeVisible();
  await expect(detail.getByText('Healing: 2d4 + 2 HP')).toBeVisible();
  await database.getByRole('button', { name: 'Torna ai risultati' }).click();
  await expect(database.locator('#item-search')).toHaveValue('healing');
  await expect(item).toBeFocused();
  await item.click();
  await database.getByRole('button', { name: 'Mostra scheda ai giocatori' }).click();
  await database.getByRole('checkbox', { name: 'Descrizione e proprietà' }).check();
  const preview = database.locator('#catalog-preview');
  await expect(preview.getByText('Healing: 2d4 + 2 HP')).toBeVisible();
  await expect(preview.getByText('Prezzo')).toHaveCount(0);
  await database.getByRole('button', { name: 'Torna alla scheda' }).click();
  await database.getByRole('button', { name: 'Aggiungi al tesoro' }).click();
  const quantity = drawer.getByRole('spinbutton', { name: 'Quantità' });
  await expect(quantity).toHaveValue('1');
  await quantity.fill('3');
  await drawer.locator('#journal-save').click();
  await expect(drawer.locator('#journal-save')).toBeDisabled();
  await drawer.locator('[data-journal-action=close]').click();

  await page.locator('#tab-entities').click();
  const treasure = page
    .locator('#entity-list [data-entity=markers]')
    .filter({ hasText: 'Scrigno di prova' });
  await treasure.click();
  await expect(quantity).toHaveValue('3');
  await drawer.getByRole('button', { name: 'Rimuovi oggetto' }).click();
  await expect(quantity).toHaveCount(0);
  await drawer.locator('[data-journal-action=cancel]').click();
  await expect(quantity).toHaveValue('3');

  await drawer.locator('[data-journal-action=close]').click();
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('#tab-entities').click();
  await treasure.click();
  await expect(quantity).toHaveValue('3');
});
