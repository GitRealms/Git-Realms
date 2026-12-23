import { test, expect, campaignAction, type Page } from './fixtures.ts';
import { playerState } from '../../src/domain/model.ts';
import { testSession } from '../helpers/session.ts';

async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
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
  await expect(second.locator('#save-status')).toContainText('Backup locale del browser');
  await expect(second.locator('#stage canvas')).toBeVisible();
  await expect(player.locator('#curtain')).toBeHidden();
});

test('dialog backdrop preserves input after form interactions and dialog replacements', async ({
  page,
}) => {
  await ready(page);
  for (let i = 0; i < 2; i++) {
    await page.locator('.rail [data-action=media]').click();
    await page.locator('#media-search').fill('Nothing');
    await page.locator('[data-media-mode=effects]').click();
    await page.locator('#media-search').fill('Portal');
    await page.mouse.click(5, 5);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#media-search')).toHaveValue('Portal');
    await page.locator('#modal [data-action=close-modal]').first().click();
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

test('brushing fog with two animated SVGs avoids rebuilding status and touching unchanged map layers', async ({
  page,
}) => {
  await ready(page);
  for (const name of ['Fuoco.svg', 'Portale.svg']) {
    const transfer = await page.evaluateHandle((name) => {
      const data = new DataTransfer();
      data.items.add(
        new File(
          [
            '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="30" fill="#ff6600"><animate attributeName="r" values="20;30;20" dur="1s" repeatCount="indefinite"/></circle></svg>',
          ],
          name,
          { type: 'image/svg+xml' },
        ),
      );
      return data;
    }, name);
    const bounds = (await page.locator('#stage canvas').boundingBox())!;
    await page.locator('#stage').dispatchEvent('drop', {
      dataTransfer: transfer,
      clientX: bounds.x + bounds.width / 2,
      clientY: bounds.y + bounds.height / 2,
    });
    await transfer.dispose();
  }
  await expect(page.locator('.animated-effect')).toHaveCount(2);
  await page.locator('[data-tool=reveal]').click();
  await page.locator('#brush-size').fill('450');
  // Measure brush mutations only after responsive layout has reached the renderer.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const result = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas')!;
    const bounds = canvas.getBoundingClientRect();
    const frame = () => new Promise(requestAnimationFrame);
    const pointer = (type: string, offset: number) =>
      canvas.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          button: 0,
          buttons: type === 'pointerup' ? 0 : 1,
          clientX: bounds.x + bounds.width / 2 + offset,
          clientY: bounds.y + bounds.height / 2,
        }),
      );
    // Synthetic events do not establish native pointer capture.
    canvas.setPointerCapture = () => {};
    pointer('pointerdown', 0);
    await frame();
    await frame();
    let statusUpdates = 0,
      layerUpdates = 0;
    const status = new MutationObserver((records) => (statusUpdates += records.length));
    status.observe(document.querySelector('#save-status')!, { childList: true });
    const layers = new MutationObserver((records) => (layerUpdates += records.length));
    layers.observe(document.querySelector('.map-world')!, {
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
      childList: true,
    });
    for (let frameIndex = 0; frameIndex < 5; frameIndex++) {
      for (let i = 0; i < 20; i++) pointer('pointermove', frameIndex * 10 + i / 2);
      await frame();
      await frame();
    }
    status.disconnect();
    layers.disconnect();
    pointer('pointerup', 60);
    return { statusUpdates, layerUpdates };
  });
  console.log('Fog/SVG redundant mutations:', result);
  expect(result).toEqual({ statusUpdates: 0, layerUpdates: 0 });
  await page.locator('[data-action=undo]').click();
  await expect(page.locator('[data-action=redo]')).toBeEnabled();
});

