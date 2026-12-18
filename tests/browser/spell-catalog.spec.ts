import { expect, test } from '@playwright/test';

test('one download imports all catalogs and preserves spell edition on the player card', async ({
  page,
  context,
}) => {
  const { readFile } = await import('node:fs/promises');
  const base = JSON.parse(await readFile('src/data/bestiary-srd51.json', 'utf8'));
  const spell = {
    language: 'it',
    name: 'Mano magica',
    level: 0,
    school: 'conjuration',
    classes: ['mago'],
    ritual: false,
    casting: '1 azione',
    range: '9 metri',
    components: 'V, S',
    duration: '1 minuto',
    effect: ['Una mano spettrale fluttuante appare.'],
    page: 1,
  };
  const path =
    /raw\.githubusercontent\.com\/GitRealms\/DnD-Database\/[^/]+\/packages\/DND-Database\.json$/;
  let fail = true;
  let releaseDownload!: () => void;
  const download = new Promise<void>((resolve) => {
    releaseDownload = resolve;
  });
  await page.route(path, async (route) => {
    await download;
    if (fail) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: {
        format: 'gitrealms-database',
        version: 1,
        bestiary: {
          ...base,
          collection: { id: 'DND', name: 'D&D' },
          entries: [{ ...base.entries[0], id: 'dnd-test', name: 'Creatura di prova' }],
        },
        items: {
          format: 'gitrealms-items',
          version: 1,
          name: 'D&D',
          attribution: 'D&D',
          entries: [
            {
              id: 'test-item',
              name: 'Oggetto di prova',
              category: 'equipment',
              price: null,
              pricing: 'fixed',
            },
          ],
        },
        spells: {
          format: 'gitrealms-spells',
          version: 1,
          name: 'D&D',
          entries: [
            { ...spell, id: 'spell-2014', edition: '5.1' },
            { ...spell, id: 'spell-2024', edition: '5.2.1' },
          ],
        },
      },
    });
  });
  await page.goto('/');
  const menu = page.locator('#bestiary-actions-trigger');
  await menu.click();
  await page.locator('[data-action=load-bestiary]').click();
  const load = page.getByRole('button', { name: 'Scarica database completo' });
  await load.click();
  await expect(page.getByRole('progressbar', { name: 'Scaricamento del database…' })).toBeVisible();
  releaseDownload();
  await expect(page.locator('#toast')).toContainText('Impossibile scaricare');
  await expect(page.locator('#bestiary-dialog strong')).toHaveText('0');

  fail = false;
  await load.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Importazione completata.' }),
  ).toBeVisible();
  await expect(page.locator('#bestiary-dialog strong')).toHaveText('1');
  await expect(page.locator('#bestiary-dialog')).toContainText('Incantesimi nel catalogo: 2');

  await page.reload();
  await page.route(path, (route) => route.abort());
  await menu.click();
  await page.locator('[data-action=bestiary]').click();
  await expect(page.getByRole('button', { name: 'Creatura di prova' })).toBeVisible();
  await page.locator('[data-beast-action=close]').click();
  await menu.click();
  await page.locator('[data-action=item-catalog]').click();
  await expect(page.getByRole('button', { name: 'Oggetto di prova' })).toBeVisible();
  await page.locator('[data-beast-action=close]').click();

  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#campaign-name')).toHaveText('Le rovine di Valdombra');
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('.map-base-image')).toBeVisible();
  await menu.click();
  await page.locator('[data-action=spell-catalog]').click();
  const catalog = page.getByRole('dialog', { name: 'Incantesimi' });
  await expect(catalog.locator('.catalog-row')).toHaveCount(2);
  await catalog.getByRole('combobox', { name: 'Edizione' }).selectOption('5.2.1');
  await catalog.getByRole('searchbox').fill('mano magica');
  await catalog.getByRole('button', { name: 'Mano magica · SRD 5.2.1' }).click();
  await page.getByRole('button', { name: 'Mostra scheda ai giocatori' }).click();
  await page.getByRole('checkbox', { name: 'Effetto' }).uncheck();
  await page.getByRole('button', { name: 'Mostra sulla TV', exact: true }).click();
  const handout = player.locator('#player-handout');
  await expect(handout.getByRole('heading', { name: 'Mano magica' })).toBeVisible();
  await expect(handout.getByRole('link', { name: /^SRD 5\.2\.1/ })).toBeVisible();
  await expect(handout.locator('.catalog-field-full dt')).toHaveText(['Componenti', 'Durata']);
  const fieldGrid = (await handout.locator('.catalog-fields').boundingBox())!;
  const componentField = (await handout.locator('.catalog-field-full').first().boundingBox())!;
  expect(componentField.width).toBeCloseTo(fieldGrid.width, 0);
  await expect(handout.locator('article p')).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi scheda sulla TV' }).click();
  await expect(handout).toBeHidden();
  await page.getByRole('button', { name: 'Torna ai risultati' }).click();
  await expect(catalog.getByRole('searchbox')).toHaveValue('mano magica');
  await expect(catalog.getByRole('combobox', { name: 'Edizione' })).toHaveValue('5.2.1');
});
