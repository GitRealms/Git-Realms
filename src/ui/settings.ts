import { clone, escapeHTML as e } from '../domain/model.ts';
import type { MapState } from '../domain/types.ts';
import type { Stage } from '../features/maps/renderer.ts';
import { onDialogLeave } from './ui.ts';

type ShowDialog = (title: string, content: string, actions: string, wide?: boolean) => void;
const number = (label: string, name: string, value: number, attributes: string) =>
  `<label class="form-field">${label}<input name="${name}" type="number" value="${value}" ${attributes} required></label>`;
const actions =
  '<button type="button" class="button" data-action="close-modal">Annulla</button><button type="submit" class="button primary">Applica</button>';
export function gridSettings(
  modal: HTMLDialogElement,
  show: ShowDialog,
  map: MapState,
  stage: Stage,
  commit: () => void,
) {
  const draft = clone(map.grid);
  show(
    'Griglia della mappa',
    `<p class="dialog-copy">Regola la griglia sull’anteprima Master. Se è già disegnata nell’immagine, nascondi quella sovrapposta e conserva la calibrazione per le misure.</p><label class="form-field checkbox"><input name="visible" type="checkbox" ${draft.visible ? 'checked' : ''}>Mostra griglia</label><div class="form-grid">${number('Pixel per quadretto', 'pixels', draft.pixels, 'min="1" max="100000" step="0.1"')}${number('Metri per quadretto', 'meters', draft.meters, 'min="0.1" max="1000" step="0.1"')}</div><div class="form-grid">${number('Allineamento X (px)', 'offsetX', draft.offsetX, 'step="0.1"')}${number('Allineamento Y (px)', 'offsetY', draft.offsetY, 'step="0.1"')}</div><div class="form-grid"><label class="form-field">Colore<input type="color" name="color" value="${e(draft.color)}"></label><label class="form-field">Opacità <output id="grid-opacity-value">${Math.round(draft.opacity * 100)}%</output><input type="range" name="opacity" min="0" max="1" step="0.05" value="${draft.opacity}"></label></div><button type="button" class="text-button" data-action="calibrate">Traccia un quadretto sulla mappa per calibrare →</button>`,
    actions,
  );
  const form = modal.querySelector<HTMLFormElement>('form')!;
  const read = () => {
    const data = new FormData(form);
    for (const key of ['pixels', 'meters', 'offsetX', 'offsetY', 'opacity'] as const) {
      const value = Number(data.get(key));
      if (Number.isFinite(value)) draft[key] = value;
    }
    draft.pixels = Math.max(1, Math.min(100000, draft.pixels));
    draft.visible = data.has('visible');
    draft.color = String(data.get('color'));
    modal.querySelector('#grid-opacity-value')!.textContent = `${Math.round(draft.opacity * 100)}%`;
    stage.gridPreview = draft;
    stage.render();
  };
  stage.gridPreview = draft;
  stage.render();
  form.addEventListener('input', read);
  const cleanup = () => {
    if (stage.gridPreview === draft) {
      stage.gridPreview = undefined;
      stage.render();
    }
  };
  onDialogLeave(modal, cleanup);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    read();
    map.grid = clone(draft);
    cleanup();
    commit();
    modal.close();
  });
}
export function physicalSettings(
  modal: HTMLDialogElement,
  show: ShowDialog,
  map: MapState,
  calibration: (active: boolean) => void,
  commit: () => void,
) {
  const table = map.playerView.table;
  show(
    'Scala fisica della TV',
    `<p class="dialog-copy">Metti prima la finestra Player a schermo intero con un doppio clic. Sulla TV appare una linea: misurala con un righello, poi inserisci la sua lunghezza reale in millimetri.</p>${number('Lunghezza misurata della linea (mm)', 'measuredMm', Number((200 / table.pixelsPerMm).toFixed(2)), 'min="2" max="1000" step="0.01"')}${number('Lato desiderato del quadretto (mm)', 'squareMm', table.squareMm, 'min="1" max="200" step="0.1"')}<p class="file-warning">La scala fisica mantiene costanti i quadretti anche quando ingrandisci la vista Master. Puoi inviare il centro dell’inquadratura alla TV. Ripeti la calibrazione se cambi monitor, zoom del browser o impostazioni di visualizzazione.</p>`,
    `<button type="button" class="button" data-action="table-off">Disattiva scala fisica</button>${actions}`,
  );
  calibration(true);
  onDialogLeave(modal, () => calibration(false));
  modal.querySelector('form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    map.playerView.table = {
      enabled: true,
      pixelsPerMm: 200 / Number(data.get('measuredMm')),
      squareMm: Number(data.get('squareMm')),
    };
    map.playerView.locked = true;
    map.playerView.viewport = clone(map.viewport);
    commit();
    modal.close();
  });
}
