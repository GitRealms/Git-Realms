import { layoutDrawer, mountDrawer } from './drawer.ts';
import {
  beastDescription,
  beastEntry,
  beastName,
  maxBestiaryBytes,
  starterBestiary,
  parseBestiary,
  validBeast,
  withStarterPortraits,
} from './bestiary.ts';
import type { BeastTemplate, BestiaryPack } from './bestiary.ts';
import {
  readBestiary,
  importBestiary,
  saveBeast,
  deleteBeast,
} from './persistence/bestiary-store.ts';
import { escapeHTML as e, uid } from './model.ts';
import { download } from './storage.ts';
import { icon } from './ui.ts';
import { getLanguage, tr } from './i18n.ts';

const portraitPlaceholder = () =>
  `<div class="beast-no-image">${icon('image')}<small>${tr('Nessuna immagine')}</small></div>`;

export function createBestiary(options: { report: (error: unknown) => void }) {
  const modal = document.createElement('dialog');
  modal.id = 'bestiary-dialog';
  mountDrawer(modal);
  document.body.append(modal);
  let pack: BestiaryPack;
  let draft: BeastTemplate | null = null;
  let pick: ((template: BeastTemplate | null) => void) | null = null;
  let busy = false;
  let opening = false;
  const disabledBeforeBusy = new WeakMap<
    HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement,
    boolean
  >();
  function reflectBusy() {
    modal.setAttribute('aria-busy', String(busy));
    for (const control of modal.querySelectorAll<
      HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement
    >('button,input,select,textarea')) {
      if (busy) {
        if (!disabledBeforeBusy.has(control)) disabledBeforeBusy.set(control, control.disabled);
        control.disabled = true;
      } else if (disabledBeforeBusy.has(control)) {
        control.disabled = disabledBeforeBusy.get(control)!;
        disabledBeforeBusy.delete(control);
      }
    }
  }
  let importMode = false;
  let collectionFilter = '';
  let selectedId = '';
  const collectionLabel = (b: BeastTemplate) => b.collection?.name || tr('Personali');
  const button = (label: string, action: string, cls = '') =>
    `<button type="button" class="button ${cls}" data-beast-action="${action}" title="${e(tr(label))}">${tr(label)}</button>`;
  const field = (
    label: string,
    name: string,
    value: string | number | null,
    type = 'text',
    attrs = '',
  ) =>
    `<label class="journal-field"><span>${tr(label)}</span><input name="${name}" type="${type}" value="${e(String(value ?? ''))}" ${attrs}></label>`;
  document.addEventListener(
    'keydown',
    (event) => {
      if (!modal.open || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's')
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (draft && !busy) modal.querySelector<HTMLFormElement>('#beast-form')?.requestSubmit();
    },
    true,
  );
  const heading = (title: string) =>
    `<header class="dialog-heading"><h2 id="bestiary-title">${e(title)}</h2><button class="icon-button" type="button" data-beast-action="close" title="${tr('Chiudi')}" aria-label="${tr('Chiudi')}">${icon('close')}</button></header>`;
  const serialize = (data: BestiaryPack) =>
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  function render() {
    renderContent();
    layoutDrawer(modal);
    reflectBusy();
  }
  function renderContent() {
    if (draft) {
      modal.innerHTML = `<form id="beast-form">${heading(tr('Modello di creatura'))}<p>${tr('Le modifiche al modello non cambiano i mostri già piazzati.')}</p><div class="journal-grid">${field('Nome italiano', 'name', draft.name, 'text', 'required maxlength="200"')}${field('Nome inglese', 'englishName', draft.englishName)}${field('Categoria', 'category', draft.category)}${field('Grado di Sfida (GS)', 'cr', draft.cr, 'text', 'maxlength="20"')}${field('Classe Armatura', 'ac', draft.ac, 'number', 'min="0" max="100"')}${field('PF massimi', 'hp', draft.hp, 'number', 'min="1" max="99999"')}</div><div class="journal-grid"><label class="journal-field"><span>${tr('Descrizione in italiano')}</span><textarea name="descriptionIt" lang="it" rows="3" maxlength="10000">${e(draft.descriptionIt ?? '')}</textarea></label><label class="journal-field"><span>${tr('Descrizione in inglese')}</span><textarea name="description" lang="en" rows="3" maxlength="10000">${e(draft.description)}</textarea></label></div><label class="journal-field"><span>${tr('Statistiche, capacità e azioni')}</span><textarea name="notes" rows="8">${e(draft.notes)}</textarea></label>${field('Fonte / licenza', 'source', draft.source)}<label class="journal-checkbox"><input type="checkbox" name="incomplete" ${draft.incomplete ? 'checked' : ''}>${tr('Voce da completare (non piazzabile)')}</label><label class="journal-field">${tr('Avatar (PNG, JPG o WebP)')}<input type="file" id="beast-avatar" accept="image/png,image/jpeg,image/webp"></label><div id="beast-portrait">${draft.portrait ? `<img src="${e(draft.portrait)}" width="80" alt="">${button('Rimuovi immagine', 'remove-avatar')}` : portraitPlaceholder()}</div><footer class="dialog-actions">${button('Annulla', 'list')}${pack.entries.some((b) => b.id === draft!.id) ? button('Elimina modello', 'delete', 'danger') : ''}<button type="submit" class="button primary" title="${tr('Salva')}">${tr('Salva')}</button></footer></form>`;
      return;
    }
    if (importMode) {
      modal.innerHTML = `${heading(tr('Carica bestiario'))}<p>${tr('Importa il tuo archivio di creature, separatamente dalla campagna. Le creature caricate saranno disponibili in + → Creatura.')}</p><div class="journal-index-actions">${button('Importa bestiario JSON', 'import')}${button('Importa base SRD 5.1', 'starter', 'primary')}${button('Scarica base SRD 5.1', 'download-starter')}</div><p class="journal-muted">${tr('La base include 35 creature: 33 SRD e 2 homebrew (Pixie e Bullywug), con GS indicativo. Nomi e descrizioni in italiano e inglese. Statistiche e azioni in inglese. Importare aggiorna i modelli con lo stesso ID.')}</p><p><span>${tr('Creature nel bestiario personale:')}</span> <strong data-user-text>${pack.entries.length}</strong></p><footer class="dialog-actions">${button('Chiudi', 'close')}${button('Gestisci bestiario', 'library')}</footer><details><summary>${tr('Fonti e licenze')}</summary><p data-user-text>${e(pack.attribution)}</p></details>`;
      return;
    }
    const collections = new Map(
      pack.entries.map((beast) => [beast.collection?.id || '@personal', collectionLabel(beast)]),
    );
    if (collectionFilter && !collections.has(collectionFilter)) collectionFilter = '';
    modal.innerHTML = `${heading(tr(pick ? 'Aggiungi creatura' : 'Gestisci il bestiario'))}<p>${tr(pick ? 'Scegli una creatura già caricata. Per importare un archivio usa Bestiario → Carica.' : 'Archivio personale nel browser, separato dalle campagne. Esporta il JSON per conservarne una copia.')}</p>${pick ? `<div class="beast-creation-choice"><strong>${tr('Scegli una creatura dal bestiario')}</strong><span>${tr('oppure')}</span>${button('Crea una creatura solo sulla mappa', 'custom')}</div>` : `<div class="journal-index-actions">${button('Nuova creatura', 'new')}${button('Carica bestiario', 'load')}${button('Esporta bestiario personale', 'export')}</div>`}<div class="journal-grid"><label class="journal-field">${tr('Cerca')}<input type="search" id="beast-search" autocomplete="off"></label><label class="journal-field">Collection<select id="beast-collection"><option value="">${tr('Tutte le collection')}</option>${[...collections].map(([id, name]) => `<option data-user-text value="${e(id)}" ${collectionFilter === id ? 'selected' : ''}>${e(name)}</option>`).join('')}</select></label></div><div class="beast-picker"><label class="journal-field">${tr('Creatura')}<select id="beast-select" size="8" aria-label="${tr('Scegli una creatura')}"></select></label><div id="beast-preview" class="beast-preview"></div></div><p id="beast-summary" data-user-text></p><p id="beast-description" data-user-text hidden></p><footer class="dialog-actions">${button('Chiudi', 'close')}${pick ? '' : button('Modifica modello', 'edit')}${pick ? button('Scegli e piazza sulla mappa', 'place', 'primary') : ''}</footer>`;
    list();
  }
  function current() {
    return pack.entries.find(
      (b) => b.id === modal.querySelector<HTMLSelectElement>('#beast-select')?.value,
    );
  }
  function summary() {
    const b = current();
    const language = getLanguage();
    const name = b ? beastName(b, language) : '';
    const description = modal.querySelector<HTMLElement>('#beast-description');
    if (description) {
      description.textContent = b ? beastDescription(b, language) : '';
      description.hidden = !description.textContent;
    }
    const node = modal.querySelector<HTMLElement>('#beast-summary');
    if (node)
      node.textContent = b
        ? `${name} · ${tr('GS')} ${b.cr || '—'} · ${tr('CA')} ${b.ac ?? '—'} · ${tr('PF')} ${b.hp ?? '—'}${b.incomplete ? ` · ${tr('Da completare')}` : ''}`
        : tr('Nessuna creatura. Usa Bestiario → Carica.');
    const preview = modal.querySelector<HTMLElement>('#beast-preview');
    if (preview)
      preview.innerHTML = b
        ? `${b.portrait ? `<img src="${e(b.portrait)}" alt="${e(name)}">` : portraitPlaceholder()}<strong data-user-text>${e(name)}</strong><small data-user-text>${e(collectionLabel(b))}${b.collection?.version ? ` · v${e(b.collection.version)}` : ''}</small>`
        : '';
    const place = modal.querySelector<HTMLButtonElement>('[data-beast-action=place]');
    if (place) place.disabled = !b || b.incomplete;
    const edit = modal.querySelector<HTMLButtonElement>('[data-beast-action=edit]');
    if (edit) edit.disabled = !b;
  }
  function list() {
    const select = modal.querySelector<HTMLSelectElement>('#beast-select')!;
    const search = modal
      .querySelector<HTMLInputElement>('#beast-search')!
      .value.toLocaleLowerCase();
    const language = getLanguage();
    select.innerHTML = pack.entries
      .filter(
        (b) =>
          (!collectionFilter || (b.collection?.id || '@personal') === collectionFilter) &&
          `${b.name} ${b.englishName} ${b.category} ${b.cr} ${b.source} ${b.collection?.name || ''} ${b.collection?.edition || ''}`
            .toLocaleLowerCase()
            .includes(search),
      )
      .sort((a, b) => beastName(a, language).localeCompare(beastName(b, language), language))
      .map(
        (b) =>
          `<option data-user-text value="${e(b.id)}">${e(beastName(b, language))} · ${tr('GS')} ${e(b.cr || '—')}${!collectionFilter ? ` · ${e(collectionLabel(b))}` : ''}${b.incomplete ? ' *' : ''}</option>`,
      )
      .join('');
    if ([...select.options].some((option) => option.value === selectedId))
      select.value = selectedId;
    else if (select.options.length) select.selectedIndex = 0;
    selectedId = select.value;
    summary();
  }
  async function reload() {
    pack = await readBestiary();
    draft = null;
    render();
  }
  document.addEventListener('gitrealms-language', () => {
    if (modal.open && !draft && !importMode) list();
  });
  modal.addEventListener('input', (event) => {
    if ((event.target as HTMLElement).id === 'beast-search') list();
  });
  modal.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id === 'beast-select') {
      selectedId = input.value;
      summary();
    }
    if (input.id === 'beast-collection') {
      collectionFilter = input.value;
      list();
    }
    if (input.id === 'beast-avatar' && draft && input.files?.[0]) {
      const file = input.files[0];
      const edited = draft;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1400000) {
        options.report(new Error(tr('Scegli un avatar PNG, JPG o WebP inferiore a 1,4 MB.')));
        input.value = '';
        return;
      }
      const reader = new FileReader();
      busy = true;
      reflectBusy();
      const finish = () => {
        busy = false;
        reflectBusy();
      };
      reader.onload = () => {
        try {
          if (draft === edited) {
            edited.portrait = String(reader.result);
            delete edited.portraitHidden;
            modal.querySelector('#beast-portrait')!.innerHTML =
              `<img src="${e(edited.portrait)}" width="80" alt="">${button('Rimuovi immagine', 'remove-avatar')}`;
          }
        } finally {
          finish();
        }
      };
      reader.onerror = () => {
        options.report(reader.error);
        finish();
      };
      reader.onabort = finish;
      reader.readAsDataURL(file);
    }
  });
  modal.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!draft || busy) return;
    const data = new FormData(event.target as HTMLFormElement);
    const saved = structuredClone(draft);
    for (const key of [
      'name',
      'englishName',
      'category',
      'cr',
      'description',
      'descriptionIt',
      'notes',
      'source',
    ] as const)
      saved[key] = String(data.get(key) || '').trim();
    saved.incomplete = data.has('incomplete');
    saved.ac = data.get('ac') === '' ? null : Number(data.get('ac'));
    saved.hp = data.get('hp') === '' ? null : Number(data.get('hp'));
    if (!validBeast(saved)) {
      options.report(
        new Error(tr('Controlla nome, CA, PF e GS oppure segna la voce da completare.')),
      );
      return;
    }
    busy = true;
    reflectBusy();
    const nextFilter = pack.entries.some((beast) => beast.id === saved.id)
      ? collectionFilter
      : saved.collection?.id || '@personal';
    void saveBeast(saved)
      .then(() => {
        selectedId = saved.id;
        collectionFilter = nextFilter;
        return reload();
      })
      .catch(options.report)
      .finally(() => {
        busy = false;
        reflectBusy();
      });
  });
  modal.addEventListener('cancel', (event) => {
    event.preventDefault();
  });
  modal.addEventListener('click', (event) => {
    const action = (event.target as Element).closest<HTMLElement>('[data-beast-action]')?.dataset
      .beastAction;
    if (!action || busy) return;
    const run = async () => {
      if (action === 'close') modal.close();
      if (action === 'custom' && pick) {
        const callback = pick;
        modal.close();
        callback(null);
      }
      if (action === 'load') {
        importMode = true;
        render();
      }
      if (action === 'library') {
        importMode = false;
        render();
      }
      if (action === 'list') {
        draft = null;
        render();
      }
      if (action === 'new') {
        draft = {
          id: uid(),
          name: '',
          englishName: '',
          category: '',
          cr: '',
          ac: null,
          hp: null,
          description: '',
          notes: '',
          source: '',
          incomplete: false,
        };
        render();
      }
      if (action === 'edit' && current()) {
        draft = structuredClone(current()!);
        render();
      }
      if (action === 'remove-avatar' && draft) {
        delete draft.portrait;
        draft.portraitHidden = true;
        modal.querySelector('#beast-portrait')!.innerHTML = portraitPlaceholder();
      }
      if (action === 'delete' && draft) {
        await deleteBeast(draft.id);
        await reload();
      }
      if (action === 'starter') {
        await importBestiary(await withStarterPortraits(starterBestiary()));
        await reload();
      }
      if (action === 'download-starter')
        download(
          serialize(await withStarterPortraits(starterBestiary())),
          'gitrealms-bestiary-srd51.json',
        );
      if (action === 'export')
        download(serialize(await readBestiary()), 'gitrealms-bestiary-personal.json');
      if (action === 'place') {
        const b = current();
        if (!b) return;
        beastEntry(b, uid()); // reject incomplete entries even if called outside the UI
        if (!pick) return;
        const callback = pick;
        modal.close();
        callback(structuredClone(b));
      }
      if (action === 'import') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = () => {
          void (async () => {
            const file = input.files?.[0];
            if (!file) return;
            if (file.size > maxBestiaryBytes)
              throw new Error(tr('Bestiario troppo grande (massimo 64 MB).'));
            busy = true;
            reflectBusy();
            try {
              await importBestiary(parseBestiary(JSON.parse(await file.text())));
              await reload();
            } finally {
              busy = false;
              reflectBusy();
            }
          })().catch(options.report);
        };
        input.click();
      }
    };
    busy = true;
    reflectBusy();
    void run()
      .catch(options.report)
      .finally(() => {
        busy = false;
        reflectBusy();
      });
  });
  async function open(callback?: (template: BeastTemplate | null) => void, importing = false) {
    if (modal.open || busy || opening) return;
    opening = true;
    try {
      pick = callback || null;
      importMode = importing;
      await reload();
      modal.setAttribute('aria-labelledby', 'bestiary-title');
      modal.showModal();
    } finally {
      opening = false;
    }
  }
  return {
    open,
    openImport: () => open(undefined, true),
    get isOpen() {
      return modal.open;
    },
  };
}
