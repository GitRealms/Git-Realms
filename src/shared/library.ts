import { staticImage } from '../features/media/media-paths.ts';
import type { DirectoryHandle } from '../domain/types.ts';

export interface CampaignFolder {
  handle: DirectoryHandle;
  path: string;
  name: string;
}
const skipped = new Set([
  '.git',
  '.github',
  'node_modules',
  'state',
  'dist',
  'handouts',
  'effects',
]);

/** A source can be a campaign itself or a collection of campaign/area folders. */
export async function discoverCampaigns(root: DirectoryHandle): Promise<CampaignFolder[]> {
  const found: CampaignFolder[] = [];
  let visited = 0;
  async function visit(handle: DirectoryHandle, path: string, depth: number) {
    if (++visited > 500)
      throw new Error(
        'La sorgente contiene più di 500 cartelle. Scegli una cartella più specifica.',
      );
    const entries = [];
    for await (const pair of handle.entries()) entries.push(pair);
    let hasMaps = entries.some(([name, entry]) => entry.kind === 'file' && staticImage(name));
    const maps = entries.find(([name, entry]) => name === 'maps' && entry.kind === 'directory');
    if (maps && maps[1].kind === 'directory') {
      for await (const [name, entry] of maps[1].entries()) {
        if (entry.kind === 'file' && staticImage(name)) {
          hasMaps = true;
          break;
        }
      }
    }
    if (hasMaps) {
      found.push({ handle, path, name: handle.name });
      return;
    }
    if (depth >= 4) return;
    for (const [name, entry] of entries) {
      if (entry.kind === 'directory' && !name.startsWith('.') && !skipped.has(name))
        await visit(entry, path ? `${path}/${name}` : name, depth + 1);
    }
  }
  await visit(root, '', 0);
  return found.sort((a, b) => a.path.localeCompare(b.path, 'it', { numeric: true }));
}

/** Same collection behavior for webkitdirectory, without writable directory handles. */
export function discoverImported(files: FileList) {
  const all = new Map<string, Blob>();
  for (const file of files) all.set(file.webkitRelativePath.split('/').slice(1).join('/'), file);
  const paths = new Set<string>();
  for (const path of all.keys()) {
    if (
      !staticImage(path) ||
      path.split('/').some((part) => skipped.has(part) || part.startsWith('.'))
    )
      continue;
    const parts = path.split('/').slice(0, -1);
    if (parts.at(-1) === 'maps') parts.pop();
    paths.add(parts.join('/'));
  }
  return (
    [...paths]
      // Match native discovery: a campaign owns its nested archives and illustrations.
      .filter((path) => {
        if (path && paths.has('')) return false;
        let parent = path;
        while (parent.includes('/')) {
          parent = parent.slice(0, parent.lastIndexOf('/'));
          if (paths.has(parent)) return false;
        }
        return true;
      })
      .sort((a, b) => a.localeCompare(b, 'it', { numeric: true }))
      .map((path) => ({
        path,
        name:
          path.split('/').pop() ||
          files[0]?.webkitRelativePath.split('/')[0] ||
          'Campagna importata',
        files: new Map(
          [...all]
            .filter(([key]) => !path || key.startsWith(path + '/'))
            .map(([key, blob]) => [path ? key.slice(path.length + 1) : key, blob]),
        ),
      }))
  );
}
