import { layoutDrawer, mountDrawer } from '../../ui/drawer.ts';
import { clone, escapeHTML as e, uid } from '../../domain/model.ts';
import {
  attitudes,
  isCharacterKind,
  newJournalTitles,
  journalKinds,
  journalAssets,
  journalOwner,
  newJournalEntry,
  validJournalEntry,
  worldStatuses,
} from './journal.ts';
import { mediaFiles, validateMedia } from '../media/media-assets.ts';
import { imageBlob, staticImage } from '../media/media-paths.ts';
import { icon } from '../../ui/ui.ts';
import { tr } from '../../ui/i18n.ts';
import type { CatalogItem } from '../catalogs/item-catalog.ts';
import type {
  AnyEntity,
  Campaign,
  JournalEntry,
  JournalOwner,
  JournalKind,
  Marker,
} from '../../domain/types.ts';

export interface JournalTarget {
  entry: JournalEntry;
  owner?: JournalOwner;
  fresh?: AnyEntity;
}
interface Options {
  campaign: () => Campaign;
  files: () => Map<string, Blob>;
  index: () => { key: string; target: JournalTarget }[];
  commit: (target: JournalTarget, assets: Map<string, Blob>) => Promise<void>;
  remove: (owner: JournalOwner) => void;
  deleteEntry: (id: string) => void;
  present: (path: string, blob?: Blob) => Promise<void>;
  sceneNotes: () => void;
  dmDiary: () => void;
  bestiary: () => void;
  chooseItem: (pick: (item: CatalogItem) => void) => Promise<void>;
  report: (error: unknown) => void;
}
type Tab = 'sheet' | 'situation' | 'materials' | 'links';
const tabs: Record<Tab, string> = {
  sheet: 'Scheda',
  situation: 'Situazione',
  materials: 'Materiali',
  links: 'Legami',
};
const button = (text: string, action: string, cls = '') =>
  `<button type="button" class="button ${cls}" data-journal-action="${action}">${text}</button>`;

