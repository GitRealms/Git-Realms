import { test, expect, type Page } from '@playwright/test';
import { playerState } from '../../src/model.ts';
import { testSession } from '../helpers/session.ts';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
}

test('Player can open first and another Master tab stays read-only until the owner closes', async ({
  page,
  context,
}) => {
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toContainText('In attesa del Master');
  await ready(page);
  await expect(player.locator('#curtain')).toBeHidden();
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.locator('.read-only')).toContainText('Il Master è già al tavolo');
  await expect(second.locator('#stage canvas')).toHaveCount(0);
  await page.close();
  await second.reload();
  await expect(second.locator('#save-status')).toContainText('Salvato nel browser');
  await expect(second.locator('#stage canvas')).toBeVisible();
  await expect(player.locator('#curtain')).toBeHidden();
});

test('dialog backdrop remains dismissible after form interactions and dialog replacements', async ({
  page,
}) => {
  await ready(page);
  for (let i = 0; i < 2; i++) {
    await page.locator('.campaign-status [data-action=media]').click();
    await page.locator('#media-search').fill('Nothing');
    await page.locator('[data-media-mode=effects]').click();
    await page.locator('#media-search').fill('Portal');
    await page.mouse.click(5, 5);
    await expect(page.locator('#modal')).not.toBeVisible();
  }
});

test('Player replaces map assets atomically, rejects stale handouts and recovers after a corrupt full sync', async ({
  page,
}) => {
  await page.goto('/?view=player');
  const initial = playerState(testSession().campaign);
  const next = { ...initial, mapId: 'night-only', phase: 'night' as const };
  async function full(
    state: typeof initial,
    phase: 'day' | 'night',
    color: string,
    corrupt = false,
  ) {
    await page.evaluate(
      async ({ state, phase, color, corrupt }) => {
        const peer = ((window as any).testPeer ||= new BroadcastChannel('gitrealms-table-v1'));
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 100;
        const fog = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!)));
        peer.postMessage({
          protocol: 1,
          type: 'FULL_SYNC',
          state,
          images: {
            [phase]: new Blob(
              [
                `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="${color}"/></svg>`,
              ],
              { type: 'image/svg+xml' },
            ),
          },
          fog: corrupt ? new Blob(['broken PNG']) : fog,
        });
      },
      { state, phase, color, corrupt },
    );
  }
  async function centerColor() {
    const rect = (await page.locator('#stage canvas').boundingBox())!;
    const png = await page.screenshot({
      clip: {
        x: Math.floor(rect.x + rect.width / 2 + 100),
        y: Math.floor(rect.y + rect.height / 2 - 100),
        width: 1,
        height: 1,
      },
    });
    return page.evaluate(
      async (data) => {
        const image = new Image();
        image.src = data;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      },
      'data:image/png;base64,' + png.toString('base64'),
    );
  }
  await full(initial, 'day', '#ff0000');
  await expect(page.locator('#curtain')).toBeHidden();
  await expect.poll(centerColor).toEqual([255, 0, 0]);
  const rejected = page.waitForEvent('console', {
    predicate: (msg) => msg.type() === 'error' && msg.text().includes('Sincronizzazione:'),
  });
  await full(next, 'night', '#0000ff', true);
  await rejected;
  expect(await centerColor()).toEqual([255, 0, 0]);
  await full(next, 'night', '#0000ff');
  await expect.poll(centerColor).toEqual([0, 0, 255]);
  await page.evaluate(
    ({ initial, next }) => {
      const peer = (window as any).testPeer;
      peer.postMessage({
        protocol: 1,
        type: 'HANDOUT',
        state: initial,
        blob: new Blob(['bad handout']),
      });
      peer.postMessage({ protocol: 1, type: 'STATE', state: { ...next, phase: 'day' } });
      peer.postMessage({ protocol: 1, type: 'CALIBRATION', mapId: next.mapId, active: true });
    },
    { initial, next },
  );
  await expect(page.locator('#tv-calibration')).toBeVisible();
  await expect(page.locator('#player-handout')).toBeHidden();
  expect(await centerColor()).toEqual([0, 0, 255]);
});

test('bursty pointer updates share one canvas draw and static maps stop redrawing when idle', async ({
  page,
}) => {
  await ready(page);
  const result = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas')!,
      ctx = canvas.getContext('2d')!;
    const original = ctx.clearRect.bind(ctx);
    let draws = 0;
    ctx.clearRect = (...args) => {
      draws++;
      original(...args);
    };
    const bounds = canvas.getBoundingClientRect();
    for (let i = 0; i < 100; i++)
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: bounds.x + bounds.width / 2 + i / 10,
          clientY: bounds.y + bounds.height / 2,
        }),
      );
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const burst = draws;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { burst, idle: draws - burst };
  });
  expect(result).toEqual({ burst: 1, idle: 0 });
});
