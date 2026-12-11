import { chromium } from '@playwright/test';

// Run after npm run build, with npm run preview serving this checkout.
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(process.env.GITREALMS_BENCHMARK_URL || 'http://localhost:4173');
  await page.locator('#welcome [data-action=demo]').click();
  await page.locator('#save-status[data-status=local]').waitFor();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const result = await page.evaluate(async () => {
    const canvas = document.querySelector('#stage canvas');
    const ctx = canvas.getContext('2d');
    const original = ctx.clearRect.bind(ctx);
    let draws = 0;
    ctx.clearRect = (...args) => {
      draws++;
      original(...args);
    };
    const bounds = canvas.getBoundingClientRect();
    const start = performance.now();
    for (let i = 0; i < 100; i++)
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: bounds.x + bounds.width / 2 + i / 10,
          clientY: bounds.y + bounds.height / 2,
        }),
      );
    const dispatchMs = performance.now() - start;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { events: 100, canvasDraws: draws, dispatchMs: Number(dispatchMs.toFixed(2)) };
  });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
