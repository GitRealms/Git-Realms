import { readFile } from 'node:fs/promises';
import { test, expect, campaignAction, type Page } from './fixtures.ts';
import { dismiss } from './fixtures.ts';

// Discrete colors make actual SVG playback observable through the Player fog layer.
function animatedSvg() {
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#ff00ff"><animate attributeName="fill" values="#ff00ff;#00ffff" dur="0.24s" calcMode="discrete" repeatCount="indefinite"/></rect></svg>',
  );
}
const letter = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><rect width="320" height="480" fill="#dfd5ad"/><text x="30" y="100" font-size="30" fill="#222">Il sigillo</text></svg>',
);
async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
}
async function saved(page: Page) {
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('gitrealms-local');
      r.onsuccess = () => resolve(r.result);
    });
    const s = await new Promise<any>((resolve) => {
      const r = db.transaction('session').objectStore('session').get('current');
      r.onsuccess = () => resolve(r.result);
    });
    db.close();
    return s.campaign.maps[s.campaign.activeMap];
  });
}
async function point(page: Page, x: number, y: number, player = false) {
  const r = (await page.locator('#stage canvas').boundingBox())!;
  const scale = Math.min(r.width / 1500, r.height / 1080) * (player ? 1 : 0.9);
  return {
    x: r.x + r.width / 2 + (x - 0.5) * 1500 * scale,
    y: r.y + r.height / 2 + (y - 0.5) * 1080 * scale,
  };
}
async function pixel(page: Page, x: number, y: number) {
  const p = await point(page, x, y, true);
  const bytes = await page.screenshot({
    clip: { x: Math.floor(p.x), y: Math.floor(p.y), width: 1, height: 1 },
  });
  return page.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',');
    },
    'data:image/png;base64,' + bytes.toString('base64'),
  );
}
async function dropSvg(page: Page, x = 0.25, y = 0.25) {
  const p = await point(page, x, y);
  const transfer = await page.evaluateHandle(
    (bytes) => {
      const d = new DataTransfer();
      d.items.add(new File([new Uint8Array(bytes)], 'Fuoco.svg', { type: 'image/svg+xml' }));
      return d;
    },
    [...animatedSvg()],
  );
  await page
    .locator('#stage')
    .dispatchEvent('drop', { dataTransfer: transfer, clientX: p.x, clientY: p.y });
  await transfer.dispose();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
}
function zipEntries(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const length = buffer.readUInt32LE(offset + 18),
      names = buffer.readUInt16LE(offset + 26),
      extra = buffer.readUInt16LE(offset + 28);
    const name = buffer.subarray(offset + 30, offset + 30 + names).toString();
    const start = offset + 30 + names + extra;
    entries.set(name, buffer.subarray(start, start + length));
    offset = start + length;
  }
  return entries;
}

