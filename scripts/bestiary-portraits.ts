import { readFile, writeFile } from 'node:fs/promises';

// Asset preparation only: no API, image generation or processing at build/runtime.
const path = 'src/data/bestiary-srd51.json';
const pack = JSON.parse(await readFile(path, 'utf8'));
const partial = process.argv.includes('--allow-partial');
let count = 0;
const portraits: Record<string, string> = {};
for (const beast of pack.entries) {
  const slug = beast.id.replace(/^srd51-/, '');
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Invalid creature asset ID');
  try {
    const bytes = await readFile(`public/assets/bestiary/${slug}.webp`);
    if (bytes.length > 1400000) throw new Error(`Portrait too large: ${slug}`);
    portraits[beast.id] = `data:image/webp;base64,${bytes.toString('base64')}`;
    count++;
  } catch (error) {
    if (!partial || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
await writeFile('src/data/bestiary-portraits.json', JSON.stringify(portraits, null, 2) + '\n');
console.log(`Portable portraits: ${count}/${pack.entries.length}`);
