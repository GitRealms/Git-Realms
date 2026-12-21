import { readDeityCatalog } from '../../persistence/bestiary-store.ts';
import { layoutDrawer, mountDrawer } from '../../ui/drawer.ts';
import { getLanguage, tr } from '../../ui/i18n.ts';
import { escapeHTML as e } from '../../domain/model.ts';
import { catalogCardHTML, catalogResultCount, catalogRow } from './catalog-card.ts';
import type { CatalogPresentation } from './catalog-card.ts';
import { deityCard } from './deity-catalog.ts';
import type { Deity, DeityCatalog } from './deity-catalog.ts';
import { icon } from '../../ui/ui.ts';
import { DatabaseIndex } from './database-index.ts';

const deityPortraits = import.meta.glob('./data/**/*.png', {
  query: '?url',
  import: 'default',
}) as Record<string, () => Promise<string>>;

export function createDeityCatalog(options: CatalogPresentation) {
  const dialog = document.createElement('dialog');
  dialog.id = 'deity-dialog';
  mountDrawer(dialog);
  document.body.append(dialog);
  let catalog: DeityCatalog | undefined;
  let selected: Deity | undefined;
  let listFrame: HTMLElement | undefined;
  let lastRow: HTMLButtonElement | undefined;
  let scroll = 0;
  const button = (label: string, action: string, cls = '') =>
    `<button type="button" class="button ${cls}" data-deity-action="${action}">${e(tr(label))}</button>`;
  const heading = (title: string) =>
    `<header class="dialog-heading"><h2>${e(tr(title))}</h2><button type="button" class="button" data-deity-action="stop" title="${e(tr('Chiudi scheda sulla TV'))}" ${options.isPresenting() ? '' : 'hidden'}>${e(tr('Chiudi scheda sulla TV'))}</button><button type="button" class="icon-button" data-deity-action="close" aria-label="${e(tr('Chiudi'))}" title="${e(tr('Chiudi'))}">${icon('close')}</button></header>`;
  const art = (deity?: Deity) => {
    return `<span class="catalog-portrait deity-portrait" aria-hidden="true">${deity?.image || deity?.imageData ? `<img data-deity-image="${e(deity.id)}" ${deity.imageData ? `src="${e(deity.imageData)}"` : ''} alt="" loading="lazy" decoding="async">` : '✦'}</span>`;
  };
  async function loadPortraits(entries: Deity[]) {
    await Promise.all(
      entries.map(async (deity) => {
        if (!deity.image || deity.imageData) return;
        const loader =
          deityPortraits[`./data/${deity.image}`] ??
          deityPortraits[`./data/deities/${deity.image}`];
        if (!loader) return;
        const image = dialog.querySelector<HTMLImageElement>(
          `[data-deity-image="${CSS.escape(deity.id)}"]`,
        );
        if (!image || image.hasAttribute('src')) return;
        image.src = await loader();
      }),
    );
  }
  function showList() {
    const entries = catalog?.entries ?? [];
    const options = (values: string[]) =>
      values.map((value) => `<option value="${e(value)}">${e(value)}</option>`).join('');
    const pantheons = [...new Set(entries.map((d) => d.pantheon))].sort();
    const alignments = [...new Set(entries.map((d) => d.alignment))].sort();
    const domains = [...new Set(entries.flatMap((d) => d.domains))].sort();
    dialog.innerHTML = `${heading('Divinità')}<p data-user-text>${e(catalog?.name ?? tr('Carica il database completo per consultare le divinità.'))}</p>${entries.length ? `<div class="journal-grid catalog-filters"><label class="journal-field">${tr('Cerca')}<input id="deity-search" type="search" autocomplete="off"></label><label class="journal-field">${tr('Pantheon')}<select id="deity-pantheon"><option value="">${tr('Tutti i pantheon')}</option>${options(pantheons)}</select></label><label class="journal-field">${tr('Allineamento')}<select id="deity-alignment"><option value="">${tr('Tutti gli allineamenti')}</option>${options(alignments)}</select></label><label class="journal-field">${tr('Dominio')}<select id="deity-domain"><option value="">${tr('Tutti i domini')}</option>${options(domains)}</select></label></div><div id="deity-results"></div>` : `<p role="status">${tr('Nessuna divinità. Usa Database → Carica.')}</p>`}`;
    layoutDrawer(dialog);
    listFrame = dialog.firstElementChild as HTMLElement;
    if (!entries.length) return;
    const search = dialog.querySelector<HTMLInputElement>('#deity-search')!;
    const pantheon = dialog.querySelector<HTMLSelectElement>('#deity-pantheon')!;
    const alignment = dialog.querySelector<HTMLSelectElement>('#deity-alignment')!;
    const domain = dialog.querySelector<HTMLSelectElement>('#deity-domain')!;
    const results = dialog.querySelector<HTMLElement>('#deity-results')!;
    const index = new DatabaseIndex(
      entries,
      (deity) => `${deity.name} ${deity.pantheon} ${deity.domains.join(' ')} ${deity.alignment}`,
    );
    const update = () => {
      const found = index
        .search(
          search.value,
          (d) =>
            (!pantheon.value || d.pantheon === pantheon.value) &&
            (!alignment.value || d.alignment === alignment.value) &&
            (!domain.value || d.domains.includes(domain.value)),
        )
        .sort((a, b) => a.name.localeCompare(b.name, getLanguage()));
      results.innerHTML = found.length
        ? `${catalogResultCount(found.length, tr('Risultati'))}<section class="catalog-results-group"><ul>${found.map((d) => catalogRow('data-deity-id', d.id, d.name, `${d.domains.join(', ')} · ${d.alignment}`, art(d))).join('')}</ul></section>`
        : `<p role="status">${tr('Nessuna divinità trovata.')}</p>`;
      void loadPortraits(found);
    };
    search.addEventListener('input', update);
    for (const select of [pantheon, alignment, domain]) select.addEventListener('change', update);
    results.addEventListener('click', (event) => {
      const row = (event.target as Element).closest<HTMLButtonElement>('[data-deity-id]');
      if (!row) return;
      scroll = listFrame?.querySelector('.drawer-body')?.scrollTop ?? 0;
      lastRow = row;
      selected = entries.find((d) => d.id === row.dataset.deityId);
      if (selected) showDetail();
    });
    update();
  }
  function showDetail() {
    if (!selected) return;
    dialog.innerHTML = `${heading('Scheda divinità')}<article class="catalog-card"><header class="catalog-card-heading">${art(selected)}<div><h3>${e(selected.name)}</h3><span>${e(selected.pantheon)} · ${e(selected.alignment)}</span></div></header>${catalogCardHTML(deityCard(selected)).replace(/^<header[\s\S]*?<\/header>/, '')}</article><footer class="dialog-actions">${button('Torna ai risultati', 'list')}${button('Mostra scheda ai giocatori', 'present', 'primary')}</footer>`;
    layoutDrawer(dialog);
    void loadPortraits([selected]);
  }
  dialog.addEventListener('click', (event) => {
    const action = (event.target as Element).closest<HTMLElement>('[data-deity-action]')?.dataset
      .deityAction;
    if (action === 'close') dialog.close();
    if (action === 'stop') {
      options.stop();
      dialog.querySelector<HTMLButtonElement>('[data-deity-action="stop"]')!.hidden = true;
    }
    if (action === 'list') {
      showList();
      dialog.querySelector('.drawer-body')!.scrollTop = scroll;
      lastRow?.focus({ preventScroll: true });
    }
    if (action === 'present' && selected) {
      options.present(deityCard(selected));
      showDetail();
    }
  });
  return {
    get isOpen() {
      return dialog.open;
    },
    async open() {
      catalog = await readDeityCatalog();
      showList();
      dialog.showModal();
      dialog.querySelector<HTMLInputElement>('#deity-search')?.focus();
    },
  };
}
