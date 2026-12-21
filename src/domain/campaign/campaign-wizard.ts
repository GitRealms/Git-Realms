import { attachCampaignFolder, initialMapFiles, prepareCampaign } from './campaign-create.ts';
import { escapeHTML as e } from '../model.ts';
import { onDialogLeave } from '../../ui/ui.ts';
import { tr } from '../../ui/i18n.ts';
import type { DirectoryHandle, Session } from '../types.ts';

interface WizardOptions {
  modal: HTMLDialogElement;
  show: (title: string, content: string, actions: string, wide?: boolean) => void;
  beforeCreate: () => Promise<void>;
  create: (session: Session, parent: DirectoryHandle | null) => Promise<void>;
}
export function newCampaignWizard({ modal, show, beforeCreate, create }: WizardOptions) {
  let parent: DirectoryHandle | null = null,
    files: File[] = [],
    busy = false;
  const native = !!window.showDirectoryPicker;
  show(
    'Nuova campagna',
    `<p class="dialog-copy">Dai un nome alla tua avventura e scegli da dove iniziare. L’app prepara cartelle e salvataggi per te.</p><label class="form-field">Nome della campagna<input name="campaignName" maxlength="80" required placeholder="Es. Le rovine di Eldran" autocomplete="off"></label><fieldset class="wizard-options"><legend>Prima mappa</legend><label><input type="radio" name="mapMode" value="blank" checked> Tavolo vuoto con griglia</label><label><input type="radio" name="mapMode" value="images"> Importa le mie mappe</label></fieldset><div id="blank-options" class="form-grid"><label class="form-field">Colonne<input name="columns" type="number" min="5" max="80" step="1" value="30" required></label><label class="form-field">Righe<input name="rows" type="number" min="5" max="80" step="1" value="20" required></label><label class="form-field">Metri per quadretto<input name="meters" type="number" min="0.1" max="1000" step="0.1" value="1.5" required></label></div><div id="import-options" hidden><label class="form-field">Immagini delle mappe<input id="campaign-map-files" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.avif,.svg"></label><p class="source-description">I suffissi _giorno / _notte e _day / _night vengono abbinati automaticamente.</p><ul id="campaign-file-list" class="wizard-files"></ul></div><fieldset class="wizard-options"><legend>Dove salvare</legend>${native ? '<label><input type="radio" name="storageMode" value="disk" checked> In una cartella sul computer</label>' : ''}<label><input type="radio" name="storageMode" value="browser" ${native ? '' : 'checked'}> Nel browser, con esportazione ZIP</label></fieldset><div id="disk-options" ${native ? '' : 'hidden'}><button class="button" type="button" id="choose-campaign-parent">Scegli cartella di destinazione</button><p id="campaign-parent-label" class="source-description">Nessuna cartella selezionata</p><label class="form-field checkbox"><input name="useSelectedFolder" type="checkbox">Usa direttamente la cartella selezionata (repository vuoto)</label><p class="source-description">Altrimenti verrà creata una sottocartella con il nome della campagna. Scegli una destinazione esterna al software.</p></div><label class="form-field checkbox"><input name="curtain" type="checkbox" checked>Schermo Player inizialmente oscurato</label><p id="campaign-create-error" class="wizard-error" role="alert" hidden></p>`,
    '<button class="button" type="button" data-action="close-modal">Annulla</button><button class="button primary" type="submit" id="create-campaign-submit">Crea campagna</button>',
    true,
  );
  const form = modal.querySelector<HTMLFormElement>('form')!;
  const error = modal.querySelector<HTMLElement>('#campaign-create-error')!;
  const refresh = () => {
    const data = new FormData(form),
      importing = data.get('mapMode') === 'images';
    (modal.querySelector('#blank-options') as HTMLElement).hidden = importing;
    modal.querySelectorAll<HTMLInputElement>('#blank-options input').forEach((input) => {
      input.disabled = importing;
    });
    (modal.querySelector('#import-options') as HTMLElement).hidden = !importing;
    (modal.querySelector('#disk-options') as HTMLElement).hidden =
      data.get('storageMode') !== 'disk';
    error.hidden = true;
  };
  form.addEventListener('change', refresh);
  form.addEventListener('input', () => {
    error.hidden = true;
  });
  modal
    .querySelector<HTMLInputElement>('#campaign-map-files')!
    .addEventListener('change', (event) => {
      files = [...((event.target as HTMLInputElement).files || [])];
      modal.querySelector('#campaign-file-list')!.innerHTML = files
        .map((file) => `<li data-user-text>${e(file.name)}</li>`)
        .join('');
    });
  modal.querySelector('#choose-campaign-parent')?.addEventListener('click', async () => {
    try {
      parent = await window.showDirectoryPicker!({ mode: 'readwrite' });
      const label = modal.querySelector<HTMLElement>('#campaign-parent-label')!;
      label.textContent = parent.name;
      label.dataset.userText = 'true';
      error.hidden = true;
    } catch (cause) {
      if ((cause as Error).name !== 'AbortError') {
        error.textContent = (cause as Error).message;
        error.hidden = false;
      }
    }
  });
  const preventCancel = (event: Event) => {
    if (busy) event.preventDefault();
  };
  modal.addEventListener('cancel', preventCancel);
  onDialogLeave(modal, () => {
    modal.removeEventListener('cancel', preventCancel);
    delete modal.dataset.busy;
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(form),
      onDisk = data.get('storageMode') === 'disk';
    if (onDisk && !parent) {
      error.textContent = 'Scegli prima la cartella di destinazione.';
      error.hidden = false;
      return;
    }
    busy = true;
    modal.dataset.busy = 'true';
    const buttons = [...modal.querySelectorAll<HTMLButtonElement>('button')];
    buttons.forEach((button) => {
      button.disabled = true;
    });
    const submit = modal.querySelector<HTMLButtonElement>('#create-campaign-submit')!;
    submit.textContent = 'Creazione in corso…';
    try {
      const importing = data.get('mapMode') === 'images';
      const session = await prepareCampaign({
        name: String(data.get('campaignName')),
        mode: importing ? 'images' : 'blank',
        maps: importing ? initialMapFiles(files) : new Map(),
        columns: importing ? 30 : Number(data.get('columns')),
        rows: importing ? 20 : Number(data.get('rows')),
        meters: importing ? 1.5 : Number(data.get('meters')),
        curtain: data.has('curtain'),
        blankTitle: tr('Tavolo vuoto'),
      });
      await beforeCreate();
      if (onDisk) await attachCampaignFolder(session, parent!, data.has('useSelectedFolder'));
      await create(session, onDisk ? parent : null);
      modal.close();
    } catch (cause) {
      error.textContent =
        cause instanceof Error ? cause.message : 'Creazione non riuscita. Riprova.';
      error.hidden = false;
    } finally {
      busy = false;
      delete modal.dataset.busy;
      buttons.forEach((button) => {
        button.disabled = false;
      });
      submit.textContent = 'Crea campagna';
    }
  });
  form.querySelector<HTMLInputElement>('[name=campaignName]')!.focus();
}
