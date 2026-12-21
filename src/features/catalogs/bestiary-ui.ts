import { fetchDatabase, parseDatabase, serializeDatabase } from './database-import.ts';
import {
  catalogCardHTML,
  catalogPortrait,
  catalogResultCount,
  catalogRow,
  catalogSearch,
} from './catalog-card.ts';
import type { CatalogCard, CatalogPresentation } from './catalog-card.ts';
import { itemGroups, itemType, parseItemCatalog } from './item-catalog.ts';
import type { CatalogItem, ItemCatalog } from './item-catalog.ts';
import { layoutDrawer, mountDrawer } from '../../ui/drawer.ts';
import {
  beastDescription,
  beastEntry,
  beastName,
  maxBestiaryBytes,
  parseBestiary,
  validBeast,
} from './bestiary.ts';
import type { BeastTemplate, BestiaryPack } from './bestiary.ts';
import {
  readBestiary,
  readItemCatalog,
  readSpellCatalog,
  readDeityCatalog,
  readDatabase,
  importBestiary,
  saveBeast,
  deleteBeast,
} from '../../persistence/bestiary-store.ts';
import { escapeHTML as e, uid } from '../../domain/model.ts';
import { download } from '../../persistence/storage.ts';
import { icon } from '../../ui/ui.ts';
import { getLanguage, tr } from '../../ui/i18n.ts';
import { DatabaseIndex } from './database-index.ts';

const portraitPlaceholder = () =>
  `<div class="beast-no-image">${icon('image')}<small>${tr('Nessuna immagine')}</small></div>`;

