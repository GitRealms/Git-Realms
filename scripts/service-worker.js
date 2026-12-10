import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/^dist\//, ''))
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(await readFile(`dist/${file}`));
const version = hash.digest('hex').slice(0, 12);
let worker = await readFile('public/sw.js', 'utf8');
worker = worker
  .replace("'gitrealms-development'", `'gitrealms-${version}'`)
  .replace("['./', './index.html']", JSON.stringify(['./', ...files.map((file) => `./${file}`)]));
await writeFile('dist/sw.js', worker);
console.log(`Offline shell: ${files.length} file · ${version}`);
