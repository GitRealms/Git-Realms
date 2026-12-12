import { test, expect } from '@playwright/test';

test('Master panels stay inside the viewport across laptop, narrow and short windows', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('gitrealms-local');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction('session', 'readwrite');
    const request = tx.objectStore('session').get('current');
    request.onsuccess = () => {
      const session = request.result;
      session.campaign.name = 'Il Coro del Silenzio · Un’avventura tra i segreti delle rovine';
      session.campaign.maps[session.campaign.activeMap].title =
        '04 · Dungeon dei custodi e santuario dimenticato';
      tx.objectStore('session').put(session, 'current');
    };
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  });
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  const failures: unknown[] = [];
  for (const [width, height] of [
    [1512, 745],
    [1280, 720],
    [1024, 600],
    [900, 540],
    [700, 500],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('[data-action=notes]').click();
    const layout = await page.evaluate(() => {
      const bounds = (selector: string) => {
        const { x, y, width, height, right, bottom } = document
          .querySelector(selector)!
          .getBoundingClientRect();
        return { x, y, width, height, right, bottom };
      };
      return {
        clippedControls: [
          ...document.querySelectorAll(
            '.topbar button, .campaign-status button, .mapbar button, .inspector-header button, .statusbar button',
          ),
        ]
          .filter((element) => {
            const r = element.getBoundingClientRect();
            return (
              r.width &&
              r.height &&
              (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
            );
          })
          .map((element) => element.getAttribute('aria-label') || element.textContent),
        w: innerWidth,
        h: innerHeight,
        scrollW: document.documentElement.scrollWidth,
        scrollH: document.documentElement.scrollHeight,
        rail: bounds('.rail'),
        inspector: bounds('#inspector'),
        stage: bounds('#stage'),
        footer: bounds('.statusbar'),
      };
    });
    await page.screenshot({ path: `test-results/layout-${width}-${height}.png` });
    if (
      layout.scrollW > width ||
      layout.scrollH > height + 1 ||
      layout.inspector.right > width + 1 ||
      layout.inspector.bottom > height + 1 ||
      layout.footer.bottom > height + 1 ||
      layout.stage.height < 80 ||
      layout.clippedControls.length
    )
      failures.push(layout);
  }
  expect(failures).toEqual([]);
});
