import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { execFileSync } from 'node:child_process';
import pkg from './package.json';

function revision() {
  if (/^[0-9a-f]{40,64}$/i.test(process.env.GITHUB_SHA || ''))
    return process.env.GITHUB_SHA!.slice(0, 7);
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'local';
  }
}

export default defineConfig({
  plugins: [tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_REVISION__: JSON.stringify(revision()),
  },
});
