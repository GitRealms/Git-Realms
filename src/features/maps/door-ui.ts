import { defaultTrap } from './entities.ts';
import { attachedTrap, doorDiscovered, doorLocked, doorPaint, validDoorColor } from './doors.ts';
import { escapeHTML as e } from '../../domain/model.ts';
import type { ShowDialog } from '../../ui/dialog.ts';
import type { Door, TrapDetails } from '../../domain/types.ts';

const check = (name: string, label: string, value: boolean) =>
  `<label class="form-field checkbox"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}>${label}</label>`;
const memo = (name: string, label: string, value = '') =>
  `<label class="form-field">${label}<textarea name="${name}" rows="2" data-user-text>${e(value)}</textarea></label>`;
const option = (value: string | number, label: string, current: unknown) =>
  `<option value="${value}" ${String(current) === String(value) ? 'selected' : ''}>${label}</option>`;
const radios = (name: string, label: string, values: [string, string][], current: string) =>
  `<div class="state-options" role="radiogroup" aria-label="${label}">${values.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}>${text}</label>`).join('')}</div>`;

/** A single draft and Save: changing controls never alters the scene or Player. */
export function openDoorEditor(
  show: ShowDialog,
  door: Door,
  {
    fresh,
    save,
    align,
    area,
    colors = [],
  }: {
    fresh: boolean;
    save: (draft: Door) => void;
    align: () => void;
    area: () => void;
    colors?: string[];
  },
) {
  const draft = structuredClone(door);
  const trap = structuredClone(attachedTrap(draft) || defaultTrap());
  const paint = doorPaint(draft);
  let trapArea = trap.area;
  const hasDoor = draft.enabled !== false,
    hasTrap = !!attachedTrap(draft);
  show(
    fresh ? 'Nuovo elemento' : door.name || 'Elemento',
    `
  <label class="form-field">Nome<input name="name" required maxlength="100" value="${e(draft.name)}" data-user-text></label>
  <fieldset class="element-feature"><legend>${hasDoor ? 'Porta' : 'Oggetto esistente'}</legend>
   <div data-door-controls ${hasDoor ? '' : 'hidden'}>
    ${radios(
      'door-state',
      'Stato della porta',
      [
        ['closed', 'Chiusa'],
        ['open', 'Aperta'],
        ['locked', 'Bloccata'],
      ],
      door.open ? 'open' : doorLocked(door) ? 'locked' : 'closed',
    )}
    ${check('secret', 'Passaggio segreto', door.type === 'secret')}
    <div data-secret-controls ${door.type === 'secret' ? '' : 'hidden'}>${check('discovered', 'Passaggio scoperto dai giocatori', doorDiscovered(door))}</div>
    <details class="element-details"><summary>Configurazione della porta</summary><div class="form-grid">
     <label class="form-field">Ante<select name="leaves">${option(1, 'Anta singola', draft.leaves || 1)}${option(2, 'Doppia anta', draft.leaves || 1)}</select></label>
     <label class="form-field">Verso di apertura<select name="swing">${option(1, 'Primo lato', draft.swing || 1)}${option(-1, 'Lato opposto', draft.swing || 1)}</select></label>
     <label class="form-field">Cerniera anta singola<select name="hinge">${option('start', 'Primo stipite', draft.hinge || 'start')}${option('end', 'Secondo stipite', draft.hinge || 'start')}</select></label>
    </div>
    ${check('custom-colors', 'Colori personalizzati', !!draft.style)}
    <div data-door-colors class="form-grid" ${draft.style ? '' : 'hidden'}>
     <label class="form-field">Colore porta<input name="door-fill" type="color" value="${paint.fill}" list="door-palette"></label>
     <label class="form-field">Colore bordo<input name="door-border" type="color" value="${paint.border}" list="door-palette"></label>
    </div>
    <datalist id="door-palette">${[...new Set(colors.filter(validDoorColor))].map((color) => `<option value="${color}"></option>`).join('')}</datalist>
    <p class="source-description">Le nuove porte usano gli ultimi colori salvati. Il selettore propone i colori già usati nella campagna. Disattiva Colori personalizzati per tornare ai colori automatici.</p>
    ${memo('requirement', 'Requisito / CD', draft.requirement)}
     <p class="dialog-copy">La porta occupa il varco tra i due stipiti. I colori personalizzati non cambiano la visibilità ai giocatori.</p>
     <button class="button" type="button" data-door-align ${fresh ? 'hidden' : ''}>Salva e allinea agli stipiti</button>
    </details>
   </div>
  </fieldset>
  <fieldset class="element-feature"><legend>${check('has-trap', 'Trappola', hasTrap)}</legend>
   <div data-trap-controls ${hasTrap ? '' : 'hidden'}>
    ${radios(
      'trap-state',
      'Stato della trappola',
      [
        ['armed', 'Armata'],
        ['disarmed', 'Disinnescata'],
        ['triggered', 'Scattata'],
      ],
      trap.status === 'discovered' ? 'armed' : trap.status,
    )}
    ${check('trap-visible', 'Trappola visibile ai giocatori', trap.showPlayers)}
    <details class="element-details"><summary>Configurazione della trappola</summary><div class="form-grid">
     ${memo('trap-trigger', 'Innesco', trap.trigger)}${memo('trap-detection', 'Individuazione / CD', trap.detection)}
     ${memo('trap-disarm', 'Disinnesco / CD', trap.disarm)}${memo('trap-effect', 'Effetto / Danni', trap.effect)}
    </div>
    <div class="flex flex-wrap gap-2"><button class="button" type="button" data-door-area>Salva e disegna area</button><button class="button" type="button" data-door-remove-area ${trapArea ? '' : 'hidden'}>Rimuovi area</button></div>
    <p class="file-warning">Nome, CD, effetti e note restano privati. La trappola è visibile solo se anche la porta è stata rivelata.</p>
    </details>
   </div>
  </fieldset>
  <div class="element-sharing" id="door-sharing" role="status" aria-live="polite"></div>
  <details class="element-details"><summary>Note del Master</summary>${memo('notes', 'Appunti riservati', draft.notes)}</details>
  <p class="source-description">Le modifiche vengono applicate solo con Salva.</p>`,
    `${fresh ? '' : '<button class="button danger" type="button" data-action="delete-selected">Elimina</button>'}<button class="button" type="button" data-action="close-modal">Annulla</button><button class="button primary" type="submit">Salva</button>`,
    true,
  );
  const form = document.querySelector<HTMLFormElement>('#dialog-form')!;
  const checked = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).checked;
  const update = () => {
    const isDoor = hasDoor,
      isTrap = checked('has-trap'),
      secret = checked('secret');
    form.querySelector<HTMLElement>('[data-door-controls]')!.hidden = !isDoor;
    form.querySelector<HTMLElement>('[data-trap-controls]')!.hidden = !isTrap;
    form.querySelector<HTMLElement>('[data-secret-controls]')!.hidden = !secret;
    form.querySelector<HTMLElement>('[data-door-colors]')!.hidden = !checked('custom-colors');
    const data = new FormData(form);
    const visible =
      !isDoor || !secret || checked('discovered') || data.get('door-state') === 'open';
    const stateLabel = (name: string) => {
      const value = form.querySelector<HTMLInputElement>(`[name=${name}]:checked`)!.value;
      return (
        {
          closed: 'Chiusa',
          open: 'Aperta',
          locked: 'Bloccata',
          armed: 'Armata',
          disarmed: 'Disinnescata',
          triggered: 'Scattata',
        } as Record<string, string>
      )[value];
    };
    form.querySelector('#door-sharing')!.innerHTML = `
   ${isDoor ? `<p><strong>Porta</strong> · <span>${visible ? 'Visibile ai giocatori' : 'Nascosta ai giocatori'}</span> · <span>${e(stateLabel('door-state'))}</span></p>` : ''}
   ${isTrap ? `<p><strong>Trappola</strong> · <span>${checked('trap-visible') && visible ? 'Visibile ai giocatori' : 'Nascosta ai giocatori'}</span> · <span>${e(stateLabel('trap-state'))}</span></p>` : ''}
   ${!isDoor && !isTrap ? '<p>Promemoria riservato al Master.</p>' : ''}`;
  };
  form.addEventListener('change', update);
  const apply = () => {
    const data = new FormData(form),
      text = (name: string) => String(data.get(name) || '').trim();
    const state = text('door-state');
    Object.assign(draft, {
      name: text('name'),
      notes: text('notes'),
      enabled: hasDoor,
      open: state === 'open',
      locked: state === 'locked',
      requirement: text('requirement'),
      type: checked('secret') ? 'secret' : state === 'locked' ? 'locked' : 'normal',
      discovered: !checked('secret') || checked('discovered') || state === 'open',
      leaves: Number(data.get('leaves')),
      swing: Number(data.get('swing')),
      hinge: text('hinge'),
    });
    if (checked('custom-colors'))
      draft.style = { fill: text('door-fill'), border: text('door-border') };
    else delete draft.style;
    if (checked('has-trap'))
      draft.components = {
        ...draft.components,
        trap: {
          ...trap,
          status: text('trap-state') as TrapDetails['status'],
          showPlayers: checked('trap-visible'),
          area: trapArea,
          trigger: text('trap-trigger'),
          detection: text('trap-detection'),
          disarm: text('trap-disarm'),
          effect: text('trap-effect'),
        },
      };
    else {
      delete draft.components?.trap;
      if (draft.components && !Object.keys(draft.components).length) delete draft.components;
    }
    save(draft);
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
  });
  form.querySelector('[data-door-align]')!.addEventListener('click', () => {
    if (!form.reportValidity()) return;
    apply();
    align();
  });
  form.querySelector('[data-door-area]')!.addEventListener('click', () => {
    if (!form.reportValidity()) return;
    apply();
    area();
  });
  form.querySelector('[data-door-remove-area]')!.addEventListener('click', (event) => {
    trapArea = null;
    (event.currentTarget as HTMLElement).hidden = true;
  });
  update();
}
