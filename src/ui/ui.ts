import { entityArtwork } from '../shared/entity-icons.ts';
import { escapeHTML as e } from '../domain/model.ts';
import type { Tool } from '../domain/types.ts';
import { appVersion } from '../shared/version.ts';

export function onDialogLeave(modal: HTMLDialogElement, cleanup: () => void) {
  const leave = () => {
    modal.removeEventListener('close', leave);
    modal.removeEventListener('dialogreplace', leave);
    cleanup();
  };
  modal.addEventListener('close', leave);
  modal.addEventListener('dialogreplace', leave);
}

const paths: Record<string, string> = {
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 4-5 4 7"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Z"/><path d="M9 3v16m6-14v16"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z"/><path d="M3 10h18"/>',
  screen:
    '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4m-3-10 3-3 3 3m-3-3v6"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:
    '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M7 5.7A12 12 0 0 1 12 5c7 0 10 7 10 7a18 18 0 0 1-3 4M5 7C3 9 2 12 2 12s3 7 10 7a13 13 0 0 0 5-1"/>',
  cursor: '<path d="m5 3 14 9-7 1-3 7Z"/>',
  brush: '<path d="m14 4 6 6M8 14l9-11 4 4-11 9Z"/><path d="M9 15c-5-3-6 2-6 5 4 0 8-1 6-5Z"/>',
  fog: '<path d="M5 14a5 5 0 1 1 3-9 6 6 0 0 1 11 4 3 3 0 0 1 0 6M3 18h18M6 22h12M3 14h10"/>',
  door: '<path d="M4 21h16M6 21V4l12-2v19M6 5H4v16m10-9v2"/>',
  npc: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  trap: '<path d="m12 3 10 18H2Z"/><path d="m8 12 8 6m0-6-8 6"/>',
  marker: '<path d="m12 3 10 18H2Z"/><path d="M12 9v5m0 3h.01"/>',
  pin: '<path d="m15 3 6 6-4 1-3 5-5-5 5-3Z"/><path d="m9 15-6 6m5-12 7 7"/>',
  ruler: '<path d="m3 16 13-13 5 5L8 21Z"/><path d="m13 6 3 3m-6 0 3 3m-6 0 3 3m-6 0 3 3"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
  spell: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>',
  sparkle:
    '<path d="m12 2 1.6 6.4L20 10l-6.4 1.6L12 18l-1.6-6.4L4 10l6.4-1.6Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7Z"/>',
  fit: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><rect x="7" y="7" width="10" height="10" rx="1"/>',
  rotate: '<path d="M3 9V3h6M3 9a9 9 0 1 1 0 6"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 2c1 6-6 7-6 13a6 6 0 0 0 12 0c0-3-1-5-3-7 0 4-2 4-2 4s2-7-1-10Z"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M3 10h11a6 6 0 0 1 0 12M3 10l6-6m-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  book: '<path d="M12 5c-3-3-7-3-10-2v16c4-1 7 0 10 2 3-2 6-3 10-2V3c-3-1-7-1-10 2Zm0 0v16"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.5 2.5 0 0 1 5 .5c0 2-2.5 2-2.5 4m0 4h.01"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  heart:
    '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7Z"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v2"/>',
  wifi: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01"/>',
};
export const icon = (name: string, cls = '') =>
  name === 'chest' || name === 'creature'
    ? `<svg class="icon entity-artwork ${cls}" width="20" height="20" viewBox="0 0 32 32" aria-hidden="true">${entityArtwork[name]}</svg>`
    : name === 'brand'
      ? `<img class="icon brand-mark ${cls}" src="./assets/brand-fantasy.png" width="20" height="20" alt="" aria-hidden="true">`
      : `<svg class="icon ${cls}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.map}</svg>`;
const iconButton = (action: string, label: string, glyph: string, attributes = '') =>
  `<button type="button" class="icon-button" data-action="${e(action)}" title="${e(label)}" aria-label="${e(label)}" ${attributes}>${icon(glyph)}</button>`;

