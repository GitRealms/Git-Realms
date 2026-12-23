import { test, expect, campaignAction, chooseTool, type Page } from './fixtures.ts';
import { dismiss } from './fixtures.ts';
async function ready(page: Page) {
  await page.goto('/');
  await page.locator('#welcome [data-action=demo]').click();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
}
async function cached(page: Page) {
  await page.locator('[data-action=save]').dispatchEvent('click');
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser', {
    timeout: 15000,
  });
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open('gitrealms-local');
      q.onsuccess = () => r(q.result);
    });
    const data = await new Promise<any>((r) => {
      const q = db.transaction('session').objectStore('session').get('current');
      q.onsuccess = () => r(q.result);
    });
    db.close();
    return { campaign: data.campaign, files: [...data.files.keys()] as string[] };
  });
}
async function npc(page: Page) {
  await page.locator('[data-tab=entities]').click();
  await page.locator('[data-entity=creatures][data-id=creature-1]').click();
  await expect(page.locator('#journal-drawer')).toBeVisible();
}
async function point(page: Page, x: number, y: number) {
  const r = (await page.locator('#stage canvas').boundingBox())!;
  const scale = Math.min(r.width / 1500, r.height / 1080) * 0.9;
  return {
    x: r.x + r.width / 2 + (x - 0.5) * 1500 * scale,
    y: r.y + r.height / 2 + (y - 0.5) * 1080 * scale,
  };
}
async function createAt(page: Page, tool: string, x: number, y: number) {
  await chooseTool(page, tool);
  const p = await point(page, x, y);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#journal-drawer')).toBeVisible();
}
const portrait = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#76cfff"/></svg>',
);
async function upload(page: Page, action: string, name: string, mimeType: string, buffer: Buffer) {
  const choose = page.waitForEvent('filechooser');
  await page.locator(`[data-journal-action=${action}]`).click();
  await (await choose).setFiles({ name, mimeType, buffer });
}

test('clicking another map pin switches notebook cards and protects pending edits', async ({
  page,
}) => {
  await ready(page);
  await npc(page);
  const title = page.locator('#journal-name');
  await expect(title).toHaveText('Custode delle rovine');
  const next = await point(page, 0.29, 0.33);

  await page.mouse.move(next.x, next.y);
  await page.mouse.down();
  await page.mouse.move(next.x + 30, next.y + 24);
  await page.mouse.up();
  await expect(title).toHaveText('Custode delle rovine');

  await page.mouse.click(next.x, next.y);
  await expect(title).toHaveText('Ombra del novizio');
  await page.locator('[data-journal-action=close]').click();
  await npc(page);
  const name = page.locator('#journal-drawer [name=name]');
  await name.fill('Bozza NPC');
  await page.mouse.click(next.x, next.y);
  await expect(page.getByRole('dialog', { name: 'Conservare le modifiche?' })).toBeVisible();
  await page.getByRole('button', { name: 'Continua a modificare' }).click();
  await expect(name).toHaveValue('Bozza NPC');

  await page.mouse.click(next.x, next.y);
  await page.getByRole('button', { name: 'Scarta' }).click();
  await expect(title).toHaveText('Ombra del novizio');
  await page.locator('[data-journal-action=close]').click();
  await npc(page);
  await expect(name).toHaveValue('Custode delle rovine');
});

