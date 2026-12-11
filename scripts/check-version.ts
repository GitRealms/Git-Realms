import { readFile } from 'node:fs/promises';
import { validatePackageVersion } from './release-policy.ts';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
console.log(`GitRealms version: ${validatePackageVersion(pkg, lock)}`);