/** Fill native tooltips when controls are inserted; never scan authored note text. */
export function installButtonTooltips(root: Document = document) {
  const automatic = new WeakSet<HTMLElement>();
  const update = (button: HTMLElement) => {
    if (button.hasAttribute('title') && !automatic.has(button)) return;
    const label =
      button.getAttribute('aria-label') || button.textContent?.trim().replace(/\s+/g, ' ');
    if (label && button.title !== label) button.title = label;
    automatic.add(button);
  };
  const selector = 'button, a.button, [role=button]';
  const scan = (node: Element) => {
    if (node instanceof HTMLElement && node.matches(selector)) update(node);
    node.querySelectorAll<HTMLElement>(selector).forEach(update);
  };
  scan(root.documentElement);
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) if (node instanceof Element) scan(node);
  });
  observer.observe(root.documentElement, { childList: true, subtree: true });
  for (const type of ['pointerover', 'focusin'])
    root.addEventListener(type, (event) => {
      if (event.target instanceof Element) {
        const button = event.target.closest<HTMLElement>(selector);
        if (button) update(button);
      }
    });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) observer.disconnect();
  });
}

export const tools: { id: Tool; icon: string; name: string; key: string }[] = [
  { id: 'select', icon: 'cursor', name: 'Seleziona', key: 'V' },
  { id: 'reveal', icon: 'brush', name: 'Rivela nebbia', key: 'R' },
  { id: 'cover', icon: 'fog', name: 'Copri nebbia', key: 'C' },
  { id: 'door', icon: 'door', name: 'Piazza porta', key: 'D' },
  { id: 'creature', icon: 'npc', name: 'Piazza NPC', key: 'N' },
  { id: 'monster', icon: 'creature', name: 'Piazza creatura dal database', key: 'B' },
  { id: 'trap', icon: 'trap', name: 'Trappola', key: 'H' },
  { id: 'marker', icon: 'marker', name: 'Pericolo', key: 'T' },
  { id: 'treasure', icon: 'chest', name: 'Tesoro', key: 'L' },
  { id: 'pin', icon: 'info', name: 'Info', key: 'P' },
  { id: 'ruler', icon: 'ruler', name: 'Righello', key: 'M' },
  { id: 'spell', icon: 'spell', name: 'Area incantesimo', key: 'A' },
];

export const creationTools = (
  [
    ['creature', 'NPC'],
    ['monster', 'Creatura'],
    ['door', 'Porta'],
    ['treasure', 'Tesoro'],
    ['marker', 'Pericolo'],
    ['trap', 'Trappola'],
    ['pin', 'Info'],
    ['spell', 'Area incantesimo'],
  ] as const
).map(([id, label]) => ({ ...tools.find((tool) => tool.id === id)!, label }));
const toolButton = (t: (typeof tools)[number]) =>
  `<button type="button" class="tool-button ${t.id === 'select' ? 'active' : ''}" data-tool="${t.id}" title="${t.name} (${t.key})" aria-label="${t.name}" aria-pressed="${t.id === 'select'}">${icon(t.icon)}</button>`;

export function mapToolsHTML() {
  const groups = [
    { id: 'create-element', menu: 'create-menu', label: 'Aggiungi pin', icon: 'plus', area: false },
    {
      id: 'create-area',
      menu: 'create-area-menu',
      label: 'Aggiungi area',
      icon: 'spell',
      area: true,
    },
  ];
  const groupItems = (area: boolean) =>
    creationTools.filter((t) => ['trap', 'spell'].includes(t.id) === area);
  return `<div class="map-tools" role="toolbar" aria-label="Strumenti mappa">${tools
    .filter((t) => ['select', 'reveal', 'cover'].includes(t.id))
    .map(toolButton)
    .join(
      '',
    )}<span class="tool-divider"></span>${groups.map((g) => `<button type="button" id="${g.id}" class="tool-button" popovertarget="${g.menu}" title="${g.label}" aria-label="${g.label}" aria-haspopup="menu" aria-controls="${g.menu}" aria-expanded="false">${icon(g.icon)}</button>`).join('')}<span class="tool-divider"></span>${toolButton(tools.find((t) => t.id === 'ruler')!)}</div>${groups
    .map(
      (g) =>
        `<div id="${g.menu}" popover="auto" role="menu" aria-label="${g.label}" class="creation-menu">${groupItems(
          g.area,
        )
          .map(
            (t) =>
              `<button type="button" role="menuitemradio" class="creation-item" data-tool="${t.id}" aria-checked="false" title="${t.name} (${t.key})">${icon(t.icon)}<span>${t.label}</span><kbd>${t.key}</kbd></button>`,
          )
          .join('')}</div>`,
    )
    .join('')}`;
}

