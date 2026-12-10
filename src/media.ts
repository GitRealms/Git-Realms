import { escapeHTML as e, titleFromId } from './model.ts';
import { loadImage } from './renderer.ts';
import { onDialogLeave } from './ui.ts';
import type { DirectoryHandle } from './types.ts';

import { safeAssetPath, staticImage } from './media-paths.ts';
import type { MediaMode } from './media-paths.ts';
export type { MediaMode } from './media-paths.ts';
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
export async function validateMedia(blob: Blob, name: string, mode: MediaMode) {
  if (mode === 'effects') {
    const header = await blob.slice(0, 6).text();
    if (!/\.gif$/i.test(name) || !['GIF87a', 'GIF89a'].includes(header))
      throw new Error('Scegli un file GIF valido per l’animazione.');
  } else if (!staticImage(name)) throw new Error('Scegli un’immagine PNG, JPEG, WebP, AVIF o SVG.');
  return loadImage(blob);
}
export function mediaGalleryHTML(files: Map<string, Blob>, mode: MediaMode) {
  const items = mediaFiles(files, mode);
  return `<div class="segmented media-tabs"><button type="button" data-media-mode="handouts" class="${mode === 'handouts' ? 'active' : ''}">Immagini per la TV</button><button type="button" data-media-mode="effects" class="${mode === 'effects' ? 'active' : ''}">Animazioni sulla mappa</button></div><p class="dialog-copy">${mode === 'handouts' ? 'Ritratti, lettere e indizi dalla cartella handouts/. Seleziona un’immagine e premi Mostra sulla TV. Il sipario viene aperto; Torna alla mappa conserva la scena sottostante.' : 'GIF locali dalla cartella effects/. Puoi piazzarle sulla mappa o trascinarle dal computer: restano sotto la nebbia e seguono la proiezione della TV.'}</p><label class="form-field">Cerca<input id="media-search" type="search" placeholder="Nome dell’immagine…" autocomplete="off"></label><div class="media-layout grid gap-4 sm:grid-cols-2"><div class="media-gallery grid grid-cols-2 gap-2">${items.map((item) => `<button type="button" class="media-card rounded-md border border-white/10 bg-shell text-left hover:border-acid/60" data-media-path="${e(item.path)}" ${mode === 'effects' ? 'draggable="true"' : ''}><img alt="" draggable="false" loading="lazy"><strong>${e(item.title)}</strong></button>`).join('')}</div><div class="media-preview flex flex-col gap-3"><div class="media-preview-image"><img id="media-preview-image" alt="Anteprima riservata al Master" hidden></div><p id="media-preview-title" class="source-description">${items.length ? 'Seleziona un’immagine per vederla qui.' : `Nessun file in ${mode}/. Aggiungi immagini dal pulsante qui sotto.`}</p><button type="button" id="media-present" class="button primary" disabled>${mode === 'handouts' ? 'Mostra sulla TV' : 'Piazza sulla mappa'}</button></div></div><p class="empty-state" id="media-empty" hidden>Nessun risultato.</p>`;
}
export function mountMediaGallery(
  modal: HTMLDialogElement,
  files: Map<string, Blob>,
  mode: MediaMode,
  choose: (path: string) => Promise<void>,
  report: (error: unknown) => void,
) {
  const urls: string[] = [];
  let selected: string | null = null,
    busy = false;
  const items = mediaFiles(files, mode);
  const cards = [...modal.querySelectorAll<HTMLButtonElement>('[data-media-path]')];
  const submit = modal.querySelector<HTMLButtonElement>('#media-present')!;
  const preview = modal.querySelector<HTMLImageElement>('#media-preview-image')!;
  const lookup = new Map(items.map((item) => [item.path, item]));
  for (const card of cards) {
    const item = lookup.get(card.dataset.mediaPath!)!;
    const url = URL.createObjectURL(item.blob);
    urls.push(url);
    card.querySelector('img')!.src = url;
    card.addEventListener('click', () => {
      selected = item.path;
      preview.src = url;
      preview.hidden = false;
      modal.querySelector('#media-preview-title')!.textContent = item.title;
      (modal.querySelector('#media-preview-title') as HTMLElement).dataset.userText = 'true';
      submit.disabled = false;
      cards.forEach((c) => c.classList.toggle('current', c === card));
    });
    if (mode === 'effects')
      card.addEventListener('dragstart', (event) => {
        event.dataTransfer?.setData('application/x-gitrealms-effect', item.path);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
        setTimeout(() => modal.close(), 0);
      });
  }
  submit.addEventListener('click', async () => {
    if (!selected || busy) return;
    busy = true;
    submit.disabled = true;
    try {
      await choose(selected);
    } catch (error) {
      report(error);
    } finally {
      busy = false;
      if (submit.isConnected) submit.disabled = false;
    }
  });
  const search = modal.querySelector<HTMLInputElement>('#media-search')!;
  search.addEventListener('input', () => {
    const query = search.value.toLocaleLowerCase('it');
    let count = 0;
    for (const card of cards) {
      card.hidden = !card.textContent!.toLocaleLowerCase('it').includes(query);
      if (!card.hidden) count++;
    }
    (modal.querySelector('#media-empty') as HTMLElement).hidden = count !== 0;
  });
  onDialogLeave(modal, () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    preview.removeAttribute('src');
  });
  search.focus();
}