export function createBestiary(
  options: CatalogPresentation & { report: (error: unknown) => void },
) {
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
  let downloading = false;
  let spellCount = 0;
  let deityCount = 0;
  let pickCatalogItem: ((item: CatalogItem) => void) | undefined;
  let catalog: ItemCatalog | undefined;
  let beastIndex = new DatabaseIndex<BeastTemplate>([], (beast) => beast.name);
  const itemName = (item: CatalogItem) =>
    getLanguage() === 'it' ? item.nameIt || item.name : item.name;
  let itemIndex = new DatabaseIndex<CatalogItem>([], (item) => `${item.name} ${item.nameIt ?? ''}`);
  let itemsMode = false;
  const itemsButton = () => (catalog ? button('Catalogo oggetti', 'items') : '');
  const rating = (cr: string) => {
    const [numerator, denominator = '1'] = cr.split('/');
    return Number(numerator) / Number(denominator);
  };
  let collectionFilter = '';
  let selectedId = '';
  let selectedItemId = '';
  let listFrame: HTMLElement | undefined;
  let lastRow: HTMLButtonElement | undefined;
  let listScroll = 0;
  let detail = false;
  let preview = false;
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
    `<header class="dialog-heading"><h2 id="bestiary-title">${e(title)}</h2><button type="button" class="button" data-beast-action="stop" title="${e(tr('Chiudi scheda sulla TV'))}" ${options.isPresenting() ? '' : 'hidden'}>${tr('Chiudi scheda sulla TV')}</button><button class="icon-button" type="button" data-beast-action="close" title="${tr('Chiudi')}" aria-label="${tr('Chiudi')}">${icon('close')}</button></header>`;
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
    if (detail) {
      renderDetail();
      return;
    }
    if (itemsMode && !catalog) {
      modal.innerHTML = `${heading(tr(pickCatalogItem ? 'Scegli un oggetto per il tesoro' : 'Catalogo oggetti'))}<p>${tr('Carica un catalogo oggetti per consultarlo qui.')}</p><footer class="dialog-actions">${button('Carica database', 'load', 'primary')}</footer>`;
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
      modal.innerHTML = `${heading(tr(pickCatalogItem ? 'Scegli un oggetto per il tesoro' : 'Catalogo oggetti'))}<p data-user-text>${e(catalog.name)}</p><div class="journal-grid catalog-filters"><label class="journal-field">${tr('Cerca')}<input id="item-search" type="search" autocomplete="off"></label><label class="journal-field">${tr('Categoria')}<select id="item-category"><option value="">${tr('Tutte le categorie')}</option>${categoryOptions}</select></label></div><div id="item-results"></div><details><summary>${tr('Fonti e licenze')}</summary><p data-user-text>${e(catalog.attribution)}</p></details><footer class="dialog-actions">${pickCatalogItem ? '' : button('Gestisci creature', 'library')}${button('Carica database', 'load')}</footer>`;
      listItems();
      return;
    }
    if (importMode) {
      modal.innerHTML = `${heading(tr('Carica database'))}<div class="journal-index-actions">${button('Scarica database completo', 'load-complete', 'primary')}${button('Esporta database completo', 'export-database')}${button('Importa database JSON', 'import')}</div><p>${tr('Un solo download per creature, oggetti, incantesimi e divinità. Dopo il caricamento sono disponibili offline.')}</p>${downloading ? `<div class="srd-progress"><span id="srd-progress-label" role="status">${tr('Scaricamento del database…')}</span><span id="srd-progress-percent" aria-hidden="true">0%</span><progress id="srd-progress" max="100" value="0" aria-labelledby="srd-progress-label"></progress></div>` : ''}${imported ? `<p role="status">${tr('Importazione completata.')}</p>` : ''}<p><span>${tr('Creature nel database personale:')}</span> <strong data-user-text>${pack.entries.length}</strong><br><span>${tr('Oggetti nel catalogo:')}</span> <span data-user-text>${catalog?.entries.length ?? 0}</span><br><span>${tr('Incantesimi nel catalogo:')}</span> <span data-user-text>${spellCount}</span><br><span>${tr('Divinità nel catalogo:')}</span> <span data-user-text>${deityCount}</span></p>${catalog ? `<p class="journal-muted">${tr('L’importazione da file JSON sostituisce il catalogo oggetti caricato.')}</p>` : ''}<footer class="dialog-actions">${pickCatalogItem ? '' : button('Gestisci creature', 'library')}${itemsButton()}</footer><details><summary>${tr('Fonti e licenze')}</summary><p data-user-text>${e(pack.attribution)}</p></details>`;
      return;
    }
    const collections = new Map(
      pack.entries.map((beast) => [beast.collection?.id || '@personal', collectionLabel(beast)]),
    );
    if (collectionFilter && !collections.has(collectionFilter)) collectionFilter = '';
    const ratings = [...new Set(pack.entries.map((beast) => beast.cr.trim()).filter(Boolean))].sort(
      (a, b) => rating(a) - rating(b) || a.localeCompare(b),
    );
    modal.innerHTML = `${heading(tr(pick ? 'Aggiungi creatura' : 'Gestisci creature'))}<p>${tr(pick ? 'Scegli una creatura già caricata. Per importare un archivio usa Database → Carica.' : 'Archivio personale nel browser, separato dalle campagne. Esporta il JSON per conservarne una copia.')}</p>${pick ? `<div class="beast-creation-choice"><strong>${tr('Scegli una creatura dal database')}</strong><span>${tr('oppure')}</span>${button('Crea una creatura solo sulla mappa', 'custom')}</div>` : `<div class="journal-index-actions">${button('Nuova creatura', 'new')}${button('Carica database', 'load')}${button('Esporta creature', 'export')}${button('Esporta database', 'export-database')}${itemsButton()}</div>`}<div class="journal-grid catalog-filters"><label class="journal-field">${tr('Cerca')}<input type="search" id="beast-search" autocomplete="off"></label><label class="journal-field">Collection<select id="beast-collection"><option value="">${tr('Tutte le collection')}</option>${[...collections].map(([id, name]) => `<option data-user-text value="${e(id)}" ${collectionFilter === id ? 'selected' : ''}>${e(name)}</option>`).join('')}</select></label><label class="journal-field">${tr('Grado di Sfida (GS)')}<select id="beast-cr"><option value="">${tr('Tutti i GS')}</option>${ratings.map((cr) => `<option data-user-text value="${e(cr)}">${e(cr)}</option>`).join('')}</select></label>${pick ? '' : `<label class="journal-checkbox"><input type="checkbox" id="beast-incomplete"> ${tr('Mostra voci da completare')}</label>`}</div><div id="beast-results"></div><footer class="dialog-actions"></footer>`;
    list();
  }
  const selectedBeast = () => pack.entries.find((entry) => entry.id === selectedId);
  const selectedItem = () => catalog?.entries.find((entry) => entry.id === selectedItemId);
  const itemLabels = new Map(Object.values(itemGroups).flatMap((types) => Object.entries(types)));
  const itemLabel = (item: CatalogItem) => tr(itemLabels.get(itemType(item)) ?? '');
  const price = (item: CatalogItem) => {
    const currency =
      getLanguage() === 'it' ? { GP: 'mo', SP: 'ma', CP: 'mr' } : { GP: 'GP', SP: 'SP', CP: 'CP' };
    const value = item.price
      ? `${new Intl.NumberFormat(getLanguage()).format(item.price.amount)} ${currency[item.price.currency]}`
      : tr('Senza prezzo');
    return (
      value + (item.pricing === 'rarity-plus-base' ? ` + ${tr('costo dell’oggetto base')}` : '')
    );
  };

  function listItems() {
    if (!catalog) return;
    const search = modal.querySelector<HTMLInputElement>('#item-search')!.value;
    const category = modal.querySelector<HTMLSelectElement>('#item-category')!.value;
    const results = modal.querySelector<HTMLElement>('#item-results')!;
    const items = itemIndex
      .search(
        search,
        (item) =>
          (!category || category === itemType(item)) &&
          (!search ||
            catalogSearch(
              `${item.name} ${item.nameIt ?? ''} ${itemLabel(item)} ${item.subcategory ?? ''} ${item.rarity ?? ''}`,
            ).includes(catalogSearch(search))),
      )
      .sort((a, b) => a.name.localeCompare(b.name, getLanguage()));
    results.innerHTML = items.length
      ? `${catalogResultCount(items.length, tr('Risultati'))}<section class="catalog-results-group"><ul>${items
          .map((item) =>
            catalogRow(
              'data-item-row',
              item.id,
              itemName(item),
              item.description || `${itemLabel(item)} · ${price(item)}`,
              catalogPortrait(item.portrait),
            ),
          )
          .join('')}</ul></section>`
      : `<p role="status">${tr('Nessun oggetto trovato.')}</p>`;
  }

  function list() {
    const search = modal.querySelector<HTMLInputElement>('#beast-search')!.value;
    const cr = modal.querySelector<HTMLSelectElement>('#beast-cr')!.value;
    const showIncomplete = modal.querySelector<HTMLInputElement>('#beast-incomplete')?.checked;
    const language = getLanguage();
    const rows = beastIndex
      .search(
        search,
        (b) =>
          (!b.incomplete || showIncomplete === true) &&
          (!cr || b.cr.trim() === cr) &&
          (!collectionFilter || (b.collection?.id || '@personal') === collectionFilter),
      )
      .sort((a, b) => beastName(a, language).localeCompare(beastName(b, language), language))
      .map((b) =>
        catalogRow(
          'data-beast-row',
          b.id,
          beastName(b, language),
          beastDescription(b, language) || `${tr('GS')} ${b.cr || '—'} · ${collectionLabel(b)}`,
          catalogPortrait(b.portrait),
        ),
      );
    modal.querySelector('#beast-results')!.innerHTML = rows.length
      ? `${catalogResultCount(rows.length, tr('Risultati'))}<section class="catalog-results-group"><ul>${rows.join('')}</ul></section>`
      : `<p role="status">${tr(pack.entries.length ? 'Nessuna creatura trovata.' : 'Nessuna creatura. Usa Database → Carica.')}</p>`;
  }

  function detailCard(publicCard = false): CatalogCard {
    const enabled = (key: string) =>
      !publicCard || !!modal.querySelector<HTMLInputElement>(`[name="public-${key}"]`)?.checked;
    const title = (name: string) =>
      publicCard
        ? modal.querySelector<HTMLInputElement>('[name="public-name"]')!.value.trim() || name
        : name;
    const item = itemsMode ? selectedItem() : undefined;
    if (item) {
      const fields: [string, string][] = [];
      if (enabled('details')) {
        fields.push([tr('Categoria'), itemLabel(item)]);
        if (item.rarity) fields.push([tr('Rarità'), item.rarity]);
        if (item.attunement !== undefined)
          fields.push([tr('Sintonia'), tr(item.attunement ? 'Richiesta' : 'Non richiesta')]);
      }
      if (!publicCard) {
        fields.push([tr('Prezzo'), price(item)]);
        if (item.quantity) fields.push([tr('Quantità'), String(item.quantity)]);
        if (item.page) fields.push([tr('Pagina della fonte'), String(item.page)]);
      }
      const effect = enabled('effect')
        ? [item.description, item.properties].filter((text): text is string => !!text)
        : [];
      if (!effect.length && !publicCard)
        effect.push(tr('Descrizione non inclusa in questo catalogo.'));
      return {
        title: title(itemName(item)),
        portrait: enabled('portrait') ? item.portrait : undefined,
        subtitle: !publicCard ? (catalog?.name ?? '') : '',
        fields,
        effect,
      };
    }
    const beast = selectedBeast()!;
    const fields: [string, string][] = [];
    if (enabled('details')) {
      if (beast.category) fields.push([tr('Categoria'), beast.category]);
      if (beast.cr) fields.push([tr('GS'), beast.cr]);
      if (beast.ac !== null) fields.push([tr('CA'), String(beast.ac)]);
      if (beast.hp !== null) fields.push([tr('PF massimi'), String(beast.hp)]);
    }
    const description = beastDescription(beast, getLanguage());
    const effect = enabled('effect') && description ? [description] : [];

    return {
      title: title(beastName(beast, getLanguage())),
      portrait: enabled('portrait') ? beast.portrait : undefined,
      subtitle: publicCard
        ? ''
        : [
            collectionLabel(beast),
            beast.originCollection?.name,
            beast.originCollection?.edition,
            beast.incomplete && tr('Da completare'),
          ]
            .filter(Boolean)
            .join(' · '),
      fields,
      effect,
      source: publicCard ? undefined : beast.source,
      sourceUrl: publicCard ? undefined : beast.sourceUrl,
    };
  }

  function renderDetail() {
    const card = detailCard();
    const checkbox = (key: string, label: string, checked = false) =>
      `<label class="journal-checkbox"><input type="checkbox" name="public-${key}" ${checked ? 'checked' : ''}> ${tr(label)}</label>`;
    const content = preview
      ? `<div class="catalog-preview-options">
          ${field('Nome mostrato ai giocatori', 'public-name', card.title, 'text', 'maxlength="200"')}
          ${card.portrait ? checkbox('portrait', 'Immagine', true) : ''}
          ${checkbox('details', 'Caratteristiche')}
          ${checkbox('effect', itemsMode ? 'Descrizione e proprietà' : 'Descrizione')}
         </div><article id="catalog-preview" class="catalog-card"></article>`
      : `<article id="${itemsMode ? 'item-detail' : 'beast-preview'}" class="catalog-card">${catalogCardHTML(card)}</article>${!itemsMode && selectedBeast()?.notes ? `<details class="catalog-reference-notes"><summary>${tr('Statistiche, capacità e azioni')}</summary><p class="catalog-card-text" data-user-text>${e(selectedBeast()!.notes)}</p></details>` : ''}`;
    modal.innerHTML = `${heading(tr(preview ? 'Anteprima per i giocatori' : itemsMode ? 'Scheda oggetto' : 'Scheda creatura'))}${content}
      <footer class="dialog-actions">${
        preview
          ? button('Torna alla scheda', 'detail') + button('Mostra sulla TV', 'present', 'primary')
          : button('Torna ai risultati', 'results') +
            button('Mostra scheda ai giocatori', 'preview') +
            (itemsMode
              ? pickCatalogItem
                ? button('Aggiungi al tesoro', 'pick-item', 'primary')
                : ''
              : pick
                ? button('Scegli e piazza sulla mappa', 'place', 'primary')
                : button('Modifica modello', 'edit', 'primary'))
      }
      </footer>`;
    if (preview) renderPreview();
    const place = modal.querySelector<HTMLButtonElement>('[data-beast-action="place"]');
    if (place) place.disabled = !!selectedBeast()?.incomplete;
  }

  function renderPreview() {
    modal.querySelector('#catalog-preview')!.innerHTML = catalogCardHTML(detailCard(true));
  }

  function returnToResults() {
    detail = false;
    preview = false;
    if (!listFrame) {
      render();
      return;
    }
    modal.replaceChildren(listFrame);
    modal.querySelector<HTMLButtonElement>('[data-beast-action="stop"]')!.hidden =
      !options.isPresenting();
    modal.querySelector('.drawer-body')!.scrollTop = listScroll;
    lastRow?.focus({ preventScroll: true });
    listFrame = undefined;
    lastRow = undefined;
  }

  async function reload() {
    const [creatures, items, spells, deities] = await Promise.all([
      readBestiary(),
      readItemCatalog(),
      readSpellCatalog(),
      readDeityCatalog(),
    ]);
    pack = creatures;
    catalog = items;
    beastIndex = new DatabaseIndex(
      pack.entries,
      (beast) =>
        `${beast.name} ${beast.englishName} ${beast.category} ${beast.cr} ${beast.source} ${beast.collection?.name || ''} ${beast.collection?.edition || ''}`,
    );
    itemIndex = new DatabaseIndex(
      catalog?.entries ?? [],
      (item) =>
        `${item.name} ${item.nameIt ?? ''} ${itemLabel(item)} ${item.subcategory ?? ''} ${item.rarity ?? ''}`,
    );
    spellCount = spells?.entries.filter(({ language }) => language === getLanguage()).length ?? 0;
    deityCount = deities?.entries.length ?? 0;
    draft = null;
    detail = preview = false;
    listFrame = undefined;
    lastRow = undefined;
    render();
  }
  document.addEventListener('gitrealms-language', () => {
    if (!modal.open || draft || detail) return;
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
    if (preview) {
      renderPreview();
      return;
    }
    const { id } = event.target as HTMLElement;
    if (id === 'beast-search') list();
    if (id === 'item-search') listItems();
  });
  modal.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id === 'beast-cr' || input.id === 'beast-incomplete') list();
    if (input.id === 'item-category') listItems();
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
    if (busy) return;
    const row = (event.target as Element).closest<HTMLButtonElement>(
      '[data-beast-row], [data-item-row]',
    );
    if (row) {
      if (itemsMode) selectedItemId = row.dataset.itemRow!;
      else selectedId = row.dataset.beastRow!;
      listFrame = modal.firstElementChild as HTMLElement;
      listScroll = modal.querySelector('.drawer-body')!.scrollTop;
      lastRow = row;
      detail = true;
      render();
      modal.querySelector<HTMLButtonElement>('[data-beast-action="results"]')!.focus();
      return;
    }
    const node = (event.target as Element).closest<HTMLElement>('[data-beast-action]');
    const action = node?.dataset.beastAction;
    if (!action || busy) return;
    let focusAfter: string | undefined;
    const run = async () => {
      if (action === 'close') modal.close();
      if (action === 'results') returnToResults();
      if (action === 'detail' || action === 'preview' || action === 'present') {
        if (action === 'present') options.present(detailCard(true));
        preview = action === 'preview';
        render();
        focusAfter = preview ? '[name="public-name"]' : '[data-beast-action="results"]';
      }
      if (action === 'stop') {
        options.stop();
        node!.hidden = true;
        focusAfter = '[data-beast-action="close"]';
      }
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
      if (action === 'edit' && selectedBeast()) {
        draft = structuredClone(selectedBeast()!);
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
      if (action === 'load-complete') {
        imported = false;
        downloading = true;
        render();
        try {
          const bar = modal.querySelector<HTMLProgressElement>('#srd-progress')!;
          const label = modal.querySelector<HTMLElement>('#srd-progress-label')!;
          const percent = modal.querySelector<HTMLElement>('#srd-progress-percent')!;
          const database = await fetchDatabase((progress) => {
            if (progress === 'validate') {
              bar.removeAttribute('value');
              percent.hidden = true;
              label.textContent = tr('Verifica del catalogo…');
            } else if (bar.value !== progress) {
              bar.value = progress;
              percent.textContent = `${progress}%`;
            }
          });
          label.textContent = tr('Salvataggio nel browser…');
          await importBestiary(
            database.creatures,
            database.items,
            database.spells,
            'merge',
            database.deities,
            true,
            database.source,
          );
          imported = true;
          itemsMode = !!pickCatalogItem;
        } finally {
          downloading = false;
          await reload();
        }
      }
      if (action === 'export')
        download(serialize(await readBestiary()), 'gitrealms-creature-personali.json');
      if (action === 'export-database') {
        const database = serializeDatabase(await readDatabase());
        download(
          new Blob([JSON.stringify(database, null, 2)], { type: 'application/json' }),
          'gitrealms-database.json',
        );
      }
      if (action === 'pick-item' && pickCatalogItem) {
        const item = selectedItem();
        if (!item) return;
        const callback = pickCatalogItem;
        modal.close();
        callback(item);
      }
      if (action === 'place') {
        const b = selectedBeast();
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
              if (data?.format === 'gitrealms-database') {
                const database = parseDatabase(data);
                await importBestiary(
                  database.creatures,
                  database.items,
                  database.spells,
                  database.spells ? 'merge' : 'replace',
                  database.deities,
                  true,
                  database.source,
                );
              } else if (data?.format === 'gitrealms-items')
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
        if (focusAfter) modal.querySelector<HTMLElement>(focusAfter)?.focus();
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
