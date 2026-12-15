import { test as base, expect } from '@playwright/test';
import { resolve } from 'node:path';

// Editing and pixel regressions use a stable, small campaign, independent of
// marketing/demo updates. demo.spec.ts exercises the real bundled campaign.
export const test = base.extend<{ legacyDemo: void }>({
  legacyDemo: [
    async ({ page }, use) => {
      const paths: Record<string, string> = {
        'campaign.json': resolve(import.meta.dirname, '../fixtures/legacy-demo/campaign.json'),
        'state/demo.png': resolve(import.meta.dirname, '../fixtures/legacy-demo/fog.png'),
        'maps/01_santuario_day.png': resolve(
          import.meta.dirname,
          '../../public/assets/demo-day.svg',
        ),
        'maps/01_santuario_night.png': resolve(
          import.meta.dirname,
          '../../public/assets/demo-night.svg',
        ),
      };
      await page.route('**/assets/demo/**', async (route) => {
        const path = new URL(route.request().url()).pathname.split('/assets/demo/')[1];
        const file = paths[path];
        if (file) await route.fulfill({ path: file });
        else await route.continue();
      });
      await use();
    },
    { auto: true },
  ],
});

export { expect };
export type { Page } from '@playwright/test';

export async function chooseTool(page: import('@playwright/test').Page, tool: string) {
  if (['door', 'creature', 'monster', 'trap', 'pin', 'spell'].includes(tool))
    await page.locator('#create-element').click();
  await page.locator(`[data-tool=${tool}]`).click();
}

export async function campaignAction(page: import('@playwright/test').Page, action: string) {
  await page.locator('#campaign-actions-trigger').click();
  await page.locator(`#campaign-actions [data-action=${action}]`).click();
}
