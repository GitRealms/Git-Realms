import { readSpellCatalog } from '../../persistence/bestiary-store.ts';
import { layoutDrawer, mountDrawer } from '../../ui/drawer.ts';
import { getLanguage, tr } from '../../ui/i18n.ts';
import { escapeHTML as e } from '../../domain/model.ts';
import {
  classNames,
  levelName,
  schoolArt,
  schoolName,
  spellCard,
  spellEditions,
  spellSchools,
} from './spell-catalog.ts';
import type { CatalogSpell } from './spell-catalog.ts';
import { icon } from '../../ui/ui.ts';

import { catalogCardHTML, catalogResultCount, catalogRow, catalogSearch } from './catalog-card.ts';
import type { CatalogPresentation } from './catalog-card.ts';
import { DatabaseIndex } from './database-index.ts';

export function createSpellCatalog(options: CatalogPresentation) {
  const dialog = document.createElement('dialog');
  dialog.id = 'spell-dialog';
  mountDrawer(dialog);
  document.body.append(dialog);

  let listFrame: HTMLElement;
  let scroll = 0;
  let lastRow: HTMLButtonElement;
  let selected: CatalogSpell;
  let opening = false;
  const button = (label: string, action: string, className = '') =>
    `<button type="button" class="button ${className}" data-spell-action="${action}" title="${e(tr(label))}">${e(tr(label))}</button>`;

  function frame(title: string, content: string, actions = '') {
    dialog.innerHTML = `<header class="dialog-heading">
      <h2 id="spell-dialog-title">${e(tr(title))}</h2>
      <button type="button" class="button" data-spell-action="stop" title="${e(tr('Chiudi scheda sulla TV'))}" ${options.isPresenting() ? '' : 'hidden'}>${e(tr('Chiudi scheda sulla TV'))}</button>
      <button type="button" data-spell-action="close" class="icon-button" aria-label="${e(tr('Chiudi'))}" title="${e(tr('Chiudi'))}">${icon('close')}</button>
    </header>${content}<footer class="dialog-actions">${actions}</footer>`;
    layoutDrawer(dialog);
  }

  function showList(entries: CatalogSpell[]) {
    if (!entries.length) {
      frame('Incantesimi', `<p>${tr('Nessun incantesimo. Usa Database → Carica.')}</p>`);
      return;
    }
    const opt = (value: string | number, label: string) =>
      `<option value="${e(String(value))}">${e(label)}</option>`;
    frame(
      'Incantesimi',
      `<div class="journal-grid catalog-filters">
      <label class="journal-field">${tr('Edizione')}<select id="spell-edition">${opt('', tr('Tutte le edizioni'))}${Object.entries(
        spellEditions,
      )
        .map(([key, name]) => opt(key, name))
        .join('')}</select></label>
      <label class="journal-field">${tr('Cerca')}<input type="search" id="spell-search" autocomplete="off"></label>
      <label class="journal-field">${tr('Classe')}<select id="spell-class"></select></label>
      <label class="journal-field">${tr('Livello')}<select id="spell-level">${opt('', tr('Tutti i livelli'))}${Array.from({ length: 10 }, (_, n) => opt(n, levelName(n))).join('')}</select></label>
      <label class="journal-field">${tr('Scuola')}<select id="spell-school">${opt('', tr('Tutte le scuole'))}${spellSchools.map((key) => opt(key, schoolName(key))).join('')}</select></label>
    </div><div id="spell-results"></div>
`,
    );
    listFrame = dialog.firstElementChild as HTMLElement;
    const editionSelect = dialog.querySelector<HTMLSelectElement>('#spell-edition')!;
    const search = dialog.querySelector<HTMLInputElement>('#spell-search')!;
    const cls = dialog.querySelector<HTMLSelectElement>('#spell-class')!;
    const level = dialog.querySelector<HTMLSelectElement>('#spell-level')!;
    const school = dialog.querySelector<HTMLSelectElement>('#spell-school')!;
    const results = dialog.querySelector<HTMLElement>('#spell-results')!;
    const index = new DatabaseIndex(
      entries,
      (spell) => `${spell.name} ${spell.classes.join(' ')} ${spell.school} ${spell.edition}`,
    );
    const sorted = entries
      .map((spell, index) => ({ spell, index, name: catalogSearch(spell.name) }))
      .sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name));
    const classes = [...new Set(entries.flatMap((spell) => spell.classes))].sort((a, b) =>
      tr(classNames[a]).localeCompare(tr(classNames[b])),
    );
    cls.innerHTML =
      opt('', tr('Tutte le classi')) + classes.map((key) => opt(key, tr(classNames[key]))).join('');
    const update = () => {
      const term = catalogSearch(search.value);
      const foundEntries = index.search(
        term,
        (spell) =>
          (!editionSelect.value || spell.edition === editionSelect.value) &&
          (!cls.value || spell.classes.includes(cls.value)) &&
          (!level.value || spell.level === Number(level.value)) &&
          (!school.value || spell.school === school.value),
      );
      const found = sorted.filter(({ spell }) => foundEntries.includes(spell));
      const sections = Array.from({ length: 10 }, (_, n) => n)
        .map((n) => {
          const rows = found.filter(({ spell }) => spell.level === n);
          if (!rows.length) return '';
          return `<section class="catalog-results-group"><h3>${e(levelName(n))}</h3>
            <ul>${rows
              .map(({ spell, index }) =>
                catalogRow(
                  'data-spell-index',
                  String(index),
                  `${spell.name} · SRD ${spell.edition}`,
                  spell.effect.find((block) => typeof block === 'string') ?? '',
                  schoolArt(spell.school),
                ),
              )
              .join('')}</ul></section>`;
        })
        .join('');
      results.innerHTML = sections
        ? `${catalogResultCount(found.length, tr('Risultati'))}${sections}`
        : `<p role="status">${tr('Nessun incantesimo trovato.')}</p>`;
    };
    search.addEventListener('input', update);
    for (const select of [editionSelect, cls, level, school])
      select.addEventListener('change', update);
    results.addEventListener('click', (event) => {
      const row = (event.target as Element).closest<HTMLButtonElement>('[data-spell-index]');
      if (!row) return;
      scroll = listFrame.querySelector('.drawer-body')!.scrollTop;
      lastRow = row;
      selected = entries[Number(row.dataset.spellIndex)];
      showDetail();
    });
    update();
  }

  function showDetail() {
    frame(
      'Scheda incantesimo',
      `<article class="catalog-card">${catalogCardHTML(spellCard(selected, selected.edition, true, true))}</article>`,
      button('Torna ai risultati', 'list') +
        button('Mostra scheda ai giocatori', 'preview', 'primary'),
    );
    dialog.querySelector<HTMLButtonElement>('[data-spell-action="list"]')!.focus();
  }

  function showPreview() {
    frame(
      'Anteprima per i giocatori',
      `<div class="catalog-preview-options">
        <label><input id="public-spell-details" type="checkbox" checked> ${tr('Caratteristiche')}</label>
        <label><input id="public-spell-effect" type="checkbox" checked> ${tr('Effetto')}</label>
      </div><article class="catalog-card"></article>`,
      button('Torna alla scheda', 'detail') + button('Mostra sulla TV', 'present', 'primary'),
    );
    const update = () => {
      dialog.querySelector('.catalog-card')!.innerHTML = catalogCardHTML(previewCard());
    };
    dialog.querySelector('.catalog-preview-options')!.addEventListener('change', update);
    update();
    dialog.querySelector<HTMLInputElement>('#public-spell-details')!.focus();
  }

  function previewCard() {
    return spellCard(
      selected,
      selected.edition,
      dialog.querySelector<HTMLInputElement>('#public-spell-details')!.checked,
      dialog.querySelector<HTMLInputElement>('#public-spell-effect')!.checked,
    );
  }

  dialog.addEventListener('click', (event) => {
    const action = (event.target as Element).closest<HTMLElement>('[data-spell-action]')?.dataset
      .spellAction;
    switch (action) {
      case 'close':
        dialog.close();
        break;
      case 'list':
        dialog.replaceChildren(listFrame);
        listFrame.querySelector<HTMLButtonElement>('[data-spell-action="stop"]')!.hidden =
          !options.isPresenting();
        listFrame.querySelector('.drawer-body')!.scrollTop = scroll;
        lastRow.focus({ preventScroll: true });
        break;
      case 'detail':
        showDetail();
        break;
      case 'preview':
        showPreview();
        break;
      case 'present':
        options.present(previewCard());
        showDetail();
        break;
      case 'stop':
        options.stop();
        dialog.querySelector<HTMLButtonElement>('[data-spell-action="stop"]')!.hidden = true;
        dialog.querySelector<HTMLButtonElement>('[data-spell-action="close"]')!.focus();
        break;
    }
  });

  return {
    get isOpen() {
      return dialog.open || opening;
    },
    async open() {
      if (dialog.open || opening) return;
      opening = true;
      try {
        const pack = await readSpellCatalog();
        showList(pack?.entries.filter(({ language }) => language === getLanguage()) ?? []);
        dialog.showModal();
        dialog.querySelector<HTMLInputElement>('#spell-search')?.focus();
      } finally {
        opening = false;
      }
    },
  };
}
