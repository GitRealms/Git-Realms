import { escapeHTML as e } from '../../domain/model.ts';
import { canvasBlob, loadImage } from './renderer.ts';
import type { Session } from '../../domain/types.ts';
import { onDialogLeave } from '../../ui/ui.ts';

const thumbnails = new WeakMap<Blob, Promise<Blob>>();
async function thumbnail(file: Blob) {
  if (!thumbnails.has(file))
    thumbnails.set(
      file,
      (async () => {
        const image = await loadImage(file);
        const canvas = document.createElement('canvas');
        const scale = Math.min(240 / image.width, 160 / image.height, 1);
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvasBlob(canvas);
      })(),
    );
  return thumbnails.get(file)!;
}
export function mapBrowserHTML(session: Session) {
  return `<label class="form-field">Cerca per nome o file<input id="map-search" type="search" placeholder="Es. taverna, cripta, 03…" autocomplete="off"></label><p class="source-description" id="map-results"></p><div class="map-gallery grid grid-cols-2 gap-3 sm:grid-cols-3">${session.infos
    .map((info) => {
      const map = session.campaign.maps[info.id];
      return `<div class="map-card-wrap"><button type="button" class="map-card flex flex-col overflow-hidden rounded-lg border border-white/10 bg-shell text-left transition-colors hover:border-acid/60 focus-visible:outline-acid ${info.id === session.campaign.activeMap ? 'current' : ''}" data-map-id="${e(info.id)}" aria-current="${info.id === session.campaign.activeMap}"><span class="map-thumb grid aspect-[3/2] w-full place-items-center overflow-hidden bg-black/20"><img alt="" decoding="async" hidden></span><strong>${e(map.title)}</strong><small>${e(info.id)} · ${map.sources.day && map.sources.night ? 'Giorno / Notte' : map.sources.day ? 'Giorno' : 'Notte'}</small></button><button type="button" class="text-button map-delete" data-delete-map-id="${e(info.id)}">Elimina mappa</button></div>`;
    })
    .join(
      '',
    )}</div><p class="empty-state" id="map-no-results" hidden>Nessuna mappa corrisponde alla ricerca.</p>`;
}
export function mountMapBrowser(
  modal: HTMLDialogElement,
  session: Session,
  choose: (id: string) => Promise<void>,
  remove: (id: string) => Promise<void>,
  report: (error: unknown) => void,
) {
  const cards = [...modal.querySelectorAll<HTMLButtonElement>('[data-map-id]')];
  const search = modal.querySelector<HTMLInputElement>('#map-search')!;
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('it');
  const filter = () => {
    const query = normalize(search.value.trim());
    let count = 0;
    for (const card of cards) {
      card.hidden = !normalize(card.textContent || '').includes(query);
      if (!card.hidden) count++;
    }
    modal.querySelector('#map-results')!.textContent = `${count} / ${cards.length} mappe`;
    (modal.querySelector('#map-no-results') as HTMLElement).hidden = count !== 0;
  };
  search.addEventListener('input', filter);
  filter();
  search.focus();
  let closed = false,
    choosing = false;
  const urls: string[] = [];
  onDialogLeave(modal, () => {
    closed = true;
    urls.forEach((url) => URL.revokeObjectURL(url));
  });
  for (const card of cards)
    card.addEventListener('click', async () => {
      if (choosing) return;
      choosing = true;
      try {
        await choose(card.dataset.mapId!);
        modal.close();
      } catch (error) {
        report(error);
      } finally {
        choosing = false;
      }
    });
  for (const button of modal.querySelectorAll<HTMLButtonElement>('[data-delete-map-id]'))
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (choosing) return;
      choosing = true;
      try {
        await remove(button.dataset.deleteMapId!);
      } catch (error) {
        report(error);
      } finally {
        choosing = false;
      }
    });
  const queue = [...cards];
  // Decode only two originals at a time; the gallery retains small PNG thumbnails.
  const worker = async () => {
    while (queue.length && !closed) {
      const card = queue.shift()!;
      const map = session.campaign.maps[card.dataset.mapId!];
      const file = session.files.get((map.sources.day || map.sources.night)!);
      if (!file) continue;
      try {
        const blob = await thumbnail(file);
        if (closed) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const image = card.querySelector('img')!;
        image.src = url;
        image.hidden = false;
      } catch {
        card.querySelector('.map-thumb')!.textContent = 'Anteprima non disponibile';
      }
    }
  };
  void Promise.all([worker(), worker()]);
}