function topMenu(
  id: string,
  label: string,
  items: { label: string; action: string; icon: string; title: string; shortcut?: string }[],
) {
  return `<button type="button" class="button app-menu-trigger" id="${id}-trigger" data-menu-target="${id}" popovertarget="${id}" aria-haspopup="menu" aria-controls="${id}" aria-expanded="false" title="${label}">${label}${icon('down')}</button><div id="${id}" class="creation-menu app-menu" popover="auto" role="menu" aria-label="${label}">${items.map((item) => `<button type="button" role="menuitem" class="creation-item" data-action="${item.action}" title="${item.title}" aria-label="${item.title}">${icon(item.icon)}<span class="menu-label">${item.label}</span>${item.shortcut ? `<kbd>${item.shortcut}</kbd>` : ''}</button>`).join('')}</div>`;
}

export function masterShell() {
  return `<aside class="rail" aria-label="Navigazione">
    <a class="brand-symbol" href="./" title="GitRealms">${icon('brand')}</a>
    <div class="rail-divider"></div>
    <div class="rail-section" aria-label="Navigazione campagna">
      <span class="rail-section-title">Navigazione</span>
      <button class="rail-button active" data-action="maps" title="Mappe della campagna" aria-label="Mappe della campagna">${icon('map')}</button>
      <button class="rail-button" data-action="entities" title="Elementi sulla mappa" aria-label="Elementi sulla mappa">${icon('pin')}</button>
      <button class="rail-button" data-action="journal" title="Ricerca globale del mondo (Ctrl/⌘ K)" aria-label="Ricerca globale del mondo">${icon('book')}</button>
      <button class="rail-button" data-action="media" title="Immagini e animazioni" aria-label="Immagini e animazioni">${icon('image')}</button>
    </div><div class="rail-divider"></div>${mapToolsHTML()}<div class="rail-bottom"><button class="rail-button" data-action="help" title="Guida e scorciatoie" aria-label="Guida e scorciatoie">${icon('help')}</button><span class="avatar">GM</span></div>
  </aside>
  <div class="workspace flex h-dvh flex-col">
    <header class="topbar">
      <div class="brand-word">Git<span>Realms</span><span class="brand-tag">IL TUO TAVOLO. IL TUO MONDO.</span></div>
      <div class="header-actions flex items-center"><label class="language-switch"><span class="sr-only">Lingua</span><select id="language-select" aria-label="Lingua"><option value="it">IT</option><option value="en">EN</option></select></label>${topMenu(
        'campaign-actions',
        'Campagna',
        [
          { label: 'Nuova', action: 'new-campaign', icon: 'plus', title: 'Nuova campagna' },
          {
            label: 'Guidata',
            action: 'guided-demo',
            icon: 'sparkle',
            title: 'Prima sessione guidata',
          },
          {
            label: 'Contesto',
            action: 'context',
            icon: 'book',
            title: 'Mondo, campagna e sessione',
          },
          { label: 'Carica', action: 'open', icon: 'folder', title: 'Apri campagna' },
          {
            label: 'Salva',
            action: 'save',
            icon: 'save',
            title: 'Salva ora',
            shortcut: 'Ctrl/⌘ S',
          },
        ],
      )}${topMenu('bestiary-actions', 'Database', [
        { label: 'Carica', action: 'load-bestiary', icon: 'folder', title: 'Carica database' },
        {
          label: 'Creature',
          action: 'bestiary',
          icon: 'creature',
          title: 'Gestisci creature',
        },
        {
          label: 'Catalogo oggetti',
          action: 'item-catalog',
          icon: 'chest',
          title: 'Catalogo oggetti',
        },
        { label: 'Incantesimi', action: 'spell-catalog', icon: 'book', title: 'Incantesimi' },
        { label: 'Divinità', action: 'deity-catalog', icon: 'star', title: 'Divinità' },
      ])}<a class="button" data-action="atlas" href="https://loremaps.net/maps/faerun/" target="_blank" rel="noopener noreferrer" title="Apri la mappa di Faerûn su LoreMaps" aria-label="Atlante">${icon('map')}<span>Atlante</span></a><span class="local-badge"><span class="status-dot"></span> LOCAL FIRST</span><button class="button primary bg-acid text-shell hover:bg-lime-200 focus-visible:outline-acid" data-action="player" aria-label="Apri Schermo Player" title="Apri Schermo Player">${icon('screen')}<span>Apri Schermo Player</span><span class="external-arrow">↗</span></button></div>
    </header>
    <section class="campaignbar">
      <div class="breadcrumb"><span class="campaign-emblem">${icon('brand')}</span><div><span class="eyebrow" id="source-label">IL TAVOLO DEL MASTER</span> <span id="demo-badge" class="tiny-tag" hidden>DEMO</span><h1 id="campaign-name" data-i18n>Nessuna campagna collegata</h1></div></div>
      <div class="campaign-status flex items-center"><span id="save-status" role="status" aria-live="polite"></span><button class="icon-button" data-action="campaign-menu" aria-label="Esporta e opzioni campagna" title="Esporta e opzioni">${icon('more')}</button></div>
    </section>
    <section class="mapbar" aria-label="Controlli mappa">
      <div class="map-picker"><div class="map-select-wrap">${icon('map')}<select id="map-select" aria-label="Mappa attiva" title="Scegli mappa"></select>${icon('down')}</div><span id="map-count" class="map-count" title="Mappe nella campagna" aria-label="Mappe nella campagna">0</span></div>
      <div class="map-actions">${iconButton('map-browser', 'Ricerca e miniature mappe', 'grid')}${iconButton('import-maps', 'Carica mappe', 'plus')}${iconButton('undo', 'Annulla', 'undo', 'disabled')}${iconButton('redo', 'Ripristina', 'undo', 'disabled data-redo')}</div>
      ${iconButton('phase-toggle', 'Modalità notte', 'sun', 'role="switch" aria-checked="false" data-phase="day" disabled')}

      <div class="projection-controls flex items-center gap-1"><button class="icon-button" data-action="player-lock" aria-label="Blocca vista Player" title="Blocca vista Player" aria-pressed="false">${icon('lock')}</button><button class="icon-button" data-action="player-send" aria-label="Invia inquadratura alla TV" title="Invia inquadratura alla TV">${icon('screen')}</button><button class="button text-button" data-action="delete-map" aria-label="Elimina mappa" title="Elimina mappa">${icon('trash')}<span>Elimina mappa</span></button></div><div class="mapbar-right"><span id="player-status" class="player-status"><span class="status-dot muted"></span> Player non collegato</span><button class="button curtain-button" data-action="curtain" title="Oscura lo schermo dei giocatori" aria-label="Oscura TV" aria-pressed="false">${icon('eyeoff')}<span>Oscura TV</span></button></div>
    </section>
<div id="handout-status" class="handout-status" hidden><div class="handout-status-copy" role="status" aria-live="polite"><span id="handout-kind">Immagine ai giocatori</span><strong id="handout-title" data-user-text></strong></div><button class="button handout-dismiss" type="button" data-action="stop-handout">${icon('close')}<span id="handout-dismiss-label">Chiudi immagine</span></button></div>
    <div class="editor flex min-h-0 flex-1 overflow-hidden">
      <main class="map-region flex min-w-0 flex-1 flex-col">

        <div class="stage relative isolate min-h-0 flex-1 overflow-hidden" id="stage"><div id="loading" class="stage-loading" hidden>Caricamento mappa…</div>
          <div id="welcome" class="welcome"><div class="welcome-emblem">${icon('brand')}</div><span class="eyebrow">LE TUE STORIE. I TUOI FILE.</span><h2>Un mondo fuori da qui.<br>Un tavolo pronto per viverlo.</h2><p>Crea una nuova campagna oppure scegli dove si trovano le tue campagne o aree. Mappe e progressi resteranno nella loro cartella, separati dal software.</p><div class="welcome-actions"><button class="button primary bg-acid text-shell hover:bg-lime-200 focus-visible:outline-acid" data-action="new-campaign">${icon('plus')} Nuova campagna</button><button class="button" data-action="open" aria-label="Apri campagna" title="Apri campagna">${icon('folder')} Scegli cartella sorgente</button></div><button class="text-button" data-action="guided-demo">${icon('sparkle')} Prima sessione guidata</button><button class="text-button" data-action="local-campaigns">Campagne nel browser</button><button class="text-button" data-action="demo">Oppure prova gli strumenti con una demo ${icon('chevron')}</button><span class="welcome-footnote">Locale · Offline · Pronto per Git</span></div>
          <div class="map-corner top-right"><button class="icon-button" data-action="sidebar" title="Mostra/nascondi pannello Master" aria-label="Mostra/nascondi pannello Master">${icon('book')}</button></div>

          <div class="viewport-controls absolute flex items-center"><button data-action="zoom-out" aria-label="Riduci zoom" title="Riduci zoom">${icon('minus')}</button><span id="zoom-label">100%</span><button data-action="zoom-in" aria-label="Aumenta zoom" title="Aumenta zoom">${icon('plus')}</button><i></i><button data-action="fit" aria-label="Adatta allo schermo" title="Adatta allo schermo (F)">${icon('fit')}</button><button data-action="rotate" aria-label="Ruota vista Master e Player di 90 gradi" title="Ruota vista Master e Player +90°">${icon('rotate')}</button></div>
          <div id="entity-popover" class="entity-popover" hidden></div>
        </div>
        <div class="contextbar" id="contextbar"></div>
      </main>
      <aside class="inspector panel-frame shrink-0 flex-col" id="inspector" aria-label="Pannello del Master">
        <div class="inspector-header panel-heading"><div><span class="eyebrow">DIETRO LO SCHERMO</span><h2>La scena</h2></div><button class="icon-button" data-action="sidebar" title="Chiudi pannello" aria-label="Chiudi pannello">${icon('close')}</button></div>
        <div class="inspector-tabs" role="tablist"><button id="tab-notes" role="tab" aria-selected="true" data-tab="notes">${icon('book')} Appunti</button><button id="tab-entities" role="tab" aria-selected="false" data-tab="entities">${icon('pin')} Elementi <span id="entity-count">0</span></button></div>
        <div id="notes-panel" class="inspector-scroll panel-body" role="tabpanel" aria-labelledby="tab-notes">
          <div class="private-label">${icon('lock')} Solo tu puoi leggere questi appunti</div>
          <div class="notes-heading flex items-center justify-between"><h3>Note della scena</h3><button class="text-button" data-action="edit-notes">Modifica</button></div>
          <div id="notes-preview" class="notes-preview"></div>
          <label class="sr-only" for="notes-editor">Appunti della mappa in Markdown</label><textarea id="notes-editor" placeholder="Atmosfera, indizi, incontri… Supporta **grassetto**, *corsivo*, ## titoli." hidden></textarea>
          <div id="notes-edit-hint" class="edit-hint" hidden>Markdown di base · Salvataggio automatico</div>
          <div class="section-heading"><h3>${icon('pin')} Luoghi da ricordare</h3><button class="text-button" data-action="add-pin" title="Piazza un pin numerato">${icon('plus')}</button></div>
          <div id="pin-list"></div>
          <div class="session-tip"><span>${icon('bolt')}</span><div><strong>Un dettaglio accende il mondo.</strong><p>Tieni premuto <kbd>Shift</kbd> e clicca sulla mappa per indicare un punto ai giocatori.</p></div></div>
        </div>
        <div id="entities-panel" class="inspector-scroll panel-body" role="tabpanel" aria-labelledby="tab-entities" hidden><div class="private-label">${icon('eyeoff')} Note e NPC restano riservati al Master.</div><div id="entity-list"></div></div>
        <div class="inspector-footer panel-footer">${icon('brand')} <span>Tu racconti. Il mondo prende vita.</span></div>
      </aside>
    </div>
    <footer class="statusbar"><span><span class="status-dot"></span><span id="connection-status">Pronto anche offline</span></span><span class="shortcuts"><kbd>Spazio</kbd> + trascina per muovere <i>·</i> <kbd>Scroll</kbd> per zoomare</span><div class="flex items-center gap-3"><span class="text-xs" id="app-version" title="Versione di GitRealms"><span data-user-text>v${e(appVersion)}</span></span><button class="text-button" data-action="help">Manuale d’uso ${icon('help')}</button></div></footer>
  </div>`;
}