test('handout preview is private, presentation reconnects and returns to the exact map, including offline', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('[data-action=zoom-in]').click();
  await page.locator('[data-action=player-lock]').click();
  await player.reload();
  await expect(player.locator('#curtain')).toBeHidden();
  const before = await player.locator('#stage').screenshot();
  const mapBesidePopup = await pixel(player, 0.2, 0.5);
  const metadata = await saved(page);
  await page.locator('[data-action=curtain]').click();
  await page.locator('.rail [data-action=media]').click();
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Lettera segreta.svg', mimeType: 'image/svg+xml', buffer: letter });
  await expect(page.locator('.media-card')).toHaveCount(1);
  await page.locator('.media-card').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  await expect(player.locator('#curtain')).toBeVisible();
  await page.locator('#media-present').click();
  await expect(player.locator('#player-handout')).toBeVisible();
  await expect(player.locator('#curtain')).toBeHidden();
  await expect(player.locator('#player-handout img')).toHaveJSProperty('complete', true);
  const popup = (await player.locator('#player-handout img').boundingBox())!;
  expect(popup.height).toBeLessThanOrEqual(800);
  expect(popup.width).toBeLessThanOrEqual(960);
  expect(popup.x + popup.width / 2).toBeCloseTo(720, 0);
  expect(popup.y + popup.height / 2).toBeCloseTo(500, 0);
  expect(await pixel(player, 0.2, 0.5)).toBe(mapBesidePopup);
  expect(await pixel(player, 0.5, 0.5)).toBe('223,213,173');
  await player.setViewportSize({ width: 390, height: 600 });
  const smallPopup = (await player.locator('#player-handout img').boundingBox())!;
  expect(smallPopup.width).toBeLessThanOrEqual(312);
  expect(smallPopup.height).toBeLessThanOrEqual(480);
  expect(smallPopup.x).toBeGreaterThan(0);
  expect(smallPopup.y).toBeGreaterThan(0);
  await player.setViewportSize({ width: 1440, height: 1000 });
  await player.reload();
  await expect(player.locator('#player-handout')).toBeVisible();
  await dismiss(page);
  await expect(page.locator('#handout-status')).toBeVisible();
  await expect(page.locator('#handout-title')).toContainText('Lettera segreta');
  await page.locator('#handout-status [data-action=stop-handout]').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  await expect(page.locator('#handout-status')).toBeHidden();
  expect((await player.locator('#stage').screenshot()).equals(before)).toBe(true);
  expect(await saved(page)).toEqual(metadata);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('.rail [data-action=media]').click();
  await page.locator('.media-card').click();
  await page.locator('#media-present').click();
  await expect(player.locator('#player-handout')).toBeVisible();
  await dismiss(page);
  await expect(page.locator('#handout-status')).toBeVisible();
  await page.screenshot({ path: 'test-results/handouts-master.png', fullPage: true });
  await player.screenshot({ path: 'test-results/handout-player.png' });
  await page.locator('[data-action=campaign-menu]').click();
  const downloaded = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const output = await downloaded;
  const zip = zipEntries(await readFile((await output.path())!));
  const handoutFile = [...zip.keys()].find((path) => path.startsWith('handouts/'))!;
  expect(zip.get(handoutFile)!.equals(letter)).toBe(true);
  await context.setOffline(false);
});

test('SVGs animate below fog, drag and resize, remain anchored to the locked TV and survive export/reload', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await dropSvg(page);
  await expect(player.locator('.animated-effect')).toHaveCount(1);
  expect(await pixel(player, 0.25, 0.25)).toBe('0,0,0');
  await page.locator('[data-tool=reveal]').click();
  const center = await point(page, 0.25, 0.25);
  await page.mouse.click(center.x, center.y);
  const colors = new Set<string>();
  await expect
    .poll(
      async () => {
        colors.add(await pixel(player, 0.25, 0.25));
        return colors.has('255,0,255') && colors.has('0,255,255');
      },
      { timeout: 10000 },
    )
    .toBe(true);
  await page.locator('[data-tool=select]').click();
  // Fog controls can wrap beside the wider inspector: use the current canvas geometry.
  const dragStart = await point(page, 0.25, 0.25);
  const end = await point(page, 0.35, 0.28);
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  let state = await saved(page);
  await expect(page.locator('#entity-popover')).toBeHidden();
  expect(state.effects[0].x).toBeCloseTo(0.35, 2);
  expect(state.effects[0].y).toBeCloseTo(0.28, 2);
  await page.mouse.click(end.x, end.y);
  const effect = state.effects[0];
  const handle = await point(page, effect.x + effect.width / 2, effect.y + effect.height / 2);
  const larger = await point(page, effect.x + effect.width * 0.75, effect.y + effect.height * 0.75);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(larger.x, larger.y, { steps: 6 });
  await page.mouse.up();
  state = await saved(page);
  expect(state.effects[0].width).toBeCloseTo(effect.width * 1.5, 2);
  await expect(page.locator('#entity-popover')).toBeHidden();
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=effects]').first().click();
  await page.locator('#modal [name=visible]').uncheck();
  await page.locator('#dialog-form button[type=submit]').click();
  await expect(player.locator('.animated-effect')).toHaveCount(0);
  await page.locator('[data-action=undo]').click();
  await expect(player.locator('.animated-effect')).toHaveCount(1);
  await page.locator('[data-action=player-lock]').click();
  await player.reload();
  await expect(player.locator('.animated-effect')).toHaveCount(1);
  const frozen = await player.locator('.animated-effect').boundingBox();
  await page.locator('[data-action=zoom-in]').click();
  expect(await player.locator('.animated-effect').boundingBox()).toEqual(frozen);
  if (await page.locator('[data-action=close-popover]').isVisible())
    await page.locator('[data-action=close-popover]').click();
  await page.locator('[data-action=campaign-menu]').click();
  await page.locator('[data-action=table-settings]').click();
  await page.locator('input[name=measuredMm]').fill('50');
  await page.locator('input[name=squareMm]').fill('25');
  await page.getByRole('button', { name: 'Applica', exact: true }).click();
  await expect
    .poll(async () => (await player.locator('.animated-effect').boundingBox())!.width)
    .toBeCloseTo((state.effects[0].width * 1500 * 100) / 60, 1);
  const physical = await player.locator('.animated-effect').boundingBox();
  await page.locator('[data-action=zoom-in]').click();
  expect(await player.locator('.animated-effect').boundingBox()).toEqual(physical);
  await page.locator('[data-action=rotate]').click();
  await expect
    .poll(async () => (await player.locator('.animated-effect').boundingBox())!.width)
    .toBeCloseTo((state.effects[0].height * 1080 * 100) / 60, 1);
  await page.locator('[data-action=campaign-menu]').click();
  const download = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const file = await download;
  const zip = zipEntries(await readFile((await file.path())!));
  const json = JSON.parse(zip.get('campaign.json')!.toString());
  const asset = json.maps[json.activeMap].effects[0].file;
  expect(zip.get(asset)!.equals(animatedSvg())).toBe(true);
  expect(JSON.stringify(json)).not.toContain('base64');
  await saved(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await player.reload();
  await expect(player.locator('.animated-effect')).toHaveCount(1);
  expect((await saved(page)).effects[0].file).toBe(asset);
  expect(errors).toEqual([]);
  await context.setOffline(false);
});