test('legacy NPC opens a readable overlay, edits remain drafts across tabs and Save persists private canonical information', async ({
  page,
  context,
}) => {
  await ready(page);
  const before = (await page.locator('#stage canvas').boundingBox())!;
  await npc(page);
  const after = (await page.locator('#stage canvas').boundingBox())!;
  expect(after).toEqual(before);
  await expect(page.locator('#journal-drawer textarea[name=description]')).toHaveCSS(
    'font-size',
    '16px',
  );
  await page.locator('.rail [data-action=help]').click();
  await dismiss(page);
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(page.locator('#journal-drawer')).toBeVisible();
  const player = await context.newPage();
  await player.addInitScript(() => {
    const ch = new BroadcastChannel('gitrealms-table-v1');
    ch.onmessage = ({ data }) => {
      if (data.state) (window as any).journalState = data.state;
    };
  });
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('#journal-drawer [name=name]').fill('Bram, oste <segreto>');
  await page.locator('#journal-drawer [name=attitude]').selectOption('friendly');
  await page.locator('[data-journal-tab=situation]').click();
  await page.locator('[name=newFact]').fill('Ha una chiave nella tasca interna.');
  await page.locator('[data-journal-tab=sheet]').click();
  await expect(page.locator('#journal-drawer [name=name]')).toHaveValue('Bram, oste <segreto>');
  expect((await cached(page)).campaign.journal).toBeUndefined();
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  const saved = await cached(page);
  const entry = Object.values(saved.campaign.journal)[0] as any;
  expect(entry.name).toBe('Bram, oste <segreto>');
  expect(entry.attitude).toBe('friendly');
  expect(entry.facts[0].text).toContain('tasca interna');
  await expect.poll(() => player.evaluate(() => !!(window as any).journalState)).toBe(true);
  expect(JSON.stringify(await player.evaluate(() => (window as any).journalState))).not.toContain(
    'Bram',
  );
  await page.locator('[data-journal-action=close]').click();
  await page.reload();
  await npc(page);
  await expect(page.locator('#journal-name')).toHaveText('Bram, oste <segreto>');
  await page.locator('[data-journal-tab=situation]').click();
  await expect(page.locator('[data-journal-fact]')).toHaveValue(
    'Ha una chiave nella tasca interna.',
  );
});

test('new map owners cancel without ghosts; NPC records can be reused by NPC pins with atomic undo and redo', async ({
  page,
}) => {
  await ready(page);
  await createAt(page, 'creature', 0.2, 0.7);
  await page.locator('#journal-drawer [name=name]').fill('Da annullare');
  await page.locator('[data-journal-action=cancel]').click();
  expect((await cached(page)).campaign.maps['01_santuario'].creatures).toHaveLength(2);
  await createAt(page, 'creature', 0.2, 0.7);
  await page.locator('#journal-drawer [name=name]').fill('Bram');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  let saved = await cached(page);
  const id = Object.keys(saved.campaign.journal)[0];
  expect(saved.campaign.maps['01_santuario'].creatures).toHaveLength(3);
  await page.locator('[data-action=undo]').click();
  saved = await cached(page);
  expect(saved.campaign.journal[id]).toBeUndefined();
  expect(saved.campaign.maps['01_santuario'].creatures).toHaveLength(2);
  await page.locator('[data-action=redo]').click();
  saved = await cached(page);
  expect(saved.campaign.journal[id].name).toBe('Bram');
  await createAt(page, 'pin', 0.35, 0.8);
  await expect(page.locator(`#journal-binding option[value="${id}"]`)).toHaveCount(0);
  await page.locator('[data-journal-action=cancel]').click();
  await createAt(page, 'creature', 0.35, 0.8);
  await page.locator('#journal-binding').selectOption(id);
  await expect(page.locator('#journal-name')).toHaveText('Bram');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  saved = await cached(page);
  expect(Object.keys(saved.campaign.journal)).toHaveLength(1);
  expect(saved.campaign.maps['01_santuario'].creatures.at(-1).journalId).toBe(id);
  await page.locator('#journal-drawer [name=name]').fill('Bram rinominato');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-action=close]').click();
  await page.locator('[data-tab=entities]').click();
  await expect(page.locator('[data-entity=creatures]').last()).toContainText('Bram rinominato');
});

