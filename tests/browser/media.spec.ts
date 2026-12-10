import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';

// Two uniform-color frames, with a clear code before each pixel to keep LZW codes 3 bits wide.
function animatedGif() {
  const bytes: number[] = [
    ...Buffer.from('GIF89a'),
    20,
    0,
    20,
    0,
    128,
    0,
    0,
    255,
    0,
    255,
    0,
    255,
    255,
    33,
    255,
    11,
    ...Buffer.from('NETSCAPE2.0'),
    3,
    1,
    0,
    0,
    0,
  ];
  for (const color of [0, 1]) {
    bytes.push(33, 249, 4, 0, 12, 0, 0, 0, 44, 0, 0, 0, 0, 20, 0, 20, 0, 0, 2);
    const codes: number[] = [];
    for (let i = 0; i < 400; i++) codes.push(4, color);
    codes.push(5);
    const data: number[] = [];
    let value = 0,
      bits = 0;
    for (const code of codes) {
      value |= code << bits;
      bits += 3;
      while (bits >= 8) {
        data.push(value & 255);
        value >>>= 8;
        bits -= 8;
      }
    }
    if (bits) data.push(value & 255);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      bytes.push(block.length, ...block);
    }
    bytes.push(0);
  }
  bytes.push(59);
  return Buffer.from(bytes);
}
const letter = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><rect width="320" height="480" fill="#dfd5ad"/><text x="30" y="100" font-size="30" fill="#222">Il sigillo</text></svg>',
);
async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
}
async function saved(page: Page) {
  await page.locator('[data-action=save]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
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
async function dropGif(page: Page, x = 0.25, y = 0.25) {
  const p = await point(page, x, y);
  const transfer = await page.evaluateHandle(
    (bytes) => {
      const d = new DataTransfer();
      d.items.add(new File([new Uint8Array(bytes)], 'Fuoco.gif', { type: 'image/gif' }));
      return d;
    },
    [...animatedGif()],
  );
  await page
    .locator('#stage')
    .dispatchEvent('drop', { dataTransfer: transfer, clientX: p.x, clientY: p.y });
  await transfer.dispose();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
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
  const metadata = await saved(page);
  await page.locator('[data-action=curtain]').click();
  await page.locator('.campaign-status [data-action=media]').click();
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
  expect((await player.locator('#player-handout img').boundingBox())!.height).toBe(1000);
  expect(await pixel(player, 0, 0.5)).toBe('0,0,0');
  expect(await pixel(player, 0.5, 0.5)).toBe('223,213,173');
  await player.reload();
  await expect(player.locator('#player-handout')).toBeVisible();
  await page.locator('#modal [data-action=stop-handout]').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  expect((await player.locator('#stage').screenshot()).equals(before)).toBe(true);
  await page.keyboard.press('Escape');
  expect(await saved(page)).toEqual(metadata);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Salvato nel browser');
  await page.locator('.campaign-status [data-action=media]').click();
  await page.locator('.media-card').click();
  await page.locator('#media-present').click();
  await expect(player.locator('#player-handout')).toBeVisible();
  await page.screenshot({ path: 'test-results/handouts-master.png', fullPage: true });
  await player.screenshot({ path: 'test-results/handout-player.png' });
  await page.keyboard.press('Escape');
  await page.locator('[data-action=campaign-menu]').click();
  const downloaded = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const output = await downloaded;
  const zip = zipEntries(await readFile((await output.path())!));
  const handoutFile = [...zip.keys()].find((path) => path.startsWith('handouts/'))!;
  expect(zip.get(handoutFile)!.equals(letter)).toBe(true);
  await context.setOffline(false);
});

test('GIFs animate below fog, drag and resize, remain anchored to the locked TV and survive export/reload', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  const player = await context.newPage();
  await player.goto('/index.html?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await dropGif(page);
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
  const end = await point(page, 0.35, 0.28);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  let state = await saved(page);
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
  await page.locator('[data-action=effect-visible]').click();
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
  expect(zip.get(asset)!.equals(animatedGif())).toBe(true);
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

test('GIF imports write real binary assets into the external campaign directory', async ({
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
  await page.locator('header [data-action=open]').click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await page.evaluate(() => {
    const original = FileSystemFileHandle.prototype.createWritable;
    (window as any).restoreAssetWrite = () => {
      FileSystemFileHandle.prototype.createWritable = original;
    };
    FileSystemFileHandle.prototype.createWritable = async function (...args) {
      if (this.name.endsWith('.gif'))
        throw new DOMException('Scrittura GIF negata', 'NotAllowedError');
      return original.apply(this, args);
    };
  });
  const p = await point(page, 0.5, 0.5),
    transfer = await page.evaluateHandle(
      (bytes) => {
        const d = new DataTransfer();
        d.items.add(new File([new Uint8Array(bytes)], 'Portale.gif', { type: 'image/gif' }));
        return d;
      },
      [...animatedGif()],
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
  await page.locator('[data-action=save]').click();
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
  expect(Buffer.from(bytes).equals(animatedGif())).toBe(true);
  await page.locator('header [data-action=open]').click();
  await expect(page.locator('.animated-effect')).toHaveCount(1);
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
});