test('SVG imports write real binary assets into the external campaign directory', async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(),
      dir = await root.getDirectoryHandle('Media campaign', { create: true });
    const blob = await (await fetch('/assets/demo-day.svg')).blob();
    const file = await dir.getFileHandle('m_day.svg', { create: true }),
      stream = await file.createWritable();
    await stream.write(blob);
    await stream.close();
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: async () => dir,
    });
  });
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'Media campaign' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.evaluate(() => {
    const original = FileSystemFileHandle.prototype.createWritable;
    (window as any).restoreAssetWrite = () => {
      FileSystemFileHandle.prototype.createWritable = original;
    };
    FileSystemFileHandle.prototype.createWritable = async function (...args) {
      if (this.name.endsWith('.svg'))
        throw new DOMException('Scrittura SVG negata', 'NotAllowedError');
      return original.apply(this, args);
    };
  });
  const p = await point(page, 0.5, 0.5),
    transfer = await page.evaluateHandle(
      (bytes) => {
        const d = new DataTransfer();
        d.items.add(new File([new Uint8Array(bytes)], 'Portale.svg', { type: 'image/svg+xml' }));
        return d;
      },
      [...animatedSvg()],
    );
  await page
    .locator('#stage')
    .dispatchEvent('drop', { dataTransfer: transfer, clientX: p.x, clientY: p.y });
  await transfer.dispose();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await expect(page.locator('#save-status')).toContainText('Salvataggio non riuscito');
  const unchanged = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(),
      dir = await root.getDirectoryHandle('Media campaign');
    const c = JSON.parse(await (await (await dir.getFileHandle('campaign.json')).getFile()).text());
    return c.maps[c.activeMap].effects.length;
  });
  expect(unchanged).toBe(0);
  await page.evaluate(() => (window as any).restoreAssetWrite());
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const bytes = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(),
      dir = await root.getDirectoryHandle('Media campaign');
    const metadata = JSON.parse(
      await (await (await dir.getFileHandle('campaign.json')).getFile()).text(),
    );
    const path = metadata.maps[metadata.activeMap].effects[0].file;
    const effects = await dir.getDirectoryHandle('effects');
    return [
      ...new Uint8Array(
        await (await (await effects.getFileHandle(path.split('/')[1])).getFile()).arrayBuffer(),
      ),
    ];
  });
  expect(Buffer.from(bytes).equals(animatedSvg())).toBe(true);
  const previousMapImage = await page.locator('.map-base-image').getAttribute('src');
  await campaignAction(page, 'open');
  await expect(page.locator('.map-base-image')).not.toHaveAttribute('src', previousMapImage!);
  await expect(page.locator('#toast')).toContainText('«Media campaign» aperta.');
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.locator('.rail [data-action=media]').click();
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Delete.svg', mimeType: 'image/svg+xml', buffer: letter });
  await page.locator('.media-card').click();
  await page.locator('#media-present').click();
  await page.locator('#media-delete').click();
  await page.evaluate(() => {
    const original = FileSystemDirectoryHandle.prototype.removeEntry;
    (window as any).restoreRemove = () =>
      (FileSystemDirectoryHandle.prototype.removeEntry = original);
    FileSystemDirectoryHandle.prototype.removeEntry = async function () {
      throw new DOMException('Eliminazione negata', 'NotAllowedError');
    };
  });
  await page.getByRole('button', { name: 'Elimina file', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('Eliminazione negata');
  await expect(page.locator('[data-action=stop-handout]').first()).toBeVisible();
  await page.evaluate(() => (window as any).restoreRemove());
  await page.getByRole('button', { name: 'Elimina file', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(0);
  await page.locator('#modal [data-action=close-modal]').last().click();
  await campaignAction(page, 'save');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  expect(
    await page.evaluate(async () => {
      const dir = await (
        await (await navigator.storage.getDirectory()).getDirectoryHandle('Media campaign')
      ).getDirectoryHandle('handouts');
      const names: string[] = [];
      for await (const name of (
        dir as FileSystemDirectoryHandle & { keys(): AsyncIterableIterator<string> }
      ).keys())
        names.push(name);
      return names;
    }),
  ).toEqual([]);
  await campaignAction(page, 'open');
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.locator('.rail [data-action=media]').click();
  await expect(page.locator('.media-card')).toHaveCount(0);
});

test('gallery deletion confirms, stops a presented image and persists to cache and export', async ({
  page,
  context,
}) => {
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('.rail [data-action=media]').click();
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Indizio.svg', mimeType: 'image/svg+xml', buffer: letter });
  await expect(page.locator('#media-delete')).toBeDisabled();
  await page.locator('.media-card').click();
  await page.locator('#media-present').click();
  await expect(player.locator('#player-handout')).toBeVisible();
  await page.locator('#media-delete').click();
  await expect(page.locator('#modal')).toContainText('Questa immagine è sulla TV');
  await page.locator('[data-action=cancel-media-delete]').click();
  await expect(page.locator('.media-card')).toHaveCount(1);
  await expect(player.locator('#player-handout')).toBeVisible();
  await page.locator('.media-card').click();
  await page.locator('#media-delete').click();
  await page.getByRole('button', { name: 'Elimina file', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(0);
  await expect(player.locator('#player-handout')).toBeHidden();
  await expect(player.locator('#curtain')).toBeHidden();
  await dismiss(page);
  await saved(page);
  await page.locator('[data-action=campaign-menu]').click();
  const downloading = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const download = await downloading;
  expect(
    [...zipEntries(await readFile((await download.path())!)).keys()].some((p) =>
      p.startsWith('handouts/'),
    ),
  ).toBe(false);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('.rail [data-action=media]').click();
  await expect(page.locator('.media-card')).toHaveCount(0);
});

test('new effects accept SVG only, support CSS animation, and protect assets used by history', async ({
  page,
}) => {
  await ready(page);
  await page.locator('.rail [data-action=media]').click();
  await page.locator('[data-media-mode=effects]').click();
  await page.locator('[data-action=media-import]').click();
  await expect(page.locator('#media-input')).toHaveAttribute('accept', '.svg,image/svg+xml');
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Wrong.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  await expect(page.locator('#toast')).toContainText('SVG valido');
  await expect(page.locator('.media-card')).toHaveCount(0);
  // Both invalid files produce the same toast. Wait for this validation, rather
  // than matching the previous error while the SVG is still being read.
  const invalidSvgReported = page.waitForEvent(
    'console',
    (message) => message.type() === 'error' && message.text().includes('SVG valido'),
  );
  await page.locator('#media-input').setInputFiles({
    name: 'Wrong.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg>broken'),
  });
  await invalidSvgReported;
  await expect(page.locator('#toast')).toContainText('SVG valido');
  await expect(page.locator('.media-card')).toHaveCount(0);
  const css = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><style>@keyframes pulse{from{opacity:1}to{opacity:0.1}}rect{animation:pulse 0.4s infinite alternate}</style><rect width="100" height="100" fill="lime"/></svg>',
  );
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Portale.svg', mimeType: '', buffer: css });
  await expect(page.locator('.media-card')).toHaveCount(1);
  await page.locator('.media-card').click();
  await page.locator('#media-present').click();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  const frames = new Set<string>();
  await expect
    .poll(async () => {
      frames.add((await page.locator('.animated-effect').screenshot()).toString('base64'));
      return frames.size;
    })
    .toBeGreaterThan(1);
  await page.locator('.rail [data-action=media]').click();
  await page.locator('.media-card').click();
  await page.locator('#media-delete').click();
  await expect(page.locator('#toast')).toContainText('Il file è usato');
  await dismiss(page);
  await page.locator('[data-action=undo]').click();
  await expect(page.locator('.animated-effect')).toHaveCount(0);
  await page.locator('.rail [data-action=media]').click();
  await page.locator('.media-card').click();
  await page.locator('#media-delete').click();
  await expect(page.locator('#toast')).toContainText('Il file è usato');
  await dismiss(page);
  await saved(page);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await page.locator('.rail [data-action=media]').click();
  await page.locator('[data-media-mode=effects]').click();
  await page.locator('.media-card').click();
  await page.locator('#media-delete').click();
  await page.getByRole('button', { name: 'Elimina file', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(0);
});

test('ZIP retains gallery animations imported without ever placing them on a map', async ({
  page,
}) => {
  await ready(page);
  await page.locator('.rail [data-action=media]').click();
  await page.locator('[data-media-mode=effects]').click();
  await page
    .locator('#media-input')
    .setInputFiles({ name: 'Unused.svg', mimeType: 'image/svg+xml', buffer: animatedSvg() });
  await expect(page.locator('.media-card')).toHaveCount(1);
  await dismiss(page);
  expect((await saved(page)).effects).toHaveLength(0);
  await page.locator('[data-action=campaign-menu]').click();
  const downloading = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const download = await downloading;
  const entries = zipEntries(await readFile((await download.path())!));
  const path = [...entries.keys()].find((path) => path.startsWith('effects/'))!;
  expect(entries.get(path)!.equals(animatedSvg())).toBe(true);
});

test('portrait, landscape and square images retain natural proportions in gallery thumbnails and previews', async ({
  page,
}) => {
  await ready(page);
  for (const mode of ['handouts', 'effects']) {
    await page.locator('.rail [data-action=media]').click();
    await page.locator(`[data-media-mode=${mode}]`).click();
    await page.locator('#media-input').setInputFiles([
      ...[
        [120, 30, 'wide'],
        [30, 120, 'tall'],
        [60, 60, 'square'],
      ].map(([width, height, name]) => ({
        name: `${name}.svg`,
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#75d691"/></svg>`,
        ),
      })),
    ]);
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const [name, ratio] of [
        ['wide', 4],
        ['tall', 0.25],
        ['square', 1],
      ] as const) {
        const card = page.locator('.media-card').filter({ hasText: name });
        await expect(card).toHaveCount(1);
        await card.click();
        for (const image of [card.locator('img'), page.locator('#media-preview-image')]) {
          await expect
            .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
            .toBeGreaterThan(0);
          await expect
            .poll(async () => {
              const r = (await image.boundingBox())!;
              return r.width / r.height;
            })
            .toBeCloseTo(ratio, 2);
        }
      }
    }
    await page.locator('#modal [data-action=close-modal]').first().click();
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});

test('a large media library scrolls without compressing thumbnails into thin rows', async ({
  page,
}) => {
  await ready(page);
  await page.locator('.rail [data-action=media]').click();
  const existing = await page.locator('.media-card').count();
  await page.locator('#media-input').setInputFiles(
    Array.from({ length: 80 }, (_, i) => ({
      name: `portrait-${String(i).padStart(2, '0')}.svg`,
      mimeType: 'image/svg+xml',
      buffer: letter,
    })),
  );
  await expect(page.locator('.media-card')).toHaveCount(existing + 80);
  for (const [width, height] of [
    [1720, 1150],
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    const gallery = page.locator('.media-gallery');
    await expect.poll(() => gallery.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    const first = page.locator('.media-card').filter({ hasText: 'Portrait 00' });
    const last = page.locator('.media-card').filter({ hasText: 'Portrait 79' });
    for (const card of [first, last]) {
      await card.click();
      const image = card.locator('img');
      await expect.poll(async () => (await image.boundingBox())!.height).toBeGreaterThan(40);
      await expect.poll(async () => (await card.boundingBox())!.height).toBeGreaterThan(80);
      await expect(page.locator('#media-preview-image')).toBeVisible();
    }
  }
});