test('files attached from a sheet are draft-only until Save and only explicit presentation reaches Player', async ({
  page,
  context,
}) => {
  await ready(page);
  await npc(page);
  await upload(page, 'portrait-upload', 'portrait.svg', 'image/svg+xml', portrait);
  await expect(page.locator('.journal-portrait img')).toBeVisible();
  expect((await cached(page)).files.filter((f: string) => f.startsWith('handouts/'))).toHaveLength(
    0,
  );
  await page.locator('[data-journal-action=cancel]').click();
  await expect(page.locator('.journal-portrait img')).toHaveCount(0);
  await upload(page, 'portrait-upload', 'portrait.svg', 'image/svg+xml', portrait);
  await expect(page.locator('.journal-portrait img')).toBeVisible();
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await expect(player.locator('#player-handout')).toBeHidden();
  await page.locator('[data-journal-action=portrait-present]').click();
  await expect(player.locator('#player-handout img')).toBeVisible();
  await page.locator('[data-action=stop-handout]').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  await page.locator('[data-journal-tab=materials]').click();
  await upload(page, 'materials-upload', 'letter.svg', 'image/svg+xml', portrait);
  await expect(page.locator('.journal-material')).toHaveCount(1);
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  const saved = await cached(page);
  expect(saved.files.filter((f: string) => f.startsWith('handouts/'))).toHaveLength(2);
  await page.locator('.journal-material [data-journal-action^="present:"]').click();
  await expect(player.locator('#player-handout img')).toBeVisible();
  await page.locator('[data-journal-action=close]').click();
  await page.reload();
  await npc(page);
  await page.locator('[data-journal-tab=materials]').click();
  await expect(page.locator('.journal-material')).toHaveCount(1);
  await page.locator('[data-journal-action=close]').click();
  await page.locator('[data-action=campaign-menu]').click();
  const download = page.waitForEvent('download');
  await page.locator('[data-action=export]').click();
  const path = (await (await download).path())!;
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(path);
  expect(bytes.includes(Buffer.from('portrait.svg'))).toBe(true);
  expect(bytes.includes(Buffer.from('letter.svg'))).toBe(true);
});

