import { groupMapFiles, newMap, titleFromId, uid } from '../../domain/model.ts';
import { staticImage, imageBlob } from '../media/media-paths.ts';
import { loadImage } from './renderer.ts';
import { onDialogLeave } from '../../ui/ui.ts';
import type { MapInfo, MapState } from '../../domain/types.ts';

export interface ImportedMap {
  info: MapInfo;
  map: MapState;
  files: Map<string, Blob>;
}
export async function prepareMapImport(
  title: string,
  day: File | null,
  night: File | null,
): Promise<ImportedMap> {
  if (!day && !night) throw new Error('Carica almeno un’immagine: giorno oppure notte.');
  if (!title.trim() || title.trim().length > 100)
    throw new Error('Inserisci un nome per la mappa, fino a 100 caratteri.');
  const id = uid(),
    files = new Map<string, Blob>();
  const sizes = await Promise.all(
    (
      [
        ['day', day],
        ['night', night],
      ] as const
    ).map(async ([phase, file]) => {
      if (!file) return null;
      if (!staticImage(file.name))
        throw new Error('Scegli un’immagine PNG, JPEG, WebP, AVIF o SVG.');
      const blob = imageBlob(file, file.name);
      const image = await loadImage(blob);
      files.set(`maps/${id}_${phase}.${file.name.split('.').pop()!.toLowerCase()}`, blob);
      return [image.naturalWidth, image.naturalHeight];
    }),
  );
  if (day && night && JSON.stringify(sizes[0]) !== JSON.stringify(sizes[1]))
    throw new Error('Le varianti giorno e notte devono avere le stesse dimensioni.');
  const info = groupMapFiles(files)[0];
  info.title = title.trim();
  return { info, map: newMap(info), files };
}

export function mapImportDialog(
  modal: HTMLDialogElement,
  show: (title: string, content: string, actions: string) => void,
  commit: (imported: ImportedMap) => Promise<void>,
) {
  show(
    'Carica mappe',
    '<p class="dialog-copy">Aggiungi una mappa alla campagna aperta. Giorno e notte sono facoltativi: carica almeno una versione. Se le carichi entrambe, devono avere le stesse dimensioni.</p><label class="form-field">Nome della mappa<input name="mapTitle" maxlength="100" required autocomplete="off"></label><div class="form-grid"><label class="form-field">Giorno (facoltativo)<input name="mapDay" type="file" accept=".png,.jpg,.jpeg,.webp,.avif,.svg"></label><label class="form-field">Notte (facoltativo)<input name="mapNight" type="file" accept=".png,.jpg,.jpeg,.webp,.avif,.svg"></label></div><p class="source-description">Le mappe già presenti restano disponibili. La nuova mappa parte coperta dalla nebbia.</p><p id="map-import-error" class="wizard-error" role="alert" hidden></p>',
    '<button type="button" class="button" data-action="close-modal">Annulla</button><button type="submit" class="button primary">Carica mappa</button>',
  );
  const form = modal.querySelector<HTMLFormElement>('form')!;
  const title = form.querySelector<HTMLInputElement>('[name=mapTitle]')!;
  const day = form.querySelector<HTMLInputElement>('[name=mapDay]')!;
  const night = form.querySelector<HTMLInputElement>('[name=mapNight]')!;
  const error = form.querySelector<HTMLElement>('#map-import-error')!;
  let busy = false,
    autoTitle = '';
  const cancel = (event: Event) => {
    if (busy) event.preventDefault();
  };
  modal.addEventListener('cancel', cancel);
  onDialogLeave(modal, () => {
    modal.removeEventListener('cancel', cancel);
    delete modal.dataset.busy;
  });
  form.addEventListener('change', () => {
    error.hidden = true;
    if (!title.value || title.value === autoTitle) {
      const file = day.files?.[0] || night.files?.[0];
      if (file) {
        const stem = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_ -](day|night|giorno|notte)$/i, '');
        autoTitle = titleFromId(stem) || stem;
        title.value = autoTitle;
      }
    }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    modal.dataset.busy = 'true';
    const buttons = [...form.querySelectorAll<HTMLButtonElement>('button')];
    buttons.forEach((button) => {
      button.disabled = true;
    });
    try {
      const imported = await prepareMapImport(
        title.value,
        day.files?.[0] || null,
        night.files?.[0] || null,
      );
      await commit(imported);
      modal.close();
    } catch (cause) {
      error.textContent =
        cause instanceof Error ? cause.message : 'Operazione non riuscita. Riprova.';
      error.hidden = false;
    } finally {
      busy = false;
      delete modal.dataset.busy;
      buttons.forEach((button) => {
        button.disabled = false;
      });
    }
  });
  title.focus();
}
