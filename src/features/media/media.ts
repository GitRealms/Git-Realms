import { escapeHTML as e } from '../../domain/model.ts';
import { onDialogLeave } from '../../ui/ui.ts';
import { mediaFiles } from './media-assets.ts';
import type { MediaMode } from './media-paths.ts';
export { mediaFiles, readMediaDirectory, validateMedia } from './media-assets.ts';
export type { MediaMode } from './media-paths.ts';

export function mediaGalleryHTML(files: Map<string, Blob>, mode: MediaMode) {
  const items = mediaFiles(files, mode);
  return `<div class="segmented media-tabs"><button type="button" data-media-mode="handouts" class="${mode === 'handouts' ? 'active' : ''}">Immagini per la TV</button><button type="button" data-media-mode="effects" class="${mode === 'effects' ? 'active' : ''}">Animazioni sulla mappa</button></div><p class="dialog-copy">${mode === 'handouts' ? 'Ritratti, lettere, PDF e indizi dalla cartella handouts/. Seleziona un’immagine e premi Mostra sulla TV. L’immagine appare in un pop-up sopra la mappa. Il sipario viene aperto; Torna alla mappa chiude il pop-up.' : 'SVG animate locali dalla cartella effects/. Puoi piazzarle sulla mappa o trascinarle dal computer: restano sotto la nebbia e seguono la proiezione della TV.'}</p><label class="form-field">Cerca<input id="media-search" type="search" placeholder="Nome dell’immagine…" autocomplete="off"></label><div class="media-layout grid gap-4 sm:grid-cols-2"><div class="media-gallery grid grid-cols-2 gap-2">${items.map((item) => `<button type="button" class="media-card rounded-md border border-white/10 bg-shell text-left hover:border-acid/60" data-media-path="${e(item.path)}" ${mode === 'effects' ? 'draggable="true"' : ''}>${/\.pdf$/i.test(item.path) ? '<span class="journal-file-icon">PDF</span>' : '<span class="media-thumbnail"><img alt="" draggable="false" loading="lazy"></span>'}<strong>${e(item.title)}</strong></button>`).join('')}</div><div class="media-preview flex flex-col gap-3"><div class="media-preview-image"><img id="media-preview-image" alt="Anteprima riservata al Master" hidden></div><p id="media-preview-title" class="source-description">${items.length ? 'Seleziona un’immagine per vederla qui.' : `Nessun file in ${mode}/. Aggiungi immagini dal pulsante qui sotto.`}</p><button type="button" id="media-present" class="button primary" disabled>${mode === 'handouts' ? 'Mostra sulla TV' : 'Piazza sulla mappa'}</button><button type="button" id="media-delete" class="button" disabled>Elimina file</button></div></div><p class="empty-state" id="media-empty" hidden>Nessun risultato.</p>`;
}
export function mountMediaGallery(
  modal: HTMLDialogElement,
  files: Map<string, Blob>,
  mode: MediaMode,
  choose: (path: string) => Promise<void>,
  report: (error: unknown) => void,
  remove: (path: string) => void,
) {
  const urls: string[] = [];
  let selected: string | null = null,
    busy = false;
  const items = mediaFiles(files, mode);
  const cards = [...modal.querySelectorAll<HTMLButtonElement>('[data-media-path]')];
  const submit = modal.querySelector<HTMLButtonElement>('#media-present')!;
  const deleteButton = modal.querySelector<HTMLButtonElement>('#media-delete')!;
  const preview = modal.querySelector<HTMLImageElement>('#media-preview-image')!;
  let pdf: HTMLIFrameElement | null = null;
  const lookup = new Map(items.map((item) => [item.path, item]));
  for (const card of cards) {
    const item = lookup.get(card.dataset.mediaPath!)!;
    const url = URL.createObjectURL(item.blob);
    urls.push(url);
    const thumbnail = card.querySelector('img');
    if (thumbnail) thumbnail.src = url;
    card.addEventListener('click', () => {
      selected = item.path;
      pdf?.remove();
      pdf = null;
      preview.hidden = /\.pdf$/i.test(item.path);
      if (!preview.hidden) preview.src = url;
      else {
        preview.removeAttribute('src');
        pdf = document.createElement('iframe');
        pdf.className = 'media-pdf';
        pdf.title = 'Anteprima documento';
        pdf.src = url;
        preview.parentElement!.append(pdf);
      }
      modal.querySelector('#media-preview-title')!.textContent = item.title;
      (modal.querySelector('#media-preview-title') as HTMLElement).dataset.userText = 'true';
      submit.disabled = false;
      deleteButton.disabled = false;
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
    deleteButton.disabled = true;
    try {
      await choose(selected);
    } catch (error) {
      report(error);
    } finally {
      busy = false;
      if (submit.isConnected) submit.disabled = false;
      if (deleteButton.isConnected) deleteButton.disabled = false;
    }
  });
  deleteButton.addEventListener('click', () => {
    if (selected && !busy) remove(selected);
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
    pdf?.remove();
    urls.forEach((url) => URL.revokeObjectURL(url));
    preview.removeAttribute('src');
  });
  search.focus();
}