test('unsaved changes guard navigation, links and search work, and the drawer fits 15-inch and narrow windows', async ({
  page,
}) => {
  await ready(page);
  await npc(page);
  await page.locator('#journal-drawer [name=name]').fill('Oste');
  await page.locator('[data-journal-action=close]').click();
  await expect(page.locator('.journal-dialog')).toBeVisible();
  await page.locator('.journal-dialog [data-journal-action=stay]').click();
  await expect(page.locator('#journal-drawer')).toBeVisible();
  await page.locator('[data-journal-action=close]').click();
  await page.locator('.journal-dialog [data-journal-action=save]').click();
  await expect(page.locator('#journal-drawer')).toBeHidden();
  await page.keyboard.press('ControlOrMeta+k');
  await page.locator('#journal-search').fill('Oste');
  await expect(page.locator('.journal-relation[data-journal-row]')).toHaveCount(1);
  await page.locator('.journal-relation[data-journal-row]').click();
  await page.locator('[data-journal-action=index]').click();
  await page.locator('[data-journal-action="new:place"]').click();
  await page.locator('#journal-drawer [name=name]').fill('Locanda');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-tab=links]').click();
  await page.locator('[data-journal-action=links-add]').click();
  await page.locator('.journal-dialog [data-journal-pick-link]').click();
  await page.locator('[data-journal-reason]').fill('Il suo oste');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-open]').click();
  await expect(page.locator('#journal-name')).toHaveText('Oste');
  await page.locator('[data-journal-action=back]').click();
  await expect(page.locator('#journal-name')).toHaveText('Locanda');
  for (const [width, height] of [
    [1440, 800],
    [1280, 720],
    [1024, 640],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const id of ['#journal-drawer', '#journal-save', '#journal-tabs']) {
      const b = (await page.locator(id).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(width + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(height + 1);
    }
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.locator('#language-select').selectOption('en');
  await expect(page.locator('#journal-name')).toHaveText('Locanda');
  await page.locator('[data-journal-tab=sheet]').click();
  await expect(page.locator('#journal-drawer [name=name]')).toHaveValue('Locanda');
  await page.screenshot({ path: 'test-results/journal-desktop.png' });
});

function pdf() {
  const content = 'BT /F1 22 Tf 72 700 Td (Lettera del guado) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (const [i, obj] of objects.entries()) {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  }
  const start = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
    .join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(out);
}
test('PDFs attached to an NPC write native files, reconnect on Player and remain protected while referenced', async ({
  page,
  context,
}) => {
  await ready(page);
  await page.evaluate(async () => {
    const dir = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('Journal campaign', { create: true });
    const blob = await (await fetch('/assets/demo-day.svg')).blob();
    const stream = await (await dir.getFileHandle('m_day.svg', { create: true })).createWritable();
    await stream.write(blob);
    await stream.close();
    Object.defineProperty(window, 'showDirectoryPicker', {
      configurable: true,
      value: async () => dir,
    });
  });
  await campaignAction(page, 'open');
  await page.locator('.library-choice').filter({ hasText: 'Journal campaign' }).click();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  await createAt(page, 'creature', 0.4, 0.6);
  await page.locator('#journal-drawer [name=name]').fill('Oste');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await page.locator('[data-journal-tab=materials]').click();
  await upload(page, 'materials-upload', 'wrong.pdf', 'application/pdf', Buffer.from('not a PDF'));
  await expect(page.locator('#toast')).toContainText('PDF non valido');
  await expect(page.locator('.journal-material')).toHaveCount(0);
  await upload(page, 'materials-upload', 'letter.pdf', 'application/pdf', pdf());
  await expect(page.locator('.journal-material')).toHaveCount(1);
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  await expect(page.locator('#save-status')).toContainText('Salvato su disco');
  const disk = await page.evaluate(async () => {
    const dir = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('Journal campaign');
    const campaign = JSON.parse(
      await (await (await dir.getFileHandle('campaign.json')).getFile()).text(),
    );
    const entry = Object.values(campaign.journal)[0] as any;
    const f = await (
      await (
        await dir.getDirectoryHandle('handouts')
      ).getFileHandle(entry.materials[0].split('/')[1])
    ).getFile();
    return { campaign, bytes: [...new Uint8Array(await f.arrayBuffer())] };
  });
  expect(Buffer.from(disk.bytes).equals(pdf())).toBe(true);
  expect(disk.campaign.version).toBe(2);
  const player = await context.newPage();
  await player.goto('/?view=player');
  await expect(player.locator('#curtain')).toBeHidden();
  await page.locator('.journal-material [data-journal-action^="present:"]').click();
  await expect(player.locator('#player-handout iframe')).toBeVisible();
  await player.reload();
  await expect(player.locator('#player-handout iframe')).toBeVisible();
  await page.locator('[data-action=stop-handout]').click();
  await expect(player.locator('#player-handout')).toBeHidden();
  await page.locator('.rail [data-action=media]').click();
  await page.locator('.media-card').click();
  await expect(page.locator('.media-pdf')).toBeVisible();
  await page.locator('#media-delete').click();
  await expect(page.locator('#toast')).toContainText('Il file è usato');
});

test('removing a profile preserves map pins and files, undo restores references, and profiles reopen offline', async ({
  page,
  context,
}) => {
  await ready(page);
  await npc(page);
  await page.locator('#journal-drawer [name=name]').fill('Oste persistente');
  await page.locator('#journal-save').click();
  await expect(page.locator('#journal-save')).toBeDisabled();
  const before = await cached(page);
  const id = Object.keys(before.campaign.journal)[0];
  await page.locator('summary').filter({ hasText: 'Gestione scheda' }).click();
  await page.locator('[data-journal-action=delete-entry]').click();
  await page.locator('[data-journal-action=confirm-delete]').click();
  await expect(page.locator('#journal-drawer')).toBeHidden();
  let saved = await cached(page);
  expect(saved.campaign.journal[id]).toBeUndefined();
  expect(saved.campaign.maps['01_santuario'].creatures).toHaveLength(2);
  expect(saved.campaign.maps['01_santuario'].creatures[0].journalId).toBeUndefined();
  await page.locator('[data-action=undo]').click();
  saved = await cached(page);
  expect(saved.campaign.journal[id].name).toBe('Oste persistente');
  expect(saved.campaign.maps['01_santuario'].creatures[0].journalId).toBe(id);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator('#save-status')).toContainText('Backup locale del browser');
  await context.setOffline(true);
  await page.reload();
  await npc(page);
  await expect(page.locator('#journal-name')).toHaveText('Oste persistente');
  await context.setOffline(false);
});