test('Player fog commits once on mouse release, reconnects to the previous fog mid-stroke and supports undo', async ({
  page,
  context,
}) => {
  await ready(page);
  await page.locator('[data-action=cover-all]').click();
  await page.locator('[data-action=confirm-cover]').click();
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  const alpha = (target: Page) =>
    target.locator('#stage canvas').evaluate((node) => {
      const canvas = node as HTMLCanvasElement;
      return canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1)
        .data[3];
    });
  await expect.poll(() => alpha(player)).toBe(255);
  const bounds = (await page.locator('#stage canvas').boundingBox())!;
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  await page.locator('[data-tool=reveal]').click();
  await page.locator('#brush-size').fill('450');
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 60, center.y, { steps: 20 });
  await expect.poll(() => alpha(page)).toBeLessThan(140);
  expect(await alpha(player)).toBe(255);
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  expect(await alpha(player)).toBe(255);
  await player.evaluate(() => {
    const messages: { type: string; count: number }[] = [];
    Object.assign(window, { fogMessages: messages });
    const spy = new BroadcastChannel('gitrealms-table-v1');
    spy.onmessage = ({ data }) => {
      if (data.type.startsWith('FOG_STROKE'))
        messages.push({ type: data.type, count: data.strokes?.length || 1 });
    };
  });
  await page.mouse.up();
  await expect.poll(() => alpha(player)).toBeLessThan(140);
  const messages = await player.evaluate(() => (window as any).fogMessages);
  expect(messages).toHaveLength(1);
  expect(messages[0].type).toBe('FOG_STROKES');
  expect(messages[0].count).toBeGreaterThan(1);
  await page.locator('[data-action=undo]').click();
  await expect.poll(() => alpha(player)).toBe(255);
  await page.locator('[data-action=redo]').click();
  await expect.poll(() => alpha(player)).toBeLessThan(140);
  await page.locator('[data-tool=cover]').click();
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 40, center.y, { steps: 10 });
  await expect.poll(() => alpha(page)).toBeGreaterThan(140);
  expect(await alpha(player)).toBeLessThan(140);
  await page.locator('#stage canvas').dispatchEvent('pointercancel', { pointerId: 1 });
  await page.mouse.up();
  await expect.poll(() => alpha(player)).toBe(255);
  expect(await player.evaluate(() => (window as any).fogMessages)).toHaveLength(2);
});

test('native fog files remain readable after the first save and a map switch', async ({ page }) => {
  const campaign = testSession().campaign;
  campaign.name = 'File snapshots';
  campaign.maps['01_first'] = campaign.maps.m;
  delete campaign.maps.m;
  campaign.activeMap = '01_first';
  campaign.maps['01_first'].sources = { day: 'maps/01_first.svg' };
  campaign.maps['01_first'].fogFile = 'state/first.png';
  campaign.maps['01_first'].fogInitialized = true;
  campaign.maps['02_second'] = structuredClone(campaign.maps['01_first']);
  campaign.maps['02_second'].sources = { day: 'maps/02_second.svg' };
  campaign.maps['02_second'].title = 'Second map';
  campaign.maps['02_second'].fogFile = 'state/second.png';
  await page.goto('/');
  await page.evaluate(async (campaign) => {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle('file-snapshots', { create: true });
    const maps = await directory.getDirectoryHandle('maps', { create: true });
    const state = await directory.getDirectoryHandle('state', { create: true });
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    canvas.getContext('2d')!.fillRect(0, 0, 800, 600);
    const fog = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!)));
    for (const [dir, name, data] of [
      [directory, 'campaign.json', JSON.stringify(campaign)],
      [
        maps,
        '01_first.svg',
        '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="red"/></svg>',
      ],
      [
        maps,
        '02_second.svg',
        '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="blue"/></svg>',
      ],
      [state, 'first.png', fog],
      [state, 'second.png', fog],
    ] as const) {
      const stream = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await stream.write(data);
      await stream.close();
    }
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: async () => directory,
      configurable: true,
    });
  }, campaign);
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'file-snapshots' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.locator('#map-select').selectOption('02_second');
  await expect(page.locator('#map-select option:checked')).toHaveText('Second map');
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.reload();
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'file-snapshots' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await expect(page.locator('#map-select option:checked')).toHaveText('Second map');
  await page.locator('#map-select').selectOption('01_first');
  await expect(page.locator('#map-select option:checked')).toHaveText('Map');
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
});
