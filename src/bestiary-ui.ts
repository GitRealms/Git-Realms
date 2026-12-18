import { itemGroups, itemType, parseItemCatalog } from './item-catalog.ts';
import type { CatalogItem, ItemCatalog } from './item-catalog.ts';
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
  readItemCatalog,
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
  let imported = false;
  let pickCatalogItem: ((item: CatalogItem) => void) | undefined;
  let catalog: ItemCatalog | undefined;
  let itemsMode = false;
  const itemsButton = () => (catalog ? button('Catalogo oggetti', 'items') : '');
  const rating = (cr: string) => {
    const [numerator, denominator = '1'] = cr.split('/');
    return Number(numerator) / Number(denominator);
  };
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
    if (itemsMode && !catalog) {
      modal.innerHTML = `${heading(tr(pickCatalogItem ? 'Scegli un oggetto per il tesoro' : 'Catalogo oggetti'))}<p>${tr('Carica un catalogo oggetti per consultarlo qui.')}</p><footer class="dialog-actions">${button('Chiudi', 'close')}${button('Carica database', 'load', 'primary')}</footer>`;
      return;
    }
    if (itemsMode && catalog) {
      const availableTypes = new Set(catalog.entries.map(itemType));
      const categoryOptions = Object.entries(itemGroups)
        .map(([group, types]) => {
          const options = Object.entries(types)
            .filter(([id]) => availableTypes.has(id))
            .map(([id, label]) => `<option value="${id}">${tr(label)}</option>`)
            .join('');
          return options ? `<optgroup label="${e(tr(group))}">${options}</optgroup>` : '';
        })
        .join('');
      modal.innerHTML = `${heading(tr(pickCatalogItem ? 'Scegli un oggetto per il tesoro' : 'Catalogo oggetti'))}<p data-user-text>${e(catalog.name)}</p><div class="journal-grid"><label class="journal-field">${tr('Cerca')}<input id="item-search" type="search" autocomplete="off"></label><label class="journal-field">${tr('Categoria')}<select id="item-category"><option value="">${tr('Tutte le categorie')}</option>${categoryOptions}</select></label></div><div id="item-results"></div><details><summary>${tr('Fonti e licenze')}</summary><p data-user-text>${e(catalog.attribution)}</p></details><footer class="dialog-actions">${pickCatalogItem ? '' : button('Gestisci creature', 'library')}${button('Carica database', 'load')}${button('Chiudi', 'close')}</footer>`;
      listItems();
      return;
    }
    if (importMode) {
      modal.innerHTML = `${heading(tr('Carica database'))}<p>${tr('Scegli un file JSON con il database completo, una collezione di creature o un catalogo oggetti.')}</p><div class="journal-index-actions">${button('Importa database JSON', 'import', 'primary')}</div>${imported ? `<p role="status">${tr('Importazione completata.')}</p>` : ''}<p><span>${tr('Creature nel database personale:')}</span> <strong data-user-text>${pack.entries.length}</strong><br><span>${tr('Oggetti nel catalogo:')}</span> <span data-user-text>${catalog?.entries.length ?? 0}</span></p>${catalog ? `<p class="journal-muted">${tr('Un nuovo catalogo oggetti sostituisce quello caricato.')}</p>` : ''}<div><h3>${tr('Base SRD 5.1')}</h3><p>${tr('La base include 35 creature: 33 SRD e 2 homebrew (Pixie e Bullywug), con GS indicativo. Nomi e descrizioni in italiano e inglese. Statistiche e azioni in inglese. Importare aggiorna i modelli con lo stesso ID.')}</p><div class="journal-index-actions">${button('Importa base SRD 5.1', 'starter')}${button('Scarica base SRD 5.1', 'download-starter')}</div></div><footer class="dialog-actions">${button('Chiudi', 'close')}${pickCatalogItem ? '' : button('Gestisci creature', 'library')}${itemsButton()}</footer><details><summary>${tr('Fonti e licenze')}</summary><p data-user-text>${e(pack.attribution)}</p></details>`;
      return;
    }
    const collections = new Map(
      pack.entries.map((beast) => [beast.collection?.id || '@personal', collectionLabel(beast)]),
    );
    if (collectionFilter && !collections.has(collectionFilter)) collectionFilter = '';
    const ratings = [...new Set(pack.entries.map((beast) => beast.cr.trim()).filter(Boolean))].sort(
      (a, b) => rating(a) - rating(b) || a.localeCompare(b),
    );
    modal.innerHTML = `${heading(tr(pick ? 'Aggiungi creatura' : 'Gestisci creature'))}<p>${tr(pick ? 'Scegli una creatura già caricata. Per importare un archivio usa Database → Carica.' : 'Archivio personale nel browser, separato dalle campagne. Esporta il JSON per conservarne una copia.')}</p>${pick ? `<div class="beast-creation-choice"><strong>${tr('Scegli una creatura dal database')}</strong><span>${tr('oppure')}</span>${button('Crea una creatura solo sulla mappa', 'custom')}</div>` : `<div class="journal-index-actions">${button('Nuova creatura', 'new')}${button('Carica database', 'load')}${button('Esporta creature', 'export')}${itemsButton()}</div>`}<div class="journal-grid"><label class="journal-field">${tr('Cerca')}<input type="search" id="beast-search" autocomplete="off"></label><label class="journal-field">Collection<select id="beast-collection"><option value="">${tr('Tutte le collection')}</option>${[...collections].map(([id, name]) => `<option data-user-text value="${e(id)}" ${collectionFilter === id ? 'selected' : ''}>${e(name)}</option>`).join('')}</select></label><label class="journal-field">${tr('Grado di Sfida (GS)')}<select id="beast-cr"><option value="">${tr('Tutti i GS')}</option>${ratings.map((cr) => `<option data-user-text value="${e(cr)}">${e(cr)}</option>`).join('')}</select></label></div><div class="beast-picker"><label class="journal-field">${tr('Creatura')}<select id="beast-select" size="8" aria-label="${tr('Scegli una creatura')}"></select></label><div id="beast-preview" class="beast-preview"></div></div><p id="beast-summary" data-user-text></p><p id="beast-description" data-user-text hidden></p><footer class="dialog-actions">${button('Chiudi', 'close')}${pick ? '' : button('Modifica modello', 'edit')}${pick ? button('Scegli e piazza sulla mappa', 'place', 'primary') : ''}</footer>`;
    list();
  }
  function listItems() {
    if (!catalog) return;
    const search = modal
      .querySelector<HTMLInputElement>('#item-search')!
      .value.trim()
      .toLocaleLowerCase();
    const category = modal.querySelector<HTMLSelectElement>('#item-category')!.value;
    const results = modal.querySelector<HTMLElement>('#item-results')!;
    const currency =
      getLanguage() === 'it' ? { GP: 'mo', SP: 'ma', CP: 'mr' } : { GP: 'GP', SP: 'SP', CP: 'CP' };
    const number = new Intl.NumberFormat(getLanguage());
    const entriesByType = new Map<string, CatalogItem[]>();
    for (const item of catalog.entries) {
      const type = itemType(item);
      const entries = entriesByType.get(type) ?? [];
      entries.push(item);
      entriesByType.set(type, entries);
    }
    results.innerHTML =
      Object.entries(itemGroups)
        .map(([group, types]) => {
          const groups = Object.entries(types)
            .filter(([id]) => !category || category === id)
            .map(([id, label]) => {
              const entries = (entriesByType.get(id) ?? []).filter((item) =>
                `${item.name} ${tr(label)} ${item.subcategory ?? ''} ${item.rarity ?? ''}`
                  .toLocaleLowerCase()
                  .includes(search),
              );
              if (!entries.length) return '';
              return `<details ${category || search ? 'open' : ''}><summary>${tr(label)} (${entries.length})</summary><ul>${entries
                .map((item) => {
                  const value = item.price
                    ? `${number.format(item.price.amount)} ${currency[item.price.currency]}`
                    : tr('Senza prezzo');
                  const adjustment =
                    item.pricing === 'rarity-plus-base'
                      ? ` + ${tr('costo dell’oggetto base')}`
                      : '';
                  const quantity = item.quantity ? ` (${item.quantity})` : '';
                  const portrait = item.portrait
                    ? `<img src="${e(item.portrait)}" alt="" width="44" height="44" loading="lazy" decoding="async">`
                    : icon('image');
                  const fields: [string, string | undefined][] = [
                    [tr('Categoria'), tr(label)],
                    [tr('Rarità'), item.rarity],
                    [
                      tr('Sintonia'),
                      item.attunement === undefined
                        ? undefined
                        : tr(item.attunement ? 'Richiesta' : 'Non richiesta'),
                    ],
                    [tr('Pagina della fonte'), item.page?.toString()],
                  ];
                  const metadata = fields
                    .filter((pair): pair is [string, string] => Boolean(pair[1]))
                    .map(
                      ([label, value]) =>
                        `<div><dt>${label}</dt><dd data-user-text>${e(value)}</dd></div>`,
                    )
                    .join('');
                  const rules = [
                    [tr('Proprietà'), item.properties],
                    [tr('Descrizione'), item.description],
                  ]
                    .filter(([, text]) => text)
                    .map(
                      ([heading, text]) =>
                        `<h4>${heading}</h4><p data-user-text>${e(text ?? '')}</p>`,
                    )
                    .join('');
                  const add = pickCatalogItem
                    ? `<button type="button" class="button primary" data-beast-action="pick-item" data-item-id="${e(item.id)}">${tr('Aggiungi al tesoro')}</button>`
                    : '';
                  return `<li>
                    <details class="catalog-item">
                      <summary>
                        <span class="catalog-item-portrait" aria-hidden="true">${portrait}</span>
                        <span data-user-text>${e(item.name)}${quantity} · ${value}${adjustment}</span>
                      </summary>
                      <div class="catalog-item-details">
                        <dl>${metadata}</dl>
                        ${rules || `<p class="journal-muted">${tr('Descrizione non inclusa in questo catalogo.')}</p>`}
                        ${add}
                      </div>
                    </details>
                  </li>`;
                })
                .join('')}</ul></details>`;
            })
            .join('');
          return groups ? `<section><h3>${tr(group)}</h3>${groups}</section>` : '';
        })
        .join('') || `<p>${tr('Nessun oggetto trovato.')}</p>`;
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
        : tr(
            pack.entries.length
              ? 'Nessuna creatura trovata.'
              : 'Nessuna creatura. Usa Database → Carica.',
          );
    const preview = modal.querySelector<HTMLElement>('#beast-preview');
    if (preview)
      preview.innerHTML = b
        ? `${b.portrait ? `<img src="${e(b.portrait)}" alt="${e(name)}">` : portraitPlaceholder()}<strong data-user-text>${e(name)}</strong><small data-user-text>${e(collectionLabel(b))}${b.collection?.version ? ` · v${e(b.collection.version)}` : ''}</small>${b.sourceUrl ? `<small data-user-text>${e(b.source)}</small><a href="${e(b.sourceUrl)}" target="_blank" rel="noopener noreferrer">${tr('Fonte ufficiale')}</a>` : ''}`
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
    const cr = modal.querySelector<HTMLSelectElement>('#beast-cr')!.value;
    const language = getLanguage();
    select.innerHTML = pack.entries
      .filter(
        (b) =>
          (!cr || b.cr.trim() === cr) &&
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
    [pack, catalog] = await Promise.all([readBestiary(), readItemCatalog()]);
    draft = null;
    render();
  }
  document.addEventListener('gitrealms-language', () => {
    if (!modal.open || draft) return;
    if (itemsMode && catalog) {
      const category = modal.querySelector<HTMLSelectElement>('#item-category')!.value;
      const search = modal.querySelector<HTMLInputElement>('#item-search')!.value;
      render();
      modal.querySelector<HTMLSelectElement>('#item-category')!.value = category;
      modal.querySelector<HTMLInputElement>('#item-search')!.value = search;
      listItems();
    } else if (!importMode && !itemsMode) list();
  });
  modal.addEventListener('input', (event) => {
    const { id } = event.target as HTMLElement;
    if (id === 'beast-search') list();
    if (id === 'item-search') listItems();
  });
  modal.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id === 'beast-cr') list();
    if (input.id === 'item-category') listItems();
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
    const node = (event.target as Element).closest<HTMLElement>('[data-beast-action]');
    const action = node?.dataset.beastAction;
    if (!action || busy) return;
    const run = async () => {
      if (action === 'close') modal.close();
      if (action === 'custom' && pick) {
        const callback = pick;
        modal.close();
        callback(null);
      }
      if (action === 'items') {
        itemsMode = true;
        render();
      }
      if (action === 'load') {
        imported = false;
        itemsMode = false;
        importMode = true;
        render();
      }
      if (action === 'library') {
        itemsMode = false;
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
        imported = true;
        await reload();
      }
      if (action === 'download-starter')
        download(
          serialize(await withStarterPortraits(starterBestiary())),
          'gitrealms-bestiary-srd51.json',
        );
      if (action === 'export')
        download(serialize(await readBestiary()), 'gitrealms-creature-personali.json');
      if (action === 'pick-item' && pickCatalogItem) {
        const item = catalog?.entries.find((entry) => entry.id === node?.dataset.itemId);
        if (!item) return;
        const callback = pickCatalogItem;
        modal.close();
        callback(item);
      }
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
              throw new Error(tr('Database troppo grande (massimo 64 MB).'));
            busy = true;
            reflectBusy();
            try {
              const data = await file.text().then((text) => {
                try {
                  return JSON.parse(text);
                } catch {
                  throw new Error(tr('Il file selezionato non contiene JSON valido.'));
                }
              });
              if (data?.format === 'gitrealms-database' && data.version === 1)
                await importBestiary(parseBestiary(data.bestiary), parseItemCatalog(data.items));
              else if (data?.format === 'gitrealms-items')
                await importBestiary(undefined, parseItemCatalog(data));
              else if (data?.format === 'gitrealms-bestiary')
                await importBestiary(parseBestiary(data));
              else throw new Error(tr('Formato JSON del database non supportato.'));
              imported = true;
              itemsMode = !!pickCatalogItem && data.format !== 'gitrealms-bestiary';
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
  async function open(
    callback?: (template: BeastTemplate | null) => void,
    mode: 'creatures' | 'import' | 'items' = 'creatures',
    itemCallback?: (item: CatalogItem) => void,
  ) {
    if (modal.open || busy || opening) return;
    opening = true;
    try {
      pick = callback || null;
      pickCatalogItem = itemCallback;
      imported = false;
      importMode = mode === 'import';
      itemsMode = mode === 'items';
      await reload();
      modal.setAttribute('aria-labelledby', 'bestiary-title');
      modal.showModal();
    } finally {
      opening = false;
    }
  }
  return {
    open,
    openImport: () => open(undefined, 'import'),
    openItems: (pick?: (item: CatalogItem) => void) => open(undefined, 'items', pick),
    get isOpen() {
      return modal.open;
    },
  };
}