export function brushContext(
  tool: Tool,
  size: number,
  shape: string,
  fogMode: 'polygon' | 'brush' = 'brush',
) {
  const active =
    tool === 'area-poly'
      ? { icon: 'trap', name: 'Area della trappola' }
      : tools.find((t) => t.id === tool);
  return `<div class="context-tool">${icon(active?.icon || 'grid')}<strong>${e(active?.name || 'Calibra griglia')}</strong></div><span class="context-separator"></span>${
    tool === 'reveal' || tool === 'cover'
      ? `<div class="segmented fog-mode" role="group" aria-label="Metodo nebbia"><button type="button" data-fog-mode="polygon" aria-pressed="${fogMode === 'polygon'}" class="${fogMode === 'polygon' ? 'active' : ''}" title="Disegna un poligono">Poligono</button><button type="button" data-fog-mode="brush" aria-pressed="${fogMode === 'brush'}" class="${fogMode === 'brush' ? 'active' : ''}" title="Usa il pennello">Pennello</button></div>${fogMode === 'brush' ? `<label class="brush-size">Diametro <input id="brush-size" type="range" min="12" max="450" step="2" value="${size}"><output id="brush-output">${size} px</output></label><div class="segmented brush-shape"><button data-shape="circle" class="${shape === 'circle' ? 'active' : ''}" title="Pennello circolare" aria-label="Pennello circolare">○</button><button data-shape="square" class="${shape === 'square' ? 'active' : ''}" title="Pennello quadrato" aria-label="Pennello quadrato">□</button></div>` : '<span class="context-hint">Clicca i vertici. Invio o doppio clic per applicare; Esc annulla.</span>'}`
      : `<span class="context-hint">${
          (
            {
              'area-poly': 'Clicca i vertici. Invio o doppio clic per completare; Esc annulla.',
              select: 'Clicca per selezionare. Trascina per spostare. Doppio clic per configurare.',
              door: 'Clicca sulla mappa per aggiungere una porta.',
              creature: 'Clicca per preparare un incontro.',
              marker: 'Piazza tesori, pericoli o PNG.',
              trap: 'Clicca i vertici della trappola. Invio o doppio clic per configurare; Esc annulla.',
              pin: 'Un numero sulla mappa, una storia nel taccuino.',
              ruler: 'Trascina per misurare. Esc per cancellare.',
              calibrate: 'Traccia il lato di un quadretto della mappa.',
              spell: 'Clicca per piazzare un’area. Clicca il centro per rimuoverla.',
            } as Record<string, string>
          )[tool]
        }</span>`
  }${tool === 'area-poly' || tool === 'trap' || ((tool === 'reveal' || tool === 'cover') && fogMode === 'polygon') ? '<button class="button compact" data-action="finish-polygon">Completa</button>' : ''}<div class="context-end"><button class="text-button" data-action="reveal-all">Rivela tutto</button><span>·</span><button class="text-button" data-action="cover-all">Copri tutto</button></div>`;
}
