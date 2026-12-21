import { titleFromId } from '../../domain/model.ts';
import { loadImage } from '../maps/renderer.ts';
import type { DirectoryHandle } from '../../domain/types.ts';
import { safeAssetPath, staticImage } from './media-paths.ts';
import type { MediaMode } from './media-paths.ts';

export function mediaFiles(files: Map<string, Blob>, mode: MediaMode) {
  return [...files]
    .filter(([path]) => safeAssetPath(path, mode))
    .map(([path, blob]) => {
      let name = path
        .split('/')
        .pop()!
        .replace(/^[\da-f-]{36}_/i, '');
      try {
        name = decodeURIComponent(name);
      } catch {
        /* Literal percent signs in filenames remain readable. */
      }
      return { path, blob, title: titleFromId(name.replace(/\.[^.]+$/, '')) };
    })
    .sort(
      (a, b) =>
        a.title.localeCompare(b.title, 'it', { numeric: true }) ||
        a.path.localeCompare(b.path, 'it', { numeric: true }),
    );
}
export async function readMediaDirectory(
  handle: DirectoryHandle,
  mode: MediaMode,
): Promise<Map<string, Blob>> {
  let directory: DirectoryHandle;
  try {
    directory = await handle.getDirectoryHandle(mode);
  } catch (error) {
    if ((error as Error).name === 'NotFoundError') return new Map();
    throw error;
  }
  const files = new Map<string, Blob>();
  let visited = 0;
  const visit = async (dir: DirectoryHandle, prefix: string, depth: number) => {
    if (++visited > 500)
      throw new Error('Troppi media: organizza la cartella in meno di 500 sottocartelle.');
    for await (const [name, entry] of dir.entries()) {
      if (name.startsWith('.')) continue;
      const path = `${prefix}/${name}`;
      if (entry.kind === 'file' && safeAssetPath(path, mode))
        files.set(path, await entry.getFile());
      else if (entry.kind === 'directory' && depth < 4) await visit(entry, path, depth + 1);
    }
  };
  await visit(directory, mode, 0);
  return files;
}
export function validateMedia(blob: Blob, name: string, mode: 'effects'): Promise<HTMLImageElement>;
export function validateMedia(
  blob: Blob,
  name: string,
  mode: MediaMode,
): Promise<HTMLImageElement | undefined>;
export async function validateMedia(blob: Blob, name: string, mode: MediaMode) {
  if (mode === 'effects') {
    if (/\.svg$/i.test(name)) {
      const doc = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml');
      if (
        doc.querySelector('parsererror') ||
        doc.documentElement.localName !== 'svg' ||
        doc.documentElement.namespaceURI !== 'http://www.w3.org/2000/svg'
      )
        throw new Error('Scegli un file SVG valido per l’animazione.');
      blob = blob.slice(0, blob.size, 'image/svg+xml');
    } else {
      // Existing campaigns can still place their original GIF assets.
      const header = await blob.slice(0, 6).text();
      if (!/\.gif$/i.test(name) || !['GIF87a', 'GIF89a'].includes(header))
        throw new Error('Scegli un file SVG valido per l’animazione.');
    }
  } else if (/\.pdf$/i.test(name)) {
    if (!(await blob.slice(0, 1024).text()).includes('%PDF-'))
      throw new Error('Documento PDF non valido.');
    return;
  } else if (!staticImage(name)) throw new Error('Scegli un’immagine PNG, JPEG, WebP, AVIF o SVG.');
  return loadImage(blob);
}