export function createJournalDrawer(parent: HTMLElement, options: Options) {
  const root = document.createElement('aside');
  root.id = 'journal-drawer';
  root.className = 'journal-drawer panel-frame';
  root.hidden = true;
  root.setAttribute('aria-label', 'Taccuino del Master');
  root.innerHTML = `<form id="journal-form"><header class="journal-header panel-heading"><div class="journal-top"><button class="icon-button" type="button" data-journal-action="back" title="Indietro" aria-label="Indietro">←</button><button class="text-button" type="button" data-journal-action="index">Taccuino</button><span class="journal-header-actions"><button type="button" class="icon-button" data-journal-action="expand" title="Espandi la scheda" aria-label="Espandi la scheda">${icon('fit')}</button><button type="button" class="icon-button" data-journal-action="close" title="Chiudi" aria-label="Chiudi">${icon('close')}</button></span></div><h2 id="journal-name" data-user-text></h2><div id="journal-meta"></div></header><nav id="journal-tabs" class="journal-tabs" role="tablist" aria-label="Contenuti della scheda"></nav><div id="journal-body" class="journal-body panel-body"></div><footer class="journal-footer panel-footer"><span id="journal-status" role="status"></span><div>${button('Annulla', 'cancel')}<button class="button primary" type="submit" id="journal-save">Salva</button></div></footer></form>`;
  parent.append(root);
  const get = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const body = get('#journal-body');
  const form = get<HTMLFormElement>('#journal-form');
  const chooser = document.createElement('dialog');
  chooser.addEventListener('cancel', (event) => event.preventDefault());
  chooser.classList.add('journal-dialog');
  mountDrawer(chooser);
  document.body.append(chooser);
  let initial: JournalEntry | null = null;
  let target: JournalTarget | null = null,
    baseline = '',
    draft: JournalEntry | null = null,
    tab: Tab = 'sheet';
  let assets = new Map<string, Blob>(),
    newFact = '',
    query = '',
    filter = '',
    expanded = false,
    busy = false;
  const history: { target: JournalTarget; tab: Tab }[] = [];
  const urls = new Map<string, { blob: Blob; url: string }>();
  let rows = new Map<string, JournalTarget>();
  const dirty = () => !!draft && (JSON.stringify(draft) !== baseline || !!newFact.trim());
  const file = (path: string) => assets.get(path) || options.files().get(path);
  const url = (path: string) => {
    const blob = file(path);
    if (!blob) return '';
    if (urls.get(path)?.blob !== blob) {
      const old = urls.get(path);
      if (old) URL.revokeObjectURL(old.url);
      urls.set(path, { blob, url: URL.createObjectURL(blob) });
    }
    return urls.get(path)!.url;
  };
  function dispose() {
    for (const asset of urls.values()) URL.revokeObjectURL(asset.url);
    urls.clear();
  }
  function visibility(open: boolean) {
    root.hidden = !open;
    parent.classList.toggle('journal-open', open);
  }
  function status() {
    get('#journal-status').textContent = dirty() ? tr('Modifiche da salvare') : tr('Solo Master');
    get('#journal-status').classList.toggle('dirty', dirty());
    get<HTMLButtonElement>('#journal-save').disabled = !dirty() || busy;
    get<HTMLButtonElement>('[data-journal-action=cancel]').disabled = !dirty() || busy;
  }
  function dialog(title: string, content: string, footer: string) {
    chooser.innerHTML = `<header><h2>${title}</h2><button type="button" class="icon-button" data-journal-dialog-close aria-label="Chiudi">${icon('close')}</button></header>${content}<footer>${footer}</footer>`;
    chooser
      .querySelector('[data-journal-dialog-close]')!
      .addEventListener('click', () => chooser.close());
    layoutDrawer(chooser);
    chooser.showModal();
  }
  async function save() {
    if (!draft || !target || busy) return false;
    try {
      if (!draft.name.trim()) throw new Error('Inserisci il nome della scheda.');
      const saved = clone(draft);
      saved.name = saved.name.trim();
      if (newFact.trim()) saved.facts.push({ id: uid(), text: newFact.trim() });
      if (!validJournalEntry(saved))
        throw new Error('Controlla i dati della scheda e i punti ferita.');
      busy = true;
      status();
      const used = new Map([...assets].filter(([path]) => journalAssets(saved).includes(path)));
      await options.commit({ ...target, entry: saved }, used);
      target = { ...target, entry: clone(saved), fresh: undefined };
      draft = clone(saved);
      initial = clone(saved);
      baseline = JSON.stringify(draft);
      newFact = '';
      assets.clear();
      render();
      return true;
    } catch (error) {
      options.report(error);
      return false;
    } finally {
      busy = false;
      status();
    }
  }
  async function guard(action: () => void | Promise<void>) {
    if (busy) return false;
    if (
      dirty() &&
      !(
        target?.fresh &&
        !draft?.name.trim() &&
        JSON.stringify(draft) === JSON.stringify(initial) &&
        !newFact.trim()
      )
    ) {
      const choice = await new Promise<string>((resolve) => {
        dialog(
          tr('Conservare le modifiche?'),
          `<p>${tr('La scheda contiene modifiche non salvate.')}</p>`,
          `${button(tr('Continua a modificare'), 'stay')}${button(tr('Scarta'), 'discard')}${button(tr('Salva'), 'save', 'primary')}`,
        );
        const closed = () => {
          if (chooser.open) return;
          chooser.removeEventListener('close', closed);
          resolve('stay');
        };
        chooser.addEventListener('close', closed);
        for (const button of chooser.querySelectorAll<HTMLButtonElement>('[data-journal-action]')) {
          button.onclick = () => {
            chooser.removeEventListener('close', closed);
            chooser.close();
            resolve(button.dataset.journalAction!);
          };
        }
      });
      if (choice === 'stay' || (choice === 'save' && !(await save()))) return false;
      if (choice === 'discard' && initial) {
        draft = clone(initial);
        baseline = JSON.stringify(draft);
        newFact = '';
        assets.clear();
      }
    }
    await action();
    return true;
  }
  function load(next: JournalTarget, nextTab: Tab = 'sheet', push = true) {
    if (push && target && draft) history.push({ target: { ...target, entry: clone(draft) }, tab });
    dispose();
    target = { ...next, entry: clone(next.entry) };
    draft = clone(next.entry);
    initial = clone(draft);
    baseline = next.fresh ? '' : JSON.stringify(draft);
    tab = nextTab;
    assets = new Map();
    newFact = '';
    visibility(true);
    render();
    body.scrollTop = 0;
  }
  function close() {
    visibility(false);
    target = null;
    draft = null;
    assets.clear();
    history.length = 0;
    dispose();
    body.replaceChildren();
    get('#journal-tabs').replaceChildren();
  }
  function index(search = '') {
    dispose();
    target = null;
    draft = null;
    assets.clear();
    newFact = '';
    query = search;
    visibility(true);
    render();
    get<HTMLInputElement>('#journal-search').focus();
  }
  function input(label: string, key: string, value: string | number, type = 'text', attrs = '') {
    return `<label class="journal-field"><span>${label}</span><input name="${key}" type="${type}" value="${e(String(value))}" ${attrs}></label>`;
  }
  function area(label: string, key: string, value: string, rows = 3) {
    return `<label class="journal-field"><span>${label}</span><textarea name="${key}" rows="${rows}">${e(value)}</textarea></label>`;
  }
  function header() {
    get('#journal-name').textContent =
      draft?.name || (draft ? tr(newJournalTitles[draft.kind]) : tr('Taccuino della campagna'));
    const a = draft && attitudes[draft.attitude];
    get('#journal-meta').innerHTML = draft
      ? `<span>${tr(journalKinds[draft.kind])}</span>${draft.status ? `<span class="world-status world-status-${e(draft.status)}">${tr(worldStatuses[draft.status])}</span>` : ''}${isCharacterKind(draft.kind) && a ? `<span style="color:${a.color}">${a.glyph} ${tr(a.label)}</span>` : ''}<span data-user-text>${e(draft.location)}</span>`
      : `<span>${tr('Informazioni di gioco · Solo Master')}</span>`;
    get('[data-journal-action=back]').hidden = !history.length;
    root.classList.toggle('expanded', expanded);
    get('[data-journal-action=expand]').title = tr(
      expanded ? 'Riduci la scheda' : 'Espandi la scheda',
    );
    get('[data-journal-action=expand]').setAttribute(
      'aria-label',
      get('[data-journal-action=expand]').title,
    );
    get('[data-journal-action=close]').title = tr('Chiudi la scheda');
    get('[data-journal-action=close]').setAttribute('aria-label', tr('Chiudi la scheda'));
    get('#journal-tabs').hidden = !draft;
    get('.journal-footer').hidden = !draft;
    get('#journal-tabs').innerHTML = draft
      ? Object.entries(tabs)
          .map(
            ([id, label]) =>
              `<button type="button" role="tab" id="journal-tab-${id}" aria-controls="journal-body" aria-selected="${id === tab}" tabindex="${id === tab ? 0 : -1}" data-journal-tab="${id}">${label}${id === 'materials' ? ` <span class="journal-count">${draft!.materials.length}</span>` : ''}</button>`,
          )
          .join('')
      : '';
    if (draft) {
      body.setAttribute('role', 'tabpanel');
      body.setAttribute('aria-labelledby', `journal-tab-${tab}`);
    } else {
      body.removeAttribute('role');
      body.removeAttribute('aria-labelledby');
    }
    status();
  }
  function list() {
    rows = new Map(
      options
        .index()
        .filter(
          (row) =>
            (!filter || row.target.entry.kind === filter) &&
            `${row.target.entry.name} ${row.target.entry.description} ${row.target.entry.role} ${row.target.entry.alignment} ${row.target.entry.personality} ${row.target.entry.location} ${row.target.entry.status || ''} ${row.target.entry.stats?.loot || ''} ${row.target.entry.facts.map((f) => f.text).join(' ')} ${row.target.entry.links.map((link) => link.reason).join(' ')}`
              .toLocaleLowerCase()
              .includes(query.toLocaleLowerCase()),
        )
        .map((row) => [row.key, row.target]),
    );
    get('#journal-list').innerHTML =
      [...rows]
        .sort(([, a], [, b]) =>
          a.entry.name.localeCompare(b.entry.name, 'it', { numeric: true, sensitivity: 'base' }),
        )
        .map(
          ([key, row]) =>
            `<button type="button" class="journal-relation" data-journal-row="${e(key)}"><span class="journal-glyph" style="color:${isCharacterKind(row.entry.kind) ? attitudes[row.entry.attitude].color : '#c6f34a'}">${isCharacterKind(row.entry.kind) ? attitudes[row.entry.attitude].glyph : icon('book')}</span><span><strong data-user-text>${e(row.entry.name || tr('Senza nome'))}</strong><small>${tr(journalKinds[row.entry.kind])}<span data-user-text> · ${e(row.entry.location || row.entry.role)}</span></small></span>${icon('chevron')}</button>`,
        )
        .join('') ||
      `<p class="empty-state">${tr('Nessuna scheda trovata. Crea una scheda o apri un pin dalla mappa.')}</p>`;
  }
  function treasureContents(entry: JournalEntry) {
    const owner = target?.owner;
    const marker =
      owner?.kind === 'markers'
        ? (target?.fresh ?? journalOwner(options.campaign(), owner))
        : undefined;
    if (
      entry.kind !== 'item' ||
      (!entry.treasureItems && (marker as Marker | undefined)?.kind !== 'treasure')
    )
      return '';
    const items = entry.treasureItems ?? [];
    return `<section class="treasure-contents"><h3>${tr('Contenuto del tesoro')}</h3>${
      items
        .map(
          (item) =>
            `<div class="treasure-item"><span data-user-text>${e(item.name)}</span><label class="journal-field"><span>${tr('Quantità')}</span><input type="number" min="1" max="99999" required value="${item.quantity}" data-treasure-quantity="${e(item.itemId)}"></label><button type="button" class="icon-button" data-treasure-remove="${e(item.itemId)}" aria-label="${e(tr('Rimuovi oggetto'))}">${icon('close')}</button></div>`,
        )
        .join('') || `<p class="empty-state">${tr('Nessun oggetto nel tesoro.')}</p>`
    }${button(tr('Aggiungi dal catalogo'), 'treasure-add')}</section>`;
  }
  function render() {
    header();
    if (!draft) {
      body.innerHTML = `<div class="journal-index-actions">${Object.entries(newJournalTitles)
        .filter(([kind]) => kind !== 'monster')
        .map(([kind, label]) => button(label, `new:${kind}`))
        .join(
          '',
        )}${button('Mostri · Database', 'bestiary', 'primary')}${button('Diario del DM', 'dm-diary')}${button('Appunti della mappa', 'scene')}</div><label class="journal-field">Cerca<input id="journal-search" type="search" value="${e(query)}" placeholder="Nome, luogo, relazione o informazione…" autocomplete="off"></label><label class="journal-field">Tipo<select id="journal-filter"><option value="">Tutti</option>${Object.entries(
        journalKinds,
      )
        .sort((a, b) => a[1].localeCompare(b[1], 'it', { sensitivity: 'base' }))
        .map(
          ([id, label]) =>
            `<option value="${id}" ${filter === id ? 'selected' : ''}>${label}</option>`,
        )
        .join('')}</select></label><div id="journal-list"></div>`;
      list();
      return;
    }
    const d = draft;
    if (tab === 'sheet') {
      const existing = Object.values(options.campaign().journal || {})
        .filter((entry) => entry.id !== d.id && entry.kind === d.kind && d.kind !== 'monster')
        .sort((a, b) => a.name.localeCompare(b.name, 'it', { numeric: true, sensitivity: 'base' }));
      body.innerHTML = `${target?.fresh && d.kind !== 'monster' ? `<label class="journal-field">Collega una scheda esistente<select id="journal-binding"><option value="">${tr(newJournalTitles[d.kind])}</option>${existing.map((entry) => `<option data-user-text value="${e(entry.id)}">${e(entry.name)}</option>`).join('')}</select></label>` : ''}<div class="journal-portrait-row"><div class="journal-portrait">${d.portrait && file(d.portrait) ? `<img src="${e(url(d.portrait))}" alt="${e(d.name)}">` : `<span>${icon(isCharacterKind(d.kind) ? (d.attitude === 'hostile' ? 'creature' : 'npc') : 'book')}</span>`}</div><div><span class="journal-muted">${isCharacterKind(d.kind) ? 'Ritratto del personaggio' : 'Immagine della scheda'}</span><div class="journal-portrait-actions">${d.portrait ? button('Mostra ai giocatori', 'portrait-present') : ''}${button(d.portrait ? 'Cambia immagine' : 'Carica immagine', 'portrait-upload', 'text-button')}${d.portrait ? button('Rimuovi immagine', 'portrait-remove', 'text-button') : ''}</div></div></div>${isCharacterKind(d.kind) ? `<label class="journal-checkbox"><input type="checkbox" name="showOnMap" ${d.showOnMap ? 'checked' : ''}>${tr('Mostra il pin sulla mappa dei giocatori')}</label><p class="journal-muted">${tr('Condivide solo un simbolo neutrale coperto dalla nebbia. Ritratto, atteggiamento, nome, statistiche e note restano privati. Vale per tutti i pin collegati a questa scheda.')}</p>` : ''}${area('Descrizione breve', 'description', d.description)}<div class="journal-grid">${input('Nome', 'name', d.name, 'text', 'required maxlength="200"')}<div class="journal-field"><span>Tipo</span><strong>${tr(journalKinds[d.kind])}</strong></div>${input('Ruolo', 'role', d.role)}<label class="journal-field"><span>Stato nel mondo</span><select name="status">${Object.entries(
        worldStatuses,
      )
        .map(
          ([id, label]) =>
            `<option value="${id}" ${d.status === id ? 'selected' : ''}>${tr(label)}</option>`,
        )
        .join('')}</select></label>${
        isCharacterKind(d.kind)
          ? `<label class="journal-field">Atteggiamento verso il gruppo<select name="attitude">${Object.entries(
              attitudes,
            )
              .map(
                ([id, a]) =>
                  `<option value="${id}" ${d.attitude === id ? 'selected' : ''}>${a.glyph} ${a.label}</option>`,
              )
              .join('')}</select></label>${input('Allineamento', 'alignment', d.alignment)}`
          : ''
      }</div>${area(isCharacterKind(d.kind) ? 'Da ricordare mentre lo interpreti' : 'Dettagli del luogo o dell’oggetto', 'personality', d.personality, 2)}${treasureContents(d)}${isCharacterKind(d.kind) ? `<details class="journal-stats"><summary>Statistiche e caratteristiche</summary><div class="journal-grid">${d.kind === 'monster' ? input('Grado di Sfida (GS)', 'cr', d.stats?.cr || '', 'text', 'maxlength="20"') : ''}${input('Classe Armatura', 'ac', d.stats?.ac ?? 10, 'number', 'min="0" max="100"')}${input('PF attuali', 'hp', d.stats?.hp ?? 10, 'number', 'min="0" max="99999"')}${input('PF massimi', 'maxHp', d.stats?.maxHp ?? 10, 'number', 'min="1" max="99999"')}</div>${area('Loot / Bottino', 'loot', d.stats?.loot || '', 2)}<label class="journal-checkbox"><input type="checkbox" name="defeated" ${d.stats?.defeated ? 'checked' : ''}>Sconfitto / bottino</label></details>` : ''}${options.campaign().journal?.[d.id] ? `<details><summary>Gestione scheda</summary>${button('Elimina scheda', 'delete-entry', 'danger')}</details>` : ''}${target?.owner && !target.fresh ? `<details><summary>Posizione sulla mappa</summary><p class="journal-muted">Rimuovere il pin conserva la scheda nel taccuino.</p>${button('Rimuovi pin dalla mappa', 'remove-owner', 'danger')}</details>` : ''}`;
    } else if (tab === 'situation') {
      body.innerHTML = `<p class="journal-intro">Cosa è vero adesso. Annota anche un dettaglio inventato durante la sessione, senza collegarlo a una trama.</p>${input('Dove si trova ora', 'location', d.location)}<h3>Fatti attuali · Solo Master</h3>${d.facts.map((f) => `<div class="journal-fact"><textarea rows="2" aria-label="Fatto" data-journal-fact="${e(f.id)}" data-user-text>${e(f.text)}</textarea><button type="button" data-journal-remove-fact="${e(f.id)}" title="Rimuovi fatto" aria-label="Rimuovi fatto">${icon('close')}</button></div>`).join('')}<div class="journal-new-fact">${area('Aggiungi un fatto al volo', 'newFact', newFact, 2)}</div>`;
    } else if (tab === 'materials') {
      body.innerHTML = `<p class="journal-intro">Immagini e documenti collegati alla scheda. Restano privati finché scegli di mostrarli.</p><div class="journal-index-actions">${button('Carica file…', 'materials-upload')}${button('Collega esistente', 'materials-link')}</div>${d.materials.map((path) => materialCard(path)).join('') || '<p class="empty-state">Nessun materiale collegato.</p>'}`;
    } else {
      body.innerHTML = `<p class="journal-intro">Persone, luoghi, oggetti ed eventi collegati. Apri una scheda e usa Indietro per tornare qui.</p>${button('Aggiungi collegamento', 'links-add')}${d.links.map((link) => `<div class="journal-link"><button type="button" class="journal-relation" data-journal-open="${e(link.id)}"><span>${icon('book')}</span><span><strong data-user-text>${e(options.campaign().journal?.[link.id]?.name || tr('Scheda non disponibile'))}</strong><small data-user-text>${e(link.reason)}</small></span>${icon('chevron')}</button><label class="journal-field"><span>Relazione</span><input data-journal-reason="${e(link.id)}" value="${e(link.reason)}"></label><button type="button" class="text-button" data-journal-unlink="${e(link.id)}">Rimuovi collegamento</button></div>`).join('')}`;
    }
  }
  function materialCard(path: string) {
    const title = mediaFiles(new Map([[path, file(path)!]]), 'handouts')[0]?.title || path;
    return `<article class="journal-material">${/\.pdf$/i.test(path) ? `<span class="journal-file-icon">PDF</span>` : `<img src="${e(url(path))}" alt="">`}<div><h3 data-user-text>${e(title)}</h3>${button('Mostra ai giocatori', `present:${path}`)}</div><button type="button" class="icon-button" data-journal-remove-material="${e(path)}" title="Scollega il materiale" aria-label="Scollega il materiale">${icon('close')}</button></article>`;
  }
  async function upload(portrait: boolean) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = portrait ? 'image/*' : 'image/*,application/pdf';
    input.multiple = !portrait;
    input.onchange = async () => {
      if (!draft) return;
      const current = draft;
      try {
        const added: [string, Blob][] = [];
        for (const selected of input.files || []) {
          if (portrait && !staticImage(selected.name))
            throw new Error('Scegli un’immagine per il ritratto.');
          const blob = imageBlob(selected, selected.name);
          await validateMedia(blob, selected.name, 'handouts');
          added.push([`handouts/${uid()}_${encodeURIComponent(selected.name)}`, blob]);
        }
        if (draft !== current) return;
        for (const [path, blob] of added) {
          assets.set(path, blob);
          if (portrait) draft.portrait = path;
          else draft.materials.push(path);
        }
        render();
      } catch (error) {
        options.report(error);
      }
    };
    input.click();
  }
  root.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id === 'journal-search') {
      query = input.value;
      list();
      return;
    }
    if (!draft) return;
    if (input.name === 'showOnMap') draft.showOnMap = input.checked;
    else if (input.name === 'newFact') newFact = input.value;
    else if (input.dataset.treasureQuantity) {
      const item = draft.treasureItems?.find(
        (entry) => entry.itemId === input.dataset.treasureQuantity,
      );
      if (item) item.quantity = Number(input.value);
    } else if (input.dataset.journalFact) {
      const fact = draft.facts.find((f) => f.id === input.dataset.journalFact);
      if (fact) fact.text = input.value;
    } else if (input.dataset.journalReason) {
      const link = draft.links.find((l) => l.id === input.dataset.journalReason);
      if (link) link.reason = input.value;
    } else if (input.name === 'defeated') {
      draft.stats ||= { ac: 10, hp: 10, maxHp: 10, loot: '' };
      draft.stats.defeated = input.checked;
      if (input.checked) draft.stats.hp = 0;
      get<HTMLInputElement>('[name=hp]').value = String(draft.stats.hp);
    } else if (['ac', 'hp', 'maxHp', 'loot', 'cr'].includes(input.name)) {
      draft.stats ||= { ac: 10, hp: 10, maxHp: 10, loot: '' };
      Object.assign(draft.stats, {
        [input.name]: ['loot', 'cr'].includes(input.name) ? input.value : Number(input.value),
      });
    } else if (
      [
        'name',
        'description',
        'role',
        'alignment',
        'personality',
        'location',
        'attitude',
        'status',
      ].includes(input.name)
    )
      Object.assign(draft, { [input.name]: input.value });
    // Keep focus and authored text while updating only the private heading.
    get('#journal-name').textContent = draft.name || tr(newJournalTitles[draft.kind]);
    status();
  });
  root.addEventListener('change', (event) => {
    const input = event.target as HTMLSelectElement;
    if (input.id === 'journal-filter') {
      filter = input.value;
      list();
    }
    if (input.id === 'journal-binding' && input.value && target) {
      const entry = options.campaign().journal?.[input.value];
      const next = target;
      if (entry && entry.kind === draft?.kind && entry.kind !== 'monster')
        void guard(() => load({ ...next, entry }, 'sheet', false));
    }
  });
  root.addEventListener('click', (event) => {
    event.stopPropagation();
    const node =
      event.target instanceof Element ? event.target.closest<HTMLElement>('button') : null;
    if (!node) return;
    const run = async () => {
      if (node.dataset.journalTab) {
        tab = node.dataset.journalTab as Tab;
        render();
        body.scrollTop = 0;
        return;
      }
      if (node.dataset.journalRow) {
        const row = rows.get(node.dataset.journalRow);
        if (row) await guard(() => load(row));
      }
      if (node.dataset.journalOpen) {
        const entry = options.campaign().journal?.[node.dataset.journalOpen];
        if (entry) await guard(() => load({ entry }));
      }
      if (node.dataset.journalRemoveFact && draft) {
        draft.facts = draft.facts.filter((f) => f.id !== node.dataset.journalRemoveFact);
        render();
      }
      if (node.dataset.journalRemoveMaterial && draft) {
        draft.materials = draft.materials.filter((p) => p !== node.dataset.journalRemoveMaterial);
        render();
      }
      if (node.dataset.journalUnlink && draft) {
        draft.links = draft.links.filter((l) => l.id !== node.dataset.journalUnlink);
        render();
      }
      if (node.dataset.treasureRemove && draft?.treasureItems) {
        draft.treasureItems = draft.treasureItems.filter(
          (item) => item.itemId !== node.dataset.treasureRemove,
        );
        render();
      }
      const action = node.dataset.journalAction;
      if (action === 'treasure-add' && draft) {
        const current = draft;
        await options.chooseItem((item) => {
          if (draft !== current) return;
          const items = (current.treasureItems ??= []);
          const existing = items.find((entry) => entry.itemId === item.id);
          if (existing) existing.quantity = Math.min(99999, existing.quantity + 1);
          else items.push({ itemId: item.id, name: item.name, quantity: 1 });
          render();
          get('[data-journal-action=treasure-add]').focus();
        });
      }

      if (action === 'close') await guard(close);
      if (action === 'index') await guard(() => index());
      if (action === 'expand') {
        expanded = !expanded;
        root.classList.toggle('expanded', expanded);
        node.setAttribute('aria-label', tr(expanded ? 'Riduci la scheda' : 'Espandi la scheda'));
      }
      if (action === 'back')
        await guard(() => {
          const prev = history.pop();
          if (prev) load(prev.target, prev.tab, false);
          else index();
        });
      if (action?.startsWith('new:')) {
        const kind = action.slice(4) as JournalKind;
        if (Object.hasOwn(newJournalTitles, kind))
          await guard(() => load({ entry: newJournalEntry(uid(), kind) }));
      }
      if (action === 'bestiary')
        await guard(() => {
          close();
          options.bestiary();
        });
      if (action === 'scene')
        await guard(() => {
          close();
          options.sceneNotes();
        });
      if (action === 'dm-diary')
        await guard(() => {
          close();
          options.dmDiary();
        });
      if (action === 'cancel' && target) {
        if (target.fresh || (!target.owner && !options.campaign().journal?.[target.entry.id]))
          close();
        else if (initial) load({ ...target, entry: clone(initial) }, tab, false);
      }
      if (action === 'portrait-upload') await upload(true);
      if (action === 'materials-upload') await upload(false);
      if (action === 'portrait-remove' && draft) {
        delete draft.portrait;
        render();
      }
      if (action === 'portrait-present' && draft?.portrait)
        await options.present(draft.portrait, file(draft.portrait));
      if (action?.startsWith('present:')) {
        const path = action.slice(8);
        await options.present(path, file(path));
      }
      if (action === 'delete-entry' && draft) {
        const id = draft.id;
        await guard(() => {
          dialog(
            tr('Elimina scheda'),
            `<p>${tr('I pin restano sulla mappa. I collegamenti alla scheda vengono rimossi; i file rimangono nell’archivio. Puoi annullare questa operazione.')}</p>`,
            button(tr('Elimina scheda'), 'confirm-delete', 'danger'),
          );
          chooser.querySelector<HTMLButtonElement>(
            '[data-journal-action=confirm-delete]',
          )!.onclick = () => {
            options.deleteEntry(id);
            chooser.close();
            close();
          };
        });
      }
      if (action === 'remove-owner' && target?.owner)
        await guard(() => {
          options.remove(target!.owner!);
          close();
        });
      if (action === 'materials-link' && draft) {
        dialog(
          tr('Collega un materiale'),
          mediaFiles(options.files(), 'handouts')
            .map(
              (m) =>
                `<button type="button" class="journal-relation" data-journal-pick-material="${e(m.path)}" ${draft!.materials.includes(m.path) ? 'disabled' : ''}><strong data-user-text>${e(m.title)}</strong>${icon('plus')}</button>`,
            )
            .join('') ||
            `<p>${tr('Nessun materiale disponibile. Carica un file dalla scheda.')}</p>`,
          '',
        );
        chooser.querySelectorAll<HTMLButtonElement>('[data-journal-pick-material]').forEach(
          (b) =>
            (b.onclick = () => {
              draft!.materials.push(b.dataset.journalPickMaterial!);
              chooser.close();
              render();
            }),
        );
      }
      if (action === 'links-add' && draft) {
        const entries = Object.values(options.campaign().journal || {}).filter(
          (v) => v.id !== draft!.id && !draft!.links.some((l) => l.id === v.id),
        );
        dialog(
          tr('Aggiungi collegamento'),
          entries
            .map(
              (v) =>
                `<button type="button" class="journal-relation" data-journal-pick-link="${e(v.id)}"><strong data-user-text>${e(v.name)}</strong>${icon('plus')}</button>`,
            )
            .join('') || `<p>${tr('Crea e salva un’altra scheda per collegarla.')}</p>`,
          '',
        );
        chooser.querySelectorAll<HTMLButtonElement>('[data-journal-pick-link]').forEach(
          (b) =>
            (b.onclick = () => {
              draft!.links.push({ id: b.dataset.journalPickLink!, reason: '' });
              chooser.close();
              render();
            }),
        );
      }
    };
    void run().catch(options.report);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void save();
  });
  get('#journal-tabs').addEventListener('keydown', (event) => {
    const keys = Object.keys(tabs) as Tab[];
    const current = keys.indexOf(tab);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % 4;
    else if (event.key === 'ArrowLeft') next = (current + 3) % 4;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = 3;
    else return;
    event.preventDefault();
    tab = keys[next];
    render();
    get(`#journal-tab-${tab}`).focus();
  });
  root.addEventListener('keydown', (event) => {
    if (
      (event.target as HTMLElement).id === 'journal-search' &&
      (event.key === 'Enter' || event.key === 'ArrowDown')
    ) {
      event.preventDefault();
      const first = body.querySelector<HTMLButtonElement>('[data-journal-row]');
      if (event.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (!root.hidden && dirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (root.hidden || document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        void guard(close);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopImmediatePropagation();
        void save();
      }
    },
    true,
  );
  document.addEventListener('gitrealms-language', () => {
    if (!root.hidden) render();
  });
  return {
    get isOpen() {
      return !root.hidden;
    },
    get isDirty() {
      return dirty();
    },
    showsOwner: (owner: JournalOwner) =>
      target?.owner?.id === owner.id &&
      target.owner.mapId === owner.mapId &&
      target.owner.kind === owner.kind,
    open: (next: JournalTarget | (() => JournalTarget), pending = new Map<string, Blob>()) =>
      guard(() => {
        load(typeof next === 'function' ? next() : next);
        assets = new Map(pending);
        render();
      }),
    openIndex: (search = '') => guard(() => index(search)),
    close: () => guard(close),
    guard,
    save,
    refresh: () => {
      if (root.hidden || dirty()) return;
      if (draft && options.campaign().journal?.[draft.id])
        load({ ...target!, entry: options.campaign().journal![draft.id] }, tab, false);
      else if (!draft) render();
    },
  };
}
