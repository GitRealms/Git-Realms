import { createDialog } from './dialog.ts';
import { bootPlayer } from './player.ts';
import { openDoorEditor } from './door-ui.ts';
import {
  attachedTrap,
  doorDiscovered,
  doorEnds,
  doorPaint,
  isDoor,
  spanGeometry,
  validDoorStyle,
} from './doors.ts';
import { registerPWA } from './pwa.ts';
import { campaignArchive } from './campaign-archive.ts';
import { imageBlob } from './media-paths.ts';
import {
  defaultTrap,
  entityDefinitions,
  trapDetails,
  trapStatuses,
  validArea,
} from './entities.ts';
import { markerEditorHTML, mountMarkerEditor, trapPanelHTML } from './marker-ui.ts';
import type {
  AnyEntity,
  BrushStroke,
  Campaign,
  Creature,
  DirectoryHandle,
  Door,
  EntityKind,
  Marker,
  Pin,
  Point,
  SaveStatus,
  Session,
  Spell,
  Tool,
  Room,
  AnimatedEffect,
  AreaGeometry,
  TrapDetails,
} from './types.ts';
import {
  clamp,
  clone,
  escapeHTML as e,
  markdown,
  playerState,
  uid,
  pointInRoom,
  reconcileCampaign,
} from './model.ts';
import {
  cachedSession,
  localCampaigns,
  readLocalCampaign,
  download,
  loadFiles,
  readDirectory,
  removeMediaFile,
  rememberedSource,
  rememberSource,
  SaveQueue,
} from './storage.ts';
import { Fog, loadImage, Stage } from './renderer.ts';
import { openPlayer, TableSync } from './sync.ts';
import {
  brushContext,
  icon,
  installButtonTooltips,
  masterShell,
  tools,
  onDialogLeave,
} from './ui.ts';
import { demoSession } from './demo.ts';
import { discoverCampaigns, discoverImported } from './library.ts';
import { History } from './history.ts';
import { mapBrowserHTML, mountMapBrowser } from './map-browser.ts';
import { gridSettings, physicalSettings } from './settings.ts';
import { mediaFiles, mediaGalleryHTML, mountMediaGallery, validateMedia } from './media.ts';
import type { MediaMode } from './media.ts';
import { newCampaignWizard } from './campaign-wizard.ts';
import { mapImportDialog } from './map-import.ts';
import { installTranslations, tr } from './i18n.ts';
import { manualContent } from './manual.ts';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const app = $('#app');
const modal = $<HTMLDialogElement>('#modal');
installTranslations();
installButtonTooltips();
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 5500);
}
function report(error: unknown) {
  console.error(error);
  toast(error instanceof Error ? error.message : 'Operazione non riuscita. Riprova.');
}
const dialog = createDialog(modal);
const button = (label: string, action: string, cls = '') =>
  `<button type="button" class="button ${cls}" data-action="${action}">${label}</button>`;
const field = (label: string, name: string, value: unknown, type = 'text', attrs = '') =>
  `<label class="form-field">${label}<input name="${name}" type="${type}" value="${e(value)}" ${attrs}></label>`;
const area = (label: string, name: string, value: unknown) =>
  `<label class="form-field">${label}<textarea name="${name}" rows="3">${e(value)}</textarea></label>`;
const select = (label: string, name: string, options: [string, string][], value: string) =>
  `<label class="form-field">${label}<select name="${name}">${options.map(([id, title]) => `<option value="${id}" ${value === id ? 'selected' : ''}>${title}</option>`).join('')}</select></label>`;

if (new URLSearchParams(location.search).get('view') === 'player') {
  void bootPlayer();
} else if (navigator.locks) {
  void navigator.locks.request('gitrealms-master', { ifAvailable: true }, async (lock) => {
    if (!lock) {
      app.innerHTML =
        '<div class="read-only"><div><h1>Il Master è già al tavolo.</h1><p>Usa la finestra Master già aperta, oppure chiudila e ricarica questa pagina.</p><p><a href="?view=player">Apri invece la vista Player ↗</a></p></div></div>';
      return;
    }
    await bootMaster();
    await new Promise(() => {}); // Lock belongs to this tab until it closes.
  });
} else {
  void bootMaster();
}

interface Runtime {
  images: Partial<Record<'day' | 'night', HTMLImageElement>>;
  fog: Fog;
  fogVersion: number;
  cachedVersion: number;
}
async function bootMaster() {
  app.innerHTML = masterShell();
  if (window.innerWidth < 780) $('.editor').classList.add('sidebar-hidden');
  const stage = new Stage($('#stage'), {
    onFrame: () => {
      const label = $('#zoom-label');
      const zoom = `${Math.round((stage.map?.viewport.zoom || 1) * 100)}%`;
      if (label.textContent !== zoom) label.textContent = zoom;
    },
  });
  let session: Session = {
    campaign: { version: 1, name: '', activeMap: '', curtain: false, maps: {} },
    files: new Map(),
    fogs: new Map(),
    handle: null,
    infos: [],
    demo: false,
  };
  let pendingHandle: DirectoryHandle | null = null;
  let campaign: Campaign = session.campaign;
  let source: DirectoryHandle | undefined;
  let libraryChoices: { name: string; path: string; load: () => Promise<Session> }[] = [];
  let tool: Tool = 'select';
  let brushSize = 140;
  let brushShape: 'circle' | 'square' = 'circle';
  let notesEditing = false;
  let loading = false;
  let playerLastSeen = 0;
  let playerConnectionState: boolean | undefined;
  let networkConnectionState: boolean | undefined;
  let selected: { kind: EntityKind; item: AnyEntity } | null = null;
  let space = false;
  let calibrationActive = false;
  let presentedHandout: { path: string; blob: Blob; title: string } | null = null;
  let mediaMode: MediaMode = 'handouts';
  let effectSignature = '';
  let mapOptionsSignature = '';
  let selectedRoom: Room | null = null;
  let polygon: Point[] = [];
  let areaTarget: { id: string; kind?: 'doors' } | null = null;
  let doorAlignment: Door | null = null;
  let lastDoorStyle: Door['style'];
  try {
    const stored = JSON.parse(localStorage.getItem('gitrealms-door-style') || 'null');
    if (validDoorStyle(stored)) lastDoorStyle = { fill: stored.fill, border: stored.border };
  } catch {
    /* Preferences may be unavailable; campaign styles remain authoritative. */
  }
  let brushBefore: Promise<Blob> | undefined;
  let brushStrokes: BrushStroke[] = [];
  const histories = new Map<string, History>();
  const history = () => histories.get(campaign.activeMap)!;
  function renderHistory() {
    const h = histories.get(campaign.activeMap);
    for (const [action, entries] of [
      ['undo', h?.past],
      ['redo', h?.future],
    ] as const) {
      const node = $<HTMLButtonElement>(`[data-action="${action}"]`);
      node.disabled = !entries?.length || !!h?.busy;
      node.title = `${action === 'undo' ? 'Annulla' : 'Ripristina'}${entries?.length ? ': ' + entries.at(-1)!.label : ''}`;
    }
  }
  const runtimes = new Map<string, Runtime>();
  let currentRuntime: Runtime;
  const map = () => campaign.maps[campaign.activeMap];
  const save = new SaveQueue({ snapshot, status: saveStatus });
  const sync = new TableSync(
    false,
    (message) => {
      if (message.type === 'HEARTBEAT') playerLastSeen = Date.now();
    },
    () => {
      if (stage.map && !loading) fullSync();
    },
  );

  function saveStatus(status: SaveStatus, error?: unknown) {
    const node = $('#save-status');
    // Pointer events mark every fog edit dirty. Rebuilding identical markup here
    // invalidates layout before the next stage.point() reads the canvas bounds.
    if (node.dataset.status === status && !error) return;
    node.dataset.status = status;
    const labels = {
      dirty: 'Modifiche da salvare',
      saving: 'Salvataggio in corso…',
      disk: 'Salvato su disco',
      local: 'Salvato nel browser',
      error: 'Salvataggio non riuscito',
    };
    node.innerHTML = `${icon(status === 'disk' || status === 'local' ? 'check' : status === 'error' ? 'marker' : 'save')} ${labels[status]}`;
    node.title =
      error instanceof Error
        ? error.message
        : status === 'local'
          ? 'Per salvare su disco, apri la cartella campagna. Puoi anche esportare i file.'
          : '';
    if (error) report(error);
  }
  async function snapshot(): Promise<Session> {
    // Capture metadata and canvas encodings together before yielding to later edits.
    const copy = clone(campaign);
    const fogs = new Map(session.fogs);
    const files = new Map(session.files),
      pendingAssets = new Map(session.pendingAssets || []);
    const encodings = [...runtimes]
      .filter(([id, runtime]) => runtime.cachedVersion !== runtime.fogVersion || !fogs.has(id))
      .map(([id, runtime]) => {
        const version = runtime.fogVersion;
        return runtime.fog.blob().then((blob) => {
          fogs.set(id, blob);
          session.fogs.set(id, blob);
          runtime.cachedVersion = version;
        });
      });
    await Promise.all(encodings);
    for (const id of fogs.keys()) {
      if (copy.maps[id]) {
        copy.maps[id].fogInitialized = true;
        campaign.maps[id].fogInitialized = true;
        files.set(copy.maps[id].fogFile, fogs.get(id)!);
      }
    }
    // Replace imported disk snapshots with the current immutable save payload.
    // This also repairs cached sessions created before native files were detached.
    files.set(
      'campaign.json',
      new Blob([JSON.stringify(copy, null, 2) + '\n'], { type: 'application/json' }),
    );
    return {
      ...session,
      files,
      pendingAssets,
      campaign: copy,
      fogs,
      reconnectHandle: pendingHandle,
    };
  }
  function changed({
    fog = false,
    sidebar = true,
    record = true,
    merge = undefined as string | undefined,
    label = 'Modifica mappa',
  } = {}) {
    if (record) history()?.record(map(), { label, merge });
    renderHistory();
    if (fog) currentRuntime.fogVersion++;
    save.dirty();
    stage.setEffectAssets(effectImages(false));
    stage.render();
    if (sidebar) renderSidebar();
    const signature = JSON.stringify(
      map()
        .effects.filter((effect) => effect.visible)
        .map((effect) => [effect.id, effect.file]),
    );
    if (signature !== effectSignature) {
      effectSignature = signature;
      sync.send('EFFECTS', { state: playerState(campaign), images: effectImages(true) });
    } else sync.send('STATE', { state: playerState(campaign) });
  }
  function fullSync() {
    const state = playerState(campaign);
    const images = Object.fromEntries(
      Object.entries(map().sources).map(([phase, path]) => [phase, session.files.get(path!)]),
    );
    // A Player joining mid-stroke sees the last committed fog until mouse release.
    const fog = brushBefore || currentRuntime.fog.blob();
    const handout = presentedHandout?.blob || null,
      effectAssets = effectImages(true);
    effectSignature = JSON.stringify(
      map()
        .effects.filter((effect) => effect.visible)
        .map((effect) => [effect.id, effect.file]),
    );
    sync.full(async () => ({
      state,
      images,
      fog: await fog,
      calibration: calibrationActive,
      handout,
      effectImages: effectAssets,
    }));
  }
  function send(type: string, payload: Record<string, unknown>) {
    sync.send(type, { mapId: campaign.activeMap, ...payload });
  }

  async function activate(id: string) {
    if (loading) return;
    loading = true;
    $('#loading').hidden = false;
    try {
      const next = campaign.maps[id];
      if (!next) throw new Error('Mappa non trovata.');
      let runtime = runtimes.get(id);
      if (!runtime) {
        const images: Runtime['images'] = {};
        await Promise.all(
          Object.entries(next.sources).map(async ([phase, path]) => {
            const blob = session.files.get(path!);
            if (!blob) throw new Error(`Immagine mancante: ${path}`);
            images[phase as 'day' | 'night'] = await loadImage(blob);
          }),
        );
        const image = images[next.phase]!;
        if (
          images.day &&
          images.night &&
          (images.day.width !== images.night.width || images.day.height !== images.night.height)
        )
          throw new Error(
            'Le immagini giorno/notte devono avere le stesse dimensioni per conservare gli overlay.',
          );
        const fog = new Fog(image.width, image.height);
        await fog.restore(session.fogs.get(id));
        runtime = { images, fog, fogVersion: 0, cachedVersion: session.fogs.has(id) ? 0 : -1 };
        runtimes.set(id, runtime);
      }
      campaign.activeMap = id;
      currentRuntime = runtime;
      if (!histories.has(id)) histories.set(id, new History(next));
      selected = null;
      runtimes.delete(id);
      runtimes.set(id, runtime);
      // Keep at most two decoded map pairs; fifty large maps must not all stay in RAM.
      while (runtimes.size > 2) {
        const [oldId, old] = runtimes.entries().next().value!;
        if (old.cachedVersion !== old.fogVersion || !session.fogs.has(oldId))
          session.fogs.set(oldId, await old.fog.blob());
        runtimes.delete(oldId);
      }
      stage.selected = null;
      stage.measure = null;
      stage.laser = null;
      stage.cursor = null;
      stage.draftRegion = null;
      polygon = [];
      if (areaTarget) tool = 'select';
      areaTarget = null;
      stage.setEffectAssets(effectImages(false));
      stage.set(runtime.images[next.phase]!, runtime.fog, next);
      $('#welcome').hidden = true;
      document.querySelectorAll<HTMLButtonElement>('[data-needs-map]').forEach((node) => {
        node.disabled = false;
      });
      $('#entity-popover').hidden = true;
      renderHeader();
      renderSidebar();
      renderHistory();
      setTool(tool);
      fullSync();
    } finally {
      loading = false;
      $('#loading').hidden = true;
    }
  }

  function renderHeader() {
    delete $('#campaign-name').dataset.i18n;
    $('#campaign-name').textContent = campaign.name;
    $('#demo-badge').hidden = !session.demo;
    $('#handout-status').hidden = !presentedHandout;
    $('#handout-title').textContent = presentedHandout?.title || '';
    $('#handout-title').title = presentedHandout?.title || '';
    const options = session.infos.map((info) => ({
      id: info.id,
      title: campaign.maps[info.id].title,
    }));
    const signature = JSON.stringify(options);
    const select = $<HTMLSelectElement>('#map-select');
    if (signature !== mapOptionsSignature) {
      select.innerHTML = options
        .map((info) => `<option value="${e(info.id)}">${e(info.title)}</option>`)
        .join('');
      mapOptionsSignature = signature;
    }
    select.value = campaign.activeMap;
    $('#map-count').textContent = String(session.infos.length);
    const phase = map().phase;
    const nextPhase = phase === 'day' ? 'night' : 'day';
    const toggle = $<HTMLButtonElement>('[data-action="phase-toggle"]');
    toggle.disabled = !map().sources[nextPhase];
    toggle.dataset.phase = phase;
    toggle.setAttribute('aria-checked', String(phase === 'night'));
    toggle.title = toggle.disabled
      ? phase === 'day'
        ? 'Disponibile solo la versione giorno'
        : 'Disponibile solo la versione notte'
      : phase === 'day'
        ? 'Passa alla notte'
        : 'Passa al giorno';
    toggle.innerHTML = icon(phase === 'day' ? 'sun' : 'moon');
    $('[data-action="curtain"]').setAttribute('aria-pressed', String(campaign.curtain));
    $('[data-action="curtain"]').innerHTML =
      `${icon(campaign.curtain ? 'eye' : 'eyeoff')}<span>${campaign.curtain ? 'Riapri TV' : 'Oscura TV'}</span>`;
    $('[data-action="player-lock"]').setAttribute('aria-pressed', String(map().playerView.locked));
    $('[data-action="player-lock"]').setAttribute(
      'title',
      map().playerView.locked ? 'Segui vista Master' : 'Blocca vista Player',
    );
    $('[data-action="player-lock"]').setAttribute(
      'aria-label',
      map().playerView.locked ? 'Segui vista Master' : 'Blocca vista Player',
    );
    $('[data-action="curtain"]').setAttribute(
      'title',
      campaign.curtain ? 'Mostra la mappa ai giocatori' : 'Oscura lo schermo dei giocatori',
    );
    $('[data-action="curtain"]').setAttribute(
      'aria-label',
      campaign.curtain ? 'Riapri TV' : 'Oscura TV',
    );
  }

  function renderSidebar() {
    const scene = map();
    $('#notes-preview').innerHTML = scene.notes
      ? markdown(scene.notes)
      : '<p class="empty-state" data-i18n>Ogni luogo ha una storia. Aggiungi i tuoi appunti.</p>';
    if (document.activeElement !== $('#notes-editor'))
      $<HTMLTextAreaElement>('#notes-editor').value = scene.notes;
    $('#pin-list').innerHTML = scene.pins.length
      ? scene.pins
          .map(
            (pin) =>
              `<button class="pin-card" data-entity="pins" data-id="${e(pin.id)}"><span class="pin-number">${pin.number}</span><span><strong>${e(pin.title || `Punto ${pin.number}`)}</strong><p>${e(pin.notes.slice(0, 110))}</p></span>${icon('chevron')}</button>`,
          )
          .join('')
      : '<p class="empty-state">Piazza un pin per collegare un luogo ai tuoi appunti.</p>';
    const groups = (['doors', 'creatures', 'markers'] as const).map((kind) => ({
      kind,
      ...entityDefinitions[kind],
    }));
    $('#entity-count').textContent = String(
      groups.reduce((sum, group) => sum + scene[group.kind].length, 0) +
        scene.rooms.length +
        scene.effects.length,
    );
    $('#entity-list').innerHTML = groups
      .map(
        (group) =>
          `<h3 class="entity-section-title">${icon(group.glyph)}${group.label} <span>(${scene[group.kind].length})</span></h3>${
            scene[group.kind]
              .map((entity) => {
                const item = entity;
                const door = group.kind === 'doors' ? (entity as Door) : null;
                const creature = group.kind === 'creatures' ? (entity as Creature) : null;
                const marker = group.kind === 'markers' ? (entity as Marker) : null;
                const secret = door ? !doorDiscovered(door) : false;
                const trap = door
                  ? attachedTrap(door)
                  : marker?.kind === 'trap'
                    ? trapDetails(marker)
                    : null;
                const detail = door
                  ? (!isDoor(door)
                      ? trap
                        ? 'Trappola'
                        : 'Promemoria'
                      : door.open
                        ? 'Aperta'
                        : door.type === 'secret'
                          ? 'Passaggio segreto'
                          : door.type === 'locked'
                            ? 'Chiusa a chiave'
                            : 'Chiusa') + (trap ? ' · Trappola' : '')
                  : creature
                    ? `${creature.defeated ? 'Bottino' : `CA ${creature.ac} · ${creature.hp}/${creature.maxHp} PF`} · Solo Master`
                    : trap
                      ? `<span>Trappola</span> · <span>${trapStatuses[trap.status].label}</span> · <span>${trap.showPlayers ? 'Condivisa' : 'Solo Master'}</span>`
                      : 'Solo Master';
                return `<div class="entity-row">${icon(group.glyph)}<button class="entity-select" data-entity="${group.kind}" data-id="${e(item.id)}"><span>${e(item.name)}<small>${detail}</small></span></button>${group.kind === 'doors' ? `<button class="icon-button" data-toggle="doors" data-id="${e(item.id)}" title="Apri / chiudi porta" aria-label="${secret ? 'Rivela' : 'Apri o chiudi'} ${e(item.name)}">${icon(secret ? 'eyeoff' : 'eye')}</button>` : `<span class="master-only-mark" title="Solo Master · Statuetta fisica">${icon('lock')}</span>`}</div>`;
              })
              .join('') ||
            '<p class="empty-state">Nessun elemento. Usa gli strumenti sulla mappa.</p>'
          }`,
      )
      .join('');
    if (scene.rooms.length) {
      $('#entity-list').innerHTML +=
        `<h3 class="entity-section-title">${icon('grid')} Stanze (${scene.rooms.length})</h3>${scene.rooms.map((room) => `<div class="entity-row">${icon('grid')}<button class="entity-select" data-room-id="${e(room.id)}"><span>${e(room.name)}<small>Contorno riservato al Master</small></span></button></div>`).join('')}`;
    }
    if (scene.effects.length)
      $('#entity-list').innerHTML +=
        `<h3 class="entity-section-title">${icon('flame')} Animazioni (${scene.effects.length})</h3>${scene.effects.map((effect) => `<div class="entity-row">${icon('flame')}<button class="entity-select" data-entity="effects" data-id="${e(effect.id)}"><span>${e(effect.name)}<small>${effect.visible ? 'Sotto la nebbia' : 'Solo Master'}</small></span></button></div>`).join('')}`;
    const inspecting = !$('#entity-popover').hidden;
    if (inspecting && selected?.kind === 'creatures') showCreature(selected.item as Creature);
    if (inspecting && selected?.kind === 'effects') showEffect(selected.item as AnimatedEffect);
    if (inspecting && selected?.kind === 'markers' && (selected.item as Marker).kind === 'trap')
      showTrap(selected.item as Marker);
  }
  function setTab(tab: string) {
    for (const name of ['notes', 'entities']) {
      $(`#tab-${name}`).setAttribute('aria-selected', String(name === tab));
      $(`#${name}-panel`).hidden = name !== tab;
    }
    $('.editor').classList.remove('sidebar-hidden');
  }
  function setTool(next: Tool) {
    if (next !== tool) {
      $('#entity-popover').hidden = true;
      polygon = [];
      areaTarget = null;
      stage.draftRegion = null;
      stage.draftDoor = null;
      doorAlignment = null;
    }
    tool = next;
    stage.cursor = null;
    document.querySelectorAll<HTMLElement>('[data-tool]').forEach((node) => {
      node.classList.toggle('active', node.dataset.tool === tool);
      node.setAttribute('aria-pressed', String(node.dataset.tool === tool));
    });
    $('#contextbar').innerHTML =
      tool === 'door'
        ? '<span class="context-hint">Crea una porta trascinando tra gli stipiti. Per spostare una porta esistente usa Seleziona (V).</span>'
        : brushContext(tool, brushSize, brushShape);
    stage.canvas.style.cursor =
      tool === 'select' ? 'default' : tool === 'reveal' || tool === 'cover' ? 'none' : 'crosshair';
    stage.render();
  }

  function selectEntity(kind: EntityKind, item: AnyEntity, actions = true) {
    selected = { kind, item };
    stage.selected = item.id;
    $('#entity-popover').hidden = true;
    if (tool === 'select')
      $('#contextbar').innerHTML = actions
        ? `<span class="context-hint">Trascina per spostare. Usa le maniglie per ridimensionare. Doppio clic o Invio per modificare.</span>${button('Modifica', 'edit-selected')}`
        : brushContext(tool, brushSize, brushShape);
    stage.render();
  }
  function chooseEntity(kind: EntityKind, item: AnyEntity) {
    selectEntity(kind, item, false);
    if (kind === 'effects') showEffect(item as AnimatedEffect);
    else if (kind === 'creatures') showCreature(item as Creature);
    else if (kind === 'doors') doorDialog(item as Door);
    else if (kind === 'markers' && (item as Marker).kind === 'trap') showTrap(item as Marker);
    else if (kind === 'spells' && tool === 'spell') {
      map().spells = map().spells.filter((s) => s.id !== item.id);
      selected = null;
      changed();
    } else editEntity(kind, item);
    if (tool === 'select' && !$('#entity-popover').hidden)
      $('#contextbar').innerHTML =
        '<span class="context-hint">Scheda aperta: chiudila per spostare gli oggetti sulla mappa.</span>';
  }
  function showTrap(marker: Marker) {
    const pop = $('#entity-popover');
    pop.hidden = false;
    pop.innerHTML = `<div class="popover-heading"><h3>${e(marker.name)}</h3><button class="icon-button" type="button" data-action="close-popover" aria-label="Chiudi">${icon('close')}</button></div>${trapPanelHTML(marker)}`;
    pop.querySelector<HTMLSelectElement>('#trap-status')!.addEventListener('change', (event) => {
      if (marker.kind !== 'trap') return;
      marker.details = {
        ...trapDetails(marker),
        status: (event.target as HTMLSelectElement).value as TrapDetails['status'],
      };
      changed({ label: 'Stato della trappola' });
    });
  }
  function selectedTrap() {
    return selected?.kind === 'markers' && (selected.item as Marker).kind === 'trap'
      ? (selected.item as Marker)
      : null;
  }
  function beginTrapArea() {
    const marker = selectedTrap();
    if (!marker) return;
    $('#entity-popover').hidden = true;
    setTool('room-poly');
    areaTarget = { id: marker.id };
    polygon = [];
  }

  function finishTrapArea(points: Point[]) {
    const target = areaTarget;
    if (target?.kind === 'doors') {
      const door = map().doors.find((d) => d.id === target.id);
      const trap = door && attachedTrap(door);
      if (!door || !trap) return;
      const area: AreaGeometry = {
        shape: 'polygon',
        points: points.map((p) => ({ x: p.x - door.x, y: p.y - door.y })),
      };
      if (!validArea(area)) {
        toast('Disegna un’area con dimensioni valide.');
        return;
      }
      trap.area = area;
      areaTarget = null;
      polygon = [];
      stage.draftRegion = null;
      setTool('select');
      changed({ label: 'Area della trappola' });
      chooseEntity('doors', door);
      return;
    }
    const marker = map().markers.find((m) => m.id === target?.id);
    if (!target || !marker || marker.kind !== 'trap') return;
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const center = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
    const area: AreaGeometry = {
      shape: 'polygon',
      points: points.map((p) => ({ x: p.x - center.x, y: p.y - center.y })),
    };
    if (!validArea(area)) {
      toast('Disegna un’area con dimensioni valide.');
      return;
    }
    Object.assign(marker, center);
    marker.details = { ...trapDetails(marker), area };
    areaTarget = null;
    polygon = [];
    stage.draftRegion = null;
    setTool('select');
    changed({ label: 'Area della trappola' });
    chooseEntity('markers', marker);
  }
  function showCreature(creature: Creature) {
    const pop = $('#entity-popover');
    pop.hidden = false;
    pop.innerHTML = `<div class="popover-heading"><h3>${e(creature.name)}</h3><button class="icon-button" data-action="close-popover" aria-label="Chiudi scheda">${icon('close')}</button></div><div class="popover-meta">CA ${creature.ac} · Solo Master · Statuetta fisica</div><div class="hp-track"><span style="width:${clamp((creature.hp / creature.maxHp) * 100, 0, 100)}%"></span></div><div class="hp-value"><span>Punti ferita</span><strong>${creature.hp} / ${creature.maxHp}</strong></div><div class="hp-actions">${[-5, -1, 1].map((n) => `<button class="button" data-hp="${n}">${n > 0 ? '+' : ''}${n} PF</button>`).join('')}</div>${creature.notes ? `<p class="popover-notes" data-user-text>${e(creature.notes)}</p>` : ''}${creature.loot ? `<p class="popover-notes"><strong>Bottino</strong> · <span data-user-text>${e(creature.loot)}</span></p>` : ''}<div class="popover-actions">${button('Modifica', 'edit-selected')}</div><div class="popover-actions">${button(creature.defeated ? 'Ripristina creatura' : 'Sconfitta → Bottino', 'creature-defeat')}</div>`;
  }
  function doorDialog(door: Door) {
    editDoor(door);
  }
  function editDoor(door: Door, fresh = false) {
    if (!fresh) selected = { kind: 'doors', item: door };
    openDoorEditor(
      dialog,
      fresh && lastDoorStyle ? { ...door, style: { ...lastDoorStyle } } : door,
      {
        fresh,
        colors: Object.values(campaign.maps).flatMap((map) =>
          map.doors.flatMap((door) => Object.values(doorPaint(door))),
        ),
        save: (draft) => {
          Object.assign(door, draft);
          if (!draft.components) delete door.components;
          if (!draft.style) delete door.style;
          if (isDoor(draft)) {
            lastDoorStyle = { ...doorPaint(draft) };
            try {
              localStorage.setItem('gitrealms-door-style', JSON.stringify(lastDoorStyle));
            } catch {
              /* Campaign saving does not depend on preferences. */
            }
          }
          if (fresh) map().doors.push(door);
          changed({ label: fresh ? 'Aggiungi porta' : 'Modifica elemento' });
          modal.close();
          selected = { kind: 'doors', item: door };
          stage.selected = door.id;
          if (fresh) setTool('select');
          stage.render();
        },
        align: () => {
          modal.close();
          setTool('door');
          doorAlignment = door;
          $('#contextbar').innerHTML =
            '<span class="context-hint">Trascina dal primo stipite al secondo. Esc annulla.</span>';
        },
        area: () => {
          setTool('room-poly');
          areaTarget = { id: door.id, kind: 'doors' };
          polygon = [];
        },
      },
    );
    if (!fresh) $('#modal-title').dataset.userText = 'true';
  }
  function editEntity(kind: EntityKind, existing?: AnyEntity, point?: Point, fresh = !existing) {
    if (kind === 'doors') {
      editDoor(
        (existing as Door) || {
          id: uid(),
          ...point!,
          name: tr('Porta'),
          type: 'normal',
          open: false,
          requirement: '',
          geometry: { width: map().grid.pixels / stage.image!.width, angle: 0 },
        },
        fresh,
      );
      return;
    }
    if (kind === 'effects' && existing) {
      editEffect(existing as AnimatedEffect);
      return;
    }
    const item = (existing || {
      id: uid(),
      ...point,
      ...(kind === 'markers' ? { kind: 'danger' } : {}),
    }) as AnyEntity;
    let content = '',
      title = '';
    if (kind === 'creatures') {
      const c = item as Creature;
      title = !fresh ? 'Modifica creatura' : 'Prepara un incontro';
      content =
        field(
          'Nome della creatura',
          'name',
          c.name || '',
          'text',
          'required maxlength="100" placeholder="Es. Custode delle rovine"',
        ) +
        `<div class="form-grid">${field('Classe Armatura', 'ac', c.ac ?? 12, 'number', 'min="0" max="100" required')}${field('PF massimi', 'maxHp', c.maxHp ?? 20, 'number', 'min="1" max="99999" required')}${field('PF attuali', 'hp', c.hp ?? 20, 'number', 'min="0" max="99999" required')}</div>` +
        area('Loot / Bottino', 'loot', c.loot || '') +
        area('Tattiche / Note rapide', 'notes', c.notes || '') +
        '<p class="file-warning">Scheda riservata al Master. Sul tavolo la creatura è rappresentata dalla sua statuetta.</p>';
    } else if (kind === 'markers') {
      const m = item as Marker;
      title = !fresh ? 'Modifica segnalino' : 'Un dettaglio sulla mappa';
      content = markerEditorHTML(m);
    } else if (kind === 'pins') {
      const p = item as Pin;
      title = !fresh ? `Pin ${p.number}` : 'Un luogo da ricordare';
      content =
        field('Titolo', 'title', p.title || '', 'text', 'required maxlength="100"') +
        area('Appunti riservati', 'notes', p.notes || '');
    } else if (kind === 'spells') {
      const s = item as Spell;
      title = 'Area incantesimo';
      content =
        select(
          'Forma',
          'shape',
          [
            ['circle', 'Cerchio / Sfera'],
            ['cone', 'Cono (60°)'],
          ],
          s.shape || 'circle',
        ) +
        field(
          'Raggio / Lunghezza (metri)',
          'radius',
          s.radius || 6,
          'number',
          'min="0.1" max="300" step="0.1" required',
        ) +
        field(
          'Direzione del cono (gradi)',
          'angle',
          s.angle ? (s.angle * 180) / Math.PI : 0,
          'number',
          'step="1" min="-360" max="360" required',
        );
    }
    dialog(
      title,
      content,
      `${!fresh ? button('Elimina', 'delete-selected', 'danger') : ''}${button('Annulla', 'close-modal')}<button class="button primary" type="submit">${!fresh ? 'Salva modifiche' : 'Aggiungi alla mappa'}</button>`,
    );
    if (!fresh) selected = { kind, item };
    const readMarkerDetails =
      kind === 'markers'
        ? mountMarkerEditor($<HTMLFormElement>('#dialog-form'), item as Marker)
        : null;
    $('#dialog-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const text = (name: string) => String(data.get(name) || '').trim();
      const number = (name: string) => Number(data.get(name));
      if (kind === 'creatures')
        Object.assign(item, {
          name: text('name'),
          ac: number('ac'),
          maxHp: number('maxHp'),
          hp: clamp(number('hp'), 0, number('maxHp')),
          loot: text('loot'),
          notes: text('notes'),
          visible: false,
          defeated: (item as Creature).defeated || false,
        });
      if (kind === 'markers') {
        Object.assign(item, {
          name: text('name'),
          kind: text('kind'),
          notes: text('notes'),
          visible: false,
        });
        (item as Marker).details = readMarkerDetails!();
      }
      if (kind === 'pins')
        Object.assign(item, {
          title: text('title'),
          notes: text('notes'),
          number: (item as Pin).number || Math.max(0, ...map().pins.map((p) => p.number)) + 1,
        });
      if (kind === 'spells')
        Object.assign(item, {
          shape: text('shape'),
          radius: number('radius'),
          angle: (number('angle') * Math.PI) / 180,
        });
      if (fresh) (map()[kind] as AnyEntity[]).push(item);
      modal.close();
      selected = null;
      $('#entity-popover').hidden = true;
      changed();
      if (kind === 'markers' && (item as Marker).kind === 'trap') chooseEntity(kind, item);
    });
  }

  async function switchSession(next: Session) {
    const previous = session;
    const previousHandout = presentedHandout;
    presentedHandout = null;
    const previousRuntimes = new Map(runtimes);
    const previousHistories = new Map(histories);
    histories.clear();
    const previousPending = pendingHandle;
    pendingHandle = null;
    next.localId ||= uid();
    session = next;
    campaign = next.campaign;
    runtimes.clear();
    try {
      await activate(campaign.activeMap);
    } catch (error) {
      for (const [id, h] of previousHistories) histories.set(id, h);
      presentedHandout = previousHandout;
      session = previous;
      campaign = previous.campaign;
      pendingHandle = previousPending;
      runtimes.clear();
      for (const [id, runtime] of previousRuntimes) runtimes.set(id, runtime);
      if (campaign.activeMap) await activate(campaign.activeMap);
      else $('#welcome').hidden = false;
      throw error;
    }
    save.dirty();
    await save.flush();
  }
  function createCampaign() {
    newCampaignWizard({
      modal,
      show: dialog,
      beforeCreate: () => save.flush(),
      create: async (next, parent) => {
        let failed = false;
        try {
          await switchSession(next);
        } catch (error) {
          if (session !== next || !stage.map) throw error;
          failed = true;
          report(error);
        }
        if (parent) {
          source = parent;
          await rememberSource(parent).catch(report);
          sourceLabel();
        }
        if (failed)
          toast(
            'Campagna creata nella copia locale. Premi Salva ora per riprovare il salvataggio su disco.',
          );
        else
          toast(
            next.handle
              ? 'Campagna creata e salvata su disco.'
              : 'Campagna creata nel browser. Puoi esportarla come ZIP.',
          );
      },
    });
  }
  async function browseLocalCampaigns() {
    await save.flush();
    const entries = await localCampaigns();
    dialog(
      'Campagne nel browser',
      entries.length
        ? `<div class="library-list">${entries.map((entry) => `<button type="button" class="library-choice" data-local-campaign="${e(entry.id)}">${icon('folder')}<span><strong data-user-text>${e(entry.name)}</strong><small data-i18n>Salvata nel browser</small></span></button>`).join('')}</div>`
        : '<p class="empty-state">Nessuna campagna salvata nel browser.</p>',
      `${button('Nuova campagna', 'new-campaign')}${button('Chiudi', 'close-modal')}`,
    );
    modal.querySelectorAll<HTMLButtonElement>('[data-local-campaign]').forEach((node) =>
      node.addEventListener('click', () => {
        void (async () => {
          const next = await readLocalCampaign(node.dataset.localCampaign!);
          if (!next) throw new Error('Campagna non trovata.');
          await switchSession(next);
          modal.close();
        })().catch(report);
      }),
    );
  }
  function sourceLabel() {
    $('#source-label').textContent = source ? `SORGENTE · ${source.name}` : 'IL TAVOLO DEL MASTER';
    $('#source-label').title = source
      ? `Cartella sorgente: ${source.name}. Premi Apri campagna per consultarla.`
      : '';
  }
  async function showLibrary() {
    if (!source) return;
    // Permission prompts are only requested by an explicit click, never at startup.
    if (
      source.queryPermission &&
      (await source.queryPermission({ mode: 'readwrite' })) !== 'granted'
    ) {
      if ((await source.requestPermission({ mode: 'readwrite' })) !== 'granted')
        throw new Error('Accesso non concesso. Scegli un’altra cartella sorgente dal menu ⋯.');
    }
    toast('Ricerca delle campagne nella cartella sorgente…');
    const folders = await discoverCampaigns(source);
    libraryChoices = folders.map((folder) => ({
      name: folder.name,
      path: folder.path,
      load: () => readDirectory(folder.handle),
    }));
    await chooseLibrary();
  }
  async function chooseLibrary() {
    if (!libraryChoices.length)
      throw new Error(
        'Nessuna campagna o area trovata. Cerca immagini nella root o in maps/, fino a quattro livelli di sottocartelle.',
      );
    if (libraryChoices.length === 1) {
      await loadChoice(0);
      return;
    }
    dialog(
      'Le tue campagne e aree',
      `<p class="source-description">Sorgente: <strong ${source ? 'data-user-text' : 'data-i18n'}>${e(source?.name || 'Cartella importata')}</strong> · ${libraryChoices.length} cartelle disponibili</p><div class="library-list">${libraryChoices.map((choice, index) => `<button type="button" class="library-choice" data-library-index="${index}">${icon('folder')}<span><strong>${e(choice.name)}</strong><small ${choice.path ? 'data-user-text' : 'data-i18n'}>${e(choice.path || 'Cartella principale')}</small></span>${icon('chevron')}</button>`).join('')}</div>`,
      `${button('Cambia cartella sorgente', 'pick-source')}${button('Chiudi', 'close-modal')}`,
    );
  }
  async function loadChoice(index: number) {
    const choice = libraryChoices[index];
    if (!choice) return;
    await save.flush();
    const next = await choice.load();
    await switchSession(next);
    pendingHandle = null;
    sourceLabel();
    modal.close();
    toast(
      `«${campaign.name}» aperta. ${session.handle ? 'Salvataggio automatico nella sua cartella attivo.' : 'Usa Esporta campagna per conservare i file.'}`,
    );
  }
  async function openCampaign() {
    if (source && window.showDirectoryPicker) {
      await showLibrary();
      return;
    }
    await pickSource();
  }
  async function pickSource() {
    if (loading) return;
    if (!window.showDirectoryPicker) {
      $<HTMLInputElement>('#folder-input').click();
      return;
    }
    try {
      // The chooser must be called directly from the gesture, before awaiting autosave.
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      source = handle;
      await rememberSource(handle);
      sourceLabel();
      await showLibrary();
    } catch (error) {
      if ((error as Error).name !== 'AbortError') report(error);
    }
  }
  function confirmFog(covered: boolean) {
    dialog(
      covered ? 'Coprire tutta la mappa?' : 'Rivelare tutta la mappa?',
      `<p class="dialog-copy">${covered ? 'Tutte le aree torneranno sotto la nebbia.' : 'Tutta la mappa sarà visibile ai giocatori, inclusi i luoghi ancora inesplorati.'} Puoi annullare questa operazione con Ctrl/Cmd + Z.</p>`,
      `${button('Annulla', 'close-modal')}${button(covered ? 'Copri tutto' : 'Rivela tutto', covered ? 'confirm-cover' : 'confirm-reveal', 'primary')}`,
    );
  }
  async function stepHistory(direction: 'undo' | 'redo') {
    if (!history() || loading) return;
    if (areaTarget) setTool('select');
    loading = true;
    renderHistory();
    try {
      await history().step(direction, async (state, fog) => {
        if (fog) {
          await currentRuntime.fog.restore(fog);
          currentRuntime.fogVersion++;
          send('FOG_RESTORE', { fog });
        }
        Object.assign(map(), state);
        stage.image = currentRuntime.images[map().phase];
        selected = null;
        selectedRoom = null;
        stage.selected = null;
        $('#entity-popover').hidden = true;
        renderHeader();
        changed({ record: false });
      });
    } finally {
      loading = false;
      renderHistory();
    }
  }
  function recordFog(before: Promise<Blob>, label: string) {
    history().record(map(), { label, beforeFog: before, afterFog: currentRuntime.fog.blob() });
    renderHistory();
  }
  function setCalibration(active: boolean) {
    calibrationActive = active;
    send('CALIBRATION', { active });
  }
  function effectImages(publicOnly: boolean): Record<string, Blob> {
    return Object.fromEntries(
      (map()?.effects || [])
        .filter((effect) => !publicOnly || effect.visible)
        .flatMap((effect) => {
          const blob = session.files.get(effect.file);
          return blob ? [[effect.id, publicOnly ? blob.slice(0, blob.size, blob.type) : blob]] : [];
        }),
    );
  }
  function centerPoint() {
    const rect = stage.canvas.getBoundingClientRect();
    const p = stage.point({
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    });
    return { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
  }
  async function addEffect(path: string, position = centerPoint()) {
    const blob = session.files.get(path);
    if (!blob) throw new Error('Animazione non trovata.');
    const image = await validateMedia(blob, path, 'effects');
    const widthPx = Math.min(
      stage.image!.width * 0.2,
      (stage.image!.height * 0.2 * image.width) / image.height,
    );
    const effect: AnimatedEffect = {
      id: uid(),
      name:
        mediaFiles(session.files, 'effects').find((item) => item.path === path)?.title ||
        'Animazione',
      file: path,
      ...position,
      width: widthPx / stage.image!.width,
      height: widthPx / (image.width / image.height) / stage.image!.height,
      opacity: 1,
      rotation: 0,
      visible: true,
    };
    const grow = Math.max(1, 0.005 / effect.width, 0.005 / effect.height);
    effect.width *= grow;
    effect.height *= grow;
    if (effect.width > 2 || effect.height > 2)
      throw new Error('Animazione con proporzioni estreme: scegli un’immagine meno stretta.');
    map().effects.push(effect);
    selected = { kind: 'effects', item: effect };
    stage.selected = effect.id;
    changed({ label: 'Aggiungi animazione' });
    return effect;
  }
  function showEffect(effect: AnimatedEffect) {
    const pop = $('#entity-popover');
    pop.hidden = false;
    pop.innerHTML = `<div class="popover-heading"><h3>${e(effect.name)}</h3><button class="icon-button" data-action="close-popover" aria-label="Chiudi animazione">${icon('close')}</button></div><p class="popover-meta">${effect.visible ? 'Visibile nella zona esplorata' : 'Solo Master'} · ${Math.round(effect.width * 100)}% della mappa</p><p class="popover-notes">Chiudi la scheda per spostare o ridimensionare l’animazione sulla mappa.</p><div class="popover-actions">${button(effect.visible ? 'Nascondi' : 'Mostra', 'effect-visible')}${button('Ruota +90°', 'effect-rotate')}</div><div class="popover-actions">${button('Modifica', 'edit-selected')}${button('Elimina', 'delete-selected')}</div>`;
  }
  function editEffect(effect: AnimatedEffect) {
    selected = { kind: 'effects', item: effect };
    dialog(
      'Modifica animazione',
      `${field('Nome riservato al Master', 'name', effect.name, 'text', 'required maxlength="100"')}${field('Larghezza (% della mappa)', 'width', effect.width * 100, 'number', 'min="0.5" max="200" step="0.1" required')}${field('Rotazione (gradi)', 'rotation', effect.rotation, 'number', 'min="-360" max="360" step="1" required')}${field('Opacità (%)', 'opacity', effect.opacity * 100, 'number', 'min="0" max="100" step="1" required')}<label class="form-field checkbox"><input type="checkbox" name="visible" ${effect.visible ? 'checked' : ''}>Visibile ai giocatori nelle zone esplorate</label>`,
      `${button('Annulla', 'close-modal')}<button type="submit" class="button primary">Salva animazione</button>`,
    );
    $('#dialog-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const factor = Number(data.get('width')) / 100 / effect.width;
      if (effect.height * factor < 0.005 || effect.height * factor > 2) {
        toast('Dimensioni fuori intervallo. Scegli una larghezza più vicina a quella attuale.');
        return;
      }
      effect.height *= factor;
      effect.width *= factor;
      effect.name = String(data.get('name')).trim();
      effect.rotation = Number(data.get('rotation'));
      effect.opacity = Number(data.get('opacity')) / 100;
      effect.visible = data.has('visible');
      modal.close();
      changed({ label: 'Modifica animazione' });
    });
  }
  async function presentImage(path: string) {
    const blob = session.files.get(path);
    if (!blob) throw new Error('Immagine non trovata.');
    await validateMedia(blob, path, 'handouts');
    presentedHandout = {
      path,
      blob: blob.slice(0, blob.size, blob.type),
      title: mediaFiles(session.files, 'handouts').find((item) => item.path === path)!.title,
    };
    campaign.curtain = false;
    save.dirty();
    renderHeader();
    sync.send('HANDOUT', { blob: presentedHandout.blob, state: playerState(campaign) });
    toast('Immagine mostrata sulla TV. Torna alla mappa quando vuoi.');
  }
  function stopHandout() {
    presentedHandout = null;
    sync.send('HANDOUT', { blob: null, state: playerState(campaign) });
    renderHeader();
  }
  function browseMedia(mode = mediaMode) {
    mediaMode = mode;
    dialog(
      'Immagini e animazioni',
      mediaGalleryHTML(session.files, mode),
      `${button('Aggiungi file…', 'media-import')}${button('Torna alla mappa TV', 'stop-handout')}${button('Chiudi', 'close-modal')}`,
      true,
    );
    mountMediaGallery(
      modal,
      session.files,
      mode,
      async (path) => {
        if (mode === 'handouts') await presentImage(path);
        else {
          await addEffect(path);
          modal.close();
        }
      },
      report,
      (path) => confirmDeleteMedia(path, mode),
    );
    modal
      .querySelectorAll<HTMLButtonElement>('[data-media-mode]')
      .forEach((node) =>
        node.addEventListener('click', () => browseMedia(node.dataset.mediaMode as MediaMode)),
      );
  }
  function confirmDeleteMedia(path: string, mode: MediaMode) {
    if (pendingHandle) {
      toast('Ricollega la cartella campagna prima di eliminare un file.');
      return;
    }
    if (
      Object.values(campaign.maps).some((m) => m.effects.some((effect) => effect.file === path)) ||
      [...histories.values()].some((h) => h.usesAsset(path))
    ) {
      toast(
        'Il file è usato sulla mappa o nella cronologia. Rimuovi le animazioni dalle mappe e riapri la campagna prima di eliminare il file.',
      );
      return;
    }
    const item = mediaFiles(session.files, mode).find((item) => item.path === path);
    if (!item) return;
    dialog(
      'Elimina file',
      `<p data-user-text="true">${e(item.title)}</p><p class="dialog-copy">Il file verrà eliminato dalla campagna e, se collegata, dalla cartella originale. Questa operazione non si può annullare.</p>${presentedHandout?.path === path ? '<p class="dialog-copy">Questa immagine è sulla TV: i giocatori torneranno alla mappa.</p>' : ''}`,
      `${button('Annulla', 'cancel-media-delete')}<button type="submit" class="button primary">Elimina file</button>`,
    );
    modal
      .querySelector('[data-action=cancel-media-delete]')!
      .addEventListener('click', () => browseMedia(mode));
    $('#dialog-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      if (loading) return;
      loading = true;
      const buttons = [...modal.querySelectorAll<HTMLButtonElement>('button')];
      buttons.forEach((b) => (b.disabled = true));
      try {
        // Drain older snapshots before deleting so an in-flight save cannot recreate the asset.
        await save.flush();
        if (session.handle) await removeMediaFile(session.handle, path);
        session.files.delete(path);
        session.pendingAssets?.delete(path);
        save.writtenAssets.delete(path);
        if (presentedHandout?.path === path) stopHandout();
        save.dirty();
        await save.flush();
        browseMedia(mode);
        toast('File eliminato.');
      } catch (error) {
        report(error);
      } finally {
        loading = false;
        buttons.forEach((b) => (b.disabled = false));
      }
    });
  }
  async function importMedia(files: File[], mode: MediaMode, position?: Point) {
    if (loading) return;
    loading = true;
    try {
      const valid: string[] = [];
      for (const file of files) {
        try {
          if (mode === 'effects' && !/\.svg$/i.test(file.name))
            throw new Error('Scegli un file SVG valido per l’animazione.');
          const blob = imageBlob(file, file.name);
          await validateMedia(blob, file.name, mode);
          const path = `${mode}/${uid()}_${encodeURIComponent(file.name)}`;
          session.files.set(path, blob);
          (session.pendingAssets ||= new Map()).set(path, blob);
          valid.push(path);
          if (position && mode === 'effects') await addEffect(path, position);
        } catch (error) {
          report(error);
        }
      }
      if (valid.length) {
        save.dirty();
        await save.flush();
        if (!position) browseMedia(mode);
      }
    } finally {
      loading = false;
    }
  }
  function browseMaps() {
    dialog(
      'Scegli una mappa',
      mapBrowserHTML(session),
      button('Carica mappe', 'import-maps', 'primary') + button('Chiudi', 'close-modal'),
      true,
    );
    mountMapBrowser(
      modal,
      session,
      async (id) => {
        await activate(id);
        changed();
      },
      report,
    );
  }
  function roomDialog(room: Room) {
    selectedRoom = room;
    dialog(
      room.name,
      '<p class="dialog-copy">Il contorno è visibile solo al Master. Puoi rivelare o coprire questa stanza con un solo comando.</p>',
      `${button('Elimina contorno', 'room-delete', 'danger')}${button('Rinomina', 'room-rename')}${button('Copri stanza', 'room-cover')}${button('Rivela stanza', 'room-reveal', 'primary')}`,
    );
    $('#modal-title').dataset.userText = 'true';
  }
  function applyRoom(room: Room, covered: boolean) {
    const before = currentRuntime.fog.blob();
    room.revealed = !covered;
    currentRuntime.fog.region(room.points, covered);
    recordFog(before, covered ? 'Copri stanza' : 'Rivela stanza');
    send('FOG_REGION', { points: room.points, covered });
    changed({ fog: true, record: false });
  }
  function createRoom(points: Point[]) {
    stage.draftRegion = null;
    polygon = [];
    stage.render();
    dialog(
      'Nuova stanza',
      `${field('Nome della stanza', 'name', `${tr('Stanza')} ${map().rooms.length + 1}`, 'text', 'required maxlength="100"')}<label class="form-field checkbox"><input type="checkbox" name="reveal" checked>Rivela subito la stanza</label>`,
      `${button('Annulla', 'close-modal')}<button type="submit" class="button primary">Salva stanza</button>`,
    );
    $('#dialog-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const room: Room = {
        id: uid(),
        name: String(data.get('name')).trim(),
        x: points.reduce((n, p) => n + p.x, 0) / points.length,
        y: points.reduce((n, p) => n + p.y, 0) / points.length,
        points,
        revealed: data.has('reveal'),
      };
      map().rooms.push(room);
      if (room.revealed) applyRoom(room, false);
      else changed({ label: 'Definisci stanza' });
      modal.close();
    });
  }
  function finishPolygon() {
    if (polygon.length < 3) {
      toast('Servono almeno tre vertici per un poligono.');
      return;
    }
    if (areaTarget) finishTrapArea([...polygon]);
    else if (tool === 'trap') {
      const points = [...polygon];
      const x = (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2;
      const y = (Math.min(...points.map((p) => p.y)) + Math.max(...points.map((p) => p.y))) / 2;
      const area: AreaGeometry = {
        shape: 'polygon',
        points: points.map((p) => ({ x: p.x - x, y: p.y - y })),
      };
      if (!validArea(area)) {
        toast('Disegna un’area con dimensioni valide.');
        return;
      }
      setTool('select');
      stage.draftRegion = { points };
      editEntity(
        'markers',
        {
          id: uid(),
          x,
          y,
          kind: 'trap',
          name: tr('Trappola'),
          notes: '',
          visible: false,
          details: { ...defaultTrap(), area },
        },
        undefined,
        true,
      );
      onDialogLeave(modal, () => {
        stage.draftRegion = null;
        stage.render();
      });
    } else createRoom([...polygon]);
  }
  function help() {
    dialog(
      'Manuale d’uso',
      manualContent(),
      button('Torniamo al tavolo', 'close-modal', 'primary'),
    );
    modal.dataset.manual = 'true';
    onDialogLeave(modal, () => {
      delete modal.dataset.manual;
    });
  }
  function menu() {
    if (!stage.map) {
      dialog(
        'Collega il tuo mondo',
        '<p class="dialog-copy">Le campagne vivono in repository esterni. Scegli la cartella di una campagna o una sorgente con più campagne o aree.</p>',
        `${button('Nuova campagna', 'new-campaign', 'primary')}${button('Campagne nel browser', 'local-campaigns')}${button('Cambia cartella sorgente', 'pick-source')}`,
      );
      return;
    }
    dialog(
      'La tua campagna, sempre tua',
      `<div class="menu-choices">${button(`${icon('plus')} Nuova campagna`, 'new-campaign')}${button(`${icon('folder')} Campagne nel browser`, 'local-campaigns')}${button(`${icon('folder')} Cambia cartella sorgente`, 'pick-source')}${source ? button(`${icon('folder')} Campagne nella sorgente`, 'library') : ''}${button(`${icon('download')} Esporta campagna completa (.zip)`, 'export')}${button(`${icon('download')} Esporta solo metadati (.json)`, 'export-json')}${button(`${icon('grid')} Regola griglia`, 'grid-settings')}${button(`${icon('ruler')} Scala fisica TV`, 'table-settings')}${button(`${icon('grid')} Calibra griglia della mappa`, 'calibrate')}${button(`${icon('grid')} ${map().grid.visible ? 'Nascondi' : 'Mostra'} griglia`, 'grid')}${pendingHandle ? button(`${icon('folder')} Ricollega cartella campagna`, 'reconnect') : ''}${button(`${icon('map')} Riapri campagna dimostrativa`, 'demo')}</div><p class="file-warning">${session.handle ? 'Accesso diretto alla cartella attivo. I salvataggi sono pronti per Git quando compare «Salvato su disco».' : 'Stai lavorando sulla copia nel browser. Esporta lo ZIP per conservare metadati e nebbia PNG. Estrai i file nella cartella originale prima di riaprirla.'}</p>`,
      button('Chiudi', 'close-modal'),
    );
  }

  const actions: Record<string, () => void | Promise<void>> = {
    open: openCampaign,
    'new-campaign': createCampaign,
    'local-campaigns': browseLocalCampaigns,
    media: () => browseMedia(),
    'media-import': () => {
      const input = $<HTMLInputElement>('#media-input');
      input.accept =
        mediaMode === 'effects' ? '.svg,image/svg+xml' : '.png,.jpg,.jpeg,.webp,.avif,.svg';
      input.click();
    },
    'stop-handout': stopHandout,
    'effect-visible': () => {
      if (selected?.kind === 'effects') {
        const effect = selected.item as AnimatedEffect;
        effect.visible = !effect.visible;
        changed({ label: 'Visibilità animazione' });
      }
    },
    'effect-rotate': () => {
      if (selected?.kind === 'effects') {
        const effect = selected.item as AnimatedEffect;
        effect.rotation = (effect.rotation + 90) % 360;
        changed({ label: 'Ruota animazione' });
      }
    },
    'import-maps': () =>
      mapImportDialog(modal, dialog, async (imported) => {
        await save.flush();
        const previous = campaign.activeMap;
        campaign.maps[imported.info.id] = imported.map;
        session.infos.push(imported.info);
        for (const [path, blob] of imported.files) session.files.set(path, blob);
        try {
          await activate(imported.info.id);
        } catch (error) {
          delete campaign.maps[imported.info.id];
          runtimes.delete(imported.info.id);
          histories.delete(imported.info.id);
          session.fogs.delete(imported.info.id);
          session.infos = session.infos.filter((info) => info.id !== imported.info.id);
          for (const path of imported.files.keys()) session.files.delete(path);
          campaign.activeMap = previous;
          await activate(previous);
          throw error;
        }
        for (const [path, blob] of imported.files)
          (session.pendingAssets ||= new Map()).set(path, blob);
        changed({ record: false });
        // A disk failure keeps the imported map in the browser copy and can be retried with Save now.
        await save.flush().catch(report);
      }),
    'map-browser': browseMaps,
    'grid-settings': () =>
      gridSettings(modal, dialog, map(), stage, () => changed({ label: 'Regola griglia' })),
    'table-settings': () =>
      physicalSettings(modal, dialog, map(), setCalibration, () => {
        renderHeader();
        changed({ record: false });
      }),
    'table-off': () => {
      map().playerView.table.enabled = false;
      modal.close();
      changed({ record: false });
    },
    'player-lock': () => {
      const p = map().playerView;
      if (p.locked) {
        p.locked = false;
        p.table.enabled = false;
      } else {
        p.locked = true;
        p.viewport = clone(map().viewport);
      }
      renderHeader();
      changed({ record: false });
      toast(
        p.locked
          ? 'TV bloccata. Puoi esplorare liberamente la vista Master.'
          : 'La TV segue di nuovo il Master.',
      );
    },
    'player-send': () => {
      map().playerView.viewport = clone(map().viewport);
      map().playerView.locked = true;
      renderHeader();
      changed({ record: false });
      toast('Inquadratura inviata alla TV.');
    },
    'finish-room': finishPolygon,
    'room-reveal': () => {
      if (selectedRoom) applyRoom(selectedRoom, false);
      modal.close();
    },
    'room-cover': () => {
      if (selectedRoom) applyRoom(selectedRoom, true);
      modal.close();
    },
    'room-delete': () => {
      if (selectedRoom) map().rooms = map().rooms.filter((r) => r.id !== selectedRoom!.id);
      selectedRoom = null;
      modal.close();
      changed({ label: 'Elimina contorno stanza' });
    },
    'room-rename': () => {
      if (!selectedRoom) return;
      const room = selectedRoom;
      dialog(
        'Rinomina stanza',
        field('Nome', 'name', room.name, 'text', 'required maxlength="100"'),
        '<button type="submit" class="button primary">Salva nome</button>',
      );
      $('#dialog-form').addEventListener('submit', (event) => {
        event.preventDefault();
        room.name = String(new FormData(event.currentTarget as HTMLFormElement).get('name')).trim();
        modal.close();
        changed({ label: 'Rinomina stanza' });
      });
    },
    'pick-source': pickSource,
    library: showLibrary,
    save: async () => {
      if (save.saved === save.revision) save.dirty();
      await save.flush();
      toast(
        session.handle
          ? 'Salvato su disco. Puoi fare il tuo commit.'
          : 'Copia salvata nel browser. Dal menu ⋯ puoi esportare i file.',
      );
    },
    player: async () => {
      const result = await openPlayer();
      fullSync();
      toast(
        result.external
          ? 'Vista Player aperta sullo schermo esterno. Doppio clic per lo schermo intero.'
          : 'Vista Player aperta. Trascinala sulla TV e fai doppio clic per lo schermo intero.',
      );
    },
    'phase-toggle': () => {
      const phase = map().phase === 'day' ? 'night' : 'day';
      const image = currentRuntime.images[phase];
      if (!image) return;
      map().phase = phase;
      stage.image = image;
      renderHeader();
      changed({ sidebar: false });
    },
    curtain: () => {
      campaign.curtain = !campaign.curtain;
      renderHeader();
      changed({ sidebar: false, record: false });
    },
    fit: () => {
      map().viewport = { x: 0, y: 0, zoom: 1 };
      changed({ sidebar: false });
    },
    rotate: () => {
      map().rotation = (map().rotation + 90) % 360;
      changed({ sidebar: false });
      toast(`Vista Player ruotata di ${map().rotation}°.`);
    },
    'zoom-in': () => zoom(1.2),
    'zoom-out': () => zoom(1 / 1.2),
    sidebar: () => {
      $('.editor').classList.toggle('sidebar-hidden');
    },
    maps: browseMaps,
    notes: () => setTab('notes'),
    entities: () => setTab('entities'),
    'add-pin': () => {
      setTool('pin');
      toast('Clicca sulla mappa per aggiungere un pin numerato.');
    },
    'edit-notes': () => {
      notesEditing = !notesEditing;
      $('#notes-preview').hidden = notesEditing;
      $('#notes-editor').hidden = !notesEditing;
      $('#notes-edit-hint').hidden = !notesEditing;
      $('[data-action="edit-notes"]').textContent = notesEditing ? 'Fine' : 'Modifica';
      if (notesEditing) $('#notes-editor').focus();
      else renderSidebar();
    },
    'campaign-menu': menu,
    help,
    'reveal-all': () => confirmFog(false),
    'cover-all': () => confirmFog(true),
    'confirm-reveal': () => fillFog(false),
    'confirm-cover': () => fillFog(true),
    undo: () => stepHistory('undo'),
    redo: () => stepHistory('redo'),
    'trap-visibility': () => {
      const marker = selectedTrap();
      if (!marker || marker.kind !== 'trap') return;
      marker.details = { ...trapDetails(marker), showPlayers: !trapDetails(marker).showPlayers };
      changed({ label: 'Visibilità trappola' });
    },
    'trap-area': beginTrapArea,
    'trap-area-remove': () => {
      const marker = selectedTrap();
      if (!marker || marker.kind !== 'trap') return;
      marker.details = { ...trapDetails(marker), area: null };
      changed({ label: 'Rimuovi area trappola' });
    },
    'close-modal': () => modal.close(),
    'close-popover': () => {
      $('#entity-popover').hidden = true;
      selected = null;
      stage.selected = null;
      setTool(tool);
      stage.render();
    },
    'edit-selected': () => {
      if (selected) editEntity(selected.kind, selected.item);
    },
    'delete-selected': () => {
      if (!selected) return;
      const { kind, item } = selected;
      (map()[kind] as AnyEntity[]) = (map()[kind] as AnyEntity[]).filter((m) => m.id !== item.id);
      selected = null;
      stage.selected = null;
      modal.close();
      $('#entity-popover').hidden = true;
      changed();
    },
    'door-toggle': () => {
      if (selected?.kind === 'doors') {
        const d = selected.item as Door;
        d.open = !d.open;
        modal.close();
        changed();
      }
    },
    'creature-defeat': () => {
      if (selected?.kind === 'creatures') {
        const c = selected.item as Creature;
        c.defeated = !c.defeated;
        if (c.defeated) c.hp = 0;
        changed();
      }
    },
    grid: () => {
      map().grid.visible = !map().grid.visible;
      modal.close();
      changed({ sidebar: false });
    },
    calibrate: () => {
      modal.close();
      setTool('calibrate');
    },
    export: async () => {
      const snap = await snapshot();
      download(
        await campaignArchive(snap),
        `${campaign.name.replace(/[^\p{L}\p{N}_-]/gu, '_')}.zip`,
      );
      toast('Esportazione pronta: mappe, metadati e nebbia PNG.');
      modal.close();
    },
    'export-json': async () => {
      download(
        new Blob([JSON.stringify(campaign, null, 2) + '\n'], { type: 'application/json' }),
        'campaign.json',
      );
      toast('Metadati esportati. Per includere la nebbia usa lo ZIP completo.');
      modal.close();
    },
    demo: async () => {
      await save.flush();
      await switchSession(await demoSession());
      modal.close();
      toast('Campagna dimostrativa caricata.');
    },
    reconnect: async () => {
      if (!pendingHandle) return;
      const permission = await pendingHandle.requestPermission({ mode: 'readwrite' });
      if (permission !== 'granted')
        throw new Error('Accesso non concesso. La copia nel browser resta disponibile.');
      await save.flush();
      const next = await readDirectory(pendingHandle);
      await switchSession(next);
      pendingHandle = null;
      modal.close();
      toast('Cartella ricollegata. È stato caricato lo stato presente su disco.');
    },
  };
  function zoom(factor: number) {
    const rect = stage.canvas.getBoundingClientRect();
    stage.zoomAt(
      { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 },
      factor,
    );
    changed({ sidebar: false });
  }
  function fillFog(covered: boolean) {
    const before = currentRuntime.fog.blob();
    currentRuntime.fog.fill(covered);
    recordFog(before, covered ? 'Copri tutto' : 'Rivela tutto');
    send('FOG_FILL', { covered });
    changed({ fog: true, sidebar: false, record: false });
    modal.close();
  }

  document.addEventListener('gitrealms-language', () => {
    stage.render();
    if (modal.open && modal.dataset.manual === 'true') help();
  });
  document.addEventListener('click', (event) => {
    const node = (event.target as Element).closest<HTMLElement>('button,[data-entity]');
    if (!node || loading) return;
    if (node.dataset.libraryIndex) {
      void loadChoice(Number(node.dataset.libraryIndex)).catch(report);
      return;
    }
    if (
      !stage.map &&
      ![
        'new-campaign',
        'local-campaigns',
        'open',
        'pick-source',
        'library',
        'demo',
        'help',
        'close-modal',
        'campaign-menu',
      ].includes(node.dataset.action || '')
    )
      return;
    if (node.dataset.action) {
      const action = actions[node.dataset.action];
      if (action) Promise.resolve().then(action).catch(report);
    }
    if (node.dataset.roomId) {
      const room = map().rooms.find((room) => room.id === node.dataset.roomId);
      if (room) roomDialog(room);
    }
    if (node.dataset.tool) setTool(node.dataset.tool as Tool);
    if (node.dataset.tab) setTab(node.dataset.tab);
    if (node.dataset.shape) {
      brushShape = node.dataset.shape as 'circle' | 'square';
      setTool(tool);
    }
    if (node.dataset.entity) {
      const kind = node.dataset.entity as EntityKind;
      const item = map()[kind].find((item) => item.id === node.dataset.id);
      if (item) chooseEntity(kind, item);
    }
    if (node.dataset.toggle) {
      const kind = node.dataset.toggle as EntityKind;
      const item = map()[kind].find((item) => item.id === node.dataset.id);
      if (item) {
        if (kind === 'doors') {
          selected = { kind, item };
          doorDialog(item as Door);
        } else {
          (item as Creature | Marker).visible = !(item as Creature | Marker).visible;
          changed();
        }
      }
    }
    if (node.dataset.hp && selected?.kind === 'creatures') {
      const c = selected.item as Creature;
      c.hp = clamp(c.hp + Number(node.dataset.hp), 0, c.maxHp);
      changed();
    }
  });
  document.addEventListener('input', (event) => {
    const node = event.target as HTMLInputElement;
    if (node.id === 'brush-size') {
      brushSize = Number(node.value);
      $('#brush-output').textContent = `${brushSize} px`;
    }
    if (node.id === 'notes-editor' && loading) {
      node.value = map().notes;
      return;
    }
    if (node.id === 'notes-editor') {
      map().notes = node.value;
      changed({ sidebar: false, label: 'Appunti', merge: 'notes' });
    }
  });
  $('#map-select').addEventListener('change', async (event) => {
    const old = campaign.activeMap;
    try {
      await activate((event.target as HTMLSelectElement).value);
      changed();
    } catch (error) {
      $<HTMLSelectElement>('#map-select').value = old;
      report(error);
    }
  });
  $('#folder-input').addEventListener('change', async (event) => {
    const files = (event.target as HTMLInputElement).files;
    if (!files?.length) return;
    try {
      libraryChoices = discoverImported(files).map((choice) => ({
        name: choice.name,
        path: choice.path,
        load: () => loadFiles(choice.files, choice.name),
      }));
      await chooseLibrary();
    } catch (error) {
      report(error);
    }
    (event.target as HTMLInputElement).value = '';
  });

  $('#media-input').addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files || [])];
    input.value = '';
    void importMedia(files, mediaMode).catch(report);
  });
  const dropTarget = $('#stage');
  dropTarget.addEventListener('dragover', (event) => {
    if (!stage.map || loading) return;
    if (
      event.dataTransfer?.types.includes('Files') ||
      event.dataTransfer?.types.includes('application/x-gitrealms-effect')
    ) {
      event.preventDefault();
      dropTarget.classList.add('drag-over');
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    }
  });
  dropTarget.addEventListener('dragleave', (event) => {
    if (!dropTarget.contains(event.relatedTarget as Node)) dropTarget.classList.remove('drag-over');
  });
  dropTarget.addEventListener('drop', (event) => {
    event.preventDefault();
    dropTarget.classList.remove('drag-over');
    if (!stage.map || loading) return;
    const raw = stage.point(event),
      position = { x: clamp(raw.x, 0, 1), y: clamp(raw.y, 0, 1) };
    const path = event.dataTransfer?.getData('application/x-gitrealms-effect');
    if (path && mediaFiles(session.files, 'effects').some((item) => item.path === path))
      void addEffect(path, position).catch(report);
    else
      void importMedia([...(event.dataTransfer?.files || [])], 'effects', position).catch(report);
  });
  interface Gesture {
    kind: 'pan' | 'brush' | 'measure' | 'drag' | 'click' | 'rectangle' | 'resize' | 'door-span';
    start: Point;
    last: Point;
    client: Point;
    viewport: Point;
    entity?: { kind: EntityKind; item: AnyEntity };
    moved: boolean;
    original?: Point;
    originalSize?: { width: number; height: number; distance: number };
    doorEnd?: 0 | 1;
  }
  let gesture: Gesture | null = null;
  const inside = (p: Point) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  stage.canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (loading || !stage.image) return;
    // A right drag pans; a stationary right click edits an entity.
  });
  stage.canvas.addEventListener('pointerdown', (event) => {
    if (loading || !stage.image || modal.open) return;
    event.preventDefault();
    stage.canvas.focus();
    stage.canvas.setPointerCapture(event.pointerId);
    const p = stage.point(event);
    if (event.shiftKey && event.button === 0 && inside(p)) {
      stage.laser = { ...p, until: Date.now() + 2000 };
      send('LASER', { point: stage.laser });
      stage.render();
      return;
    }
    const hit = stage.hit(p);
    const base = {
      start: p,
      last: p,
      client: { x: event.clientX, y: event.clientY },
      viewport: { ...map().viewport },
      moved: false,
    };
    if (event.button === 2 || event.button === 1 || space) {
      gesture = { ...base, kind: 'pan', entity: event.button === 2 && hit ? hit : undefined };
      stage.canvas.style.cursor = 'grabbing';
      return;
    }
    if (event.button !== 0 || !inside(p)) return;
    // Reading a non-modal information card must never move items behind it.
    if (tool === 'select' && !$('#entity-popover').hidden) return;
    if (tool === 'door') {
      gesture = { ...base, kind: 'door-span' };
      stage.draftDoor = { from: p, to: p };
      stage.render();
      return;
    }
    const doorHandle = tool === 'select' ? stage.doorHandle(p) : undefined;
    if (doorHandle) {
      gesture = {
        ...base,
        kind: 'door-span',
        entity: { kind: 'doors', item: doorHandle.door },
        doorEnd: doorHandle.end,
      };
      const ends = doorEnds(
        doorHandle.door,
        stage.image.width,
        stage.image.height,
        map().grid.pixels,
      );
      stage.draftDoor = { from: ends[0], to: ends[1] };
      return;
    }
    const handle = tool === 'select' ? stage.effectHandle(p) : undefined;
    if (handle) {
      gesture = {
        ...base,
        kind: 'resize',
        entity: { kind: 'effects', item: handle },
        originalSize: {
          width: handle.width,
          height: handle.height,
          distance: Math.hypot(
            (p.x - handle.x) * stage.image.width,
            (p.y - handle.y) * stage.image.height,
          ),
        },
      };
      return;
    }
    if (tool === 'room-poly' || tool === 'trap') {
      if (event.detail > 1) return;
      if (
        !polygon.length ||
        Math.hypot(
          (polygon.at(-1)!.x - p.x) * stage.image.width,
          (polygon.at(-1)!.y - p.y) * stage.image.height,
        ) > 2
      )
        polygon.push(p);
      stage.draftRegion = { points: [...polygon] };
      stage.render();
      return;
    }
    if (tool === 'room-rect') {
      gesture = { ...base, kind: 'rectangle' };
      stage.draftRegion = { points: [p] };
      return;
    }
    if (tool === 'reveal' || tool === 'cover') {
      gesture = { ...base, kind: 'brush' };
      brushBefore = currentRuntime.fog.blob();
      brushStrokes = [];
      stroke(p, p);
      return;
    }
    if (tool === 'ruler' || tool === 'calibrate') {
      gesture = { ...base, kind: 'measure' };
      stage.measure = { from: p, to: p, calibrate: tool === 'calibrate' };
      stage.render();
      return;
    }
    if (tool === 'select' && hit) {
      selectEntity(hit.kind, hit.item);
      gesture = { ...base, kind: 'drag', entity: hit, original: { x: hit.item.x, y: hit.item.y } };
      return;
    }
    gesture = { ...base, kind: 'click' };
  });
  function stroke(from: Point, to: Point) {
    const data: BrushStroke = {
      from,
      to,
      size: brushSize,
      shape: brushShape,
      mode: tool as 'reveal' | 'cover',
    };
    currentRuntime.fog.stroke(data);
    currentRuntime.fogVersion++;
    brushStrokes.push(data);
    stage.render();
    // Mark immediately: an autosave or page warning also covers a stroke still in progress.
    save.dirty();
  }
  stage.canvas.addEventListener('pointermove', (event) => {
    if (loading || !stage.image) return;
    const p = stage.point(event);
    if (tool === 'reveal' || tool === 'cover')
      stage.cursor = inside(p) ? { ...p, size: brushSize, shape: brushShape, mode: tool } : null;
    if (!gesture) {
      if ((tool === 'room-poly' || tool === 'trap') && polygon.length)
        stage.draftRegion = {
          points: [...polygon],
          hover: { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) },
        };
      stage.render();
      return;
    }
    const g = gesture;
    if (Math.hypot(event.clientX - g.client.x, event.clientY - g.client.y) > 4) g.moved = true;
    if (g.kind === 'door-span') {
      const q = { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
      if (g.entity && g.doorEnd !== undefined) {
        const ends = doorEnds(
          g.entity.item as Door,
          stage.image.width,
          stage.image.height,
          map().grid.pixels,
        );
        stage.draftDoor = {
          from: g.doorEnd === 0 ? q : ends[0],
          to: g.doorEnd === 1 ? q : ends[1],
        };
      } else stage.draftDoor = { from: g.start, to: q };
      stage.render();
    } else if (g.kind === 'pan') {
      const scale = stage.transform.scale;
      map().viewport.x = g.viewport.x + (event.clientX - g.client.x) / scale / stage.image.width;
      map().viewport.y = g.viewport.y + (event.clientY - g.client.y) / scale / stage.image.height;
      changed({ sidebar: false, record: false });
    } else if (g.kind === 'resize' && g.entity && g.originalSize) {
      const effect = g.entity.item as AnimatedEffect,
        original = g.originalSize;
      const factor = clamp(
        Math.hypot((p.x - effect.x) * stage.image.width, (p.y - effect.y) * stage.image.height) /
          Math.max(1, original.distance),
        Math.max(0.005 / original.width, 0.005 / original.height),
        Math.min(2 / original.width, 2 / original.height),
      );
      effect.width = original.width * factor;
      effect.height = original.height * factor;
      changed({ record: false, sidebar: false });
    } else if (g.kind === 'rectangle') {
      const q = { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
      stage.draftRegion = {
        points: [g.start, { x: q.x, y: g.start.y }, q, { x: g.start.x, y: q.y }],
      };
      stage.render();
    } else if (g.kind === 'brush') {
      stroke(g.last, p);
    } else if (g.kind === 'measure') {
      stage.measure = { from: g.start, to: p, calibrate: tool === 'calibrate' };
      if (tool !== 'calibrate') send('MEASURE', { measure: stage.measure });
      stage.render();
    } else if (g.kind === 'drag' && g.entity && g.original && g.moved) {
      g.entity.item.x = clamp(g.original.x + p.x - g.start.x, 0, 1);
      g.entity.item.y = clamp(g.original.y + p.y - g.start.y, 0, 1);
      changed({ sidebar: false, record: false });
    }
    g.last = p;
  });
  const finishGesture = (event: PointerEvent) => {
    const g = gesture;
    gesture = null;
    stage.canvas.style.cursor =
      tool === 'select' ? 'default' : tool === 'reveal' || tool === 'cover' ? 'none' : 'crosshair';
    if (!g) return;
    if (g.kind === 'door-span') {
      const span = stage.draftDoor;
      stage.draftDoor = null;
      stage.render();
      if (event.type === 'pointercancel' || !span) return;
      const geometry = spanGeometry(span.from, span.to, stage.image!.width, stage.image!.height);
      if (geometry.geometry.width * stage.image!.width < 3) {
        if (!g.entity && !doorAlignment) editEntity('doors', undefined, g.start);
        return;
      }
      const door = (g.entity?.item as Door | undefined) || doorAlignment;
      if (door) {
        Object.assign(door, geometry);
        doorAlignment = null;
        changed({ label: 'Allinea porta' });
        setTool('select');
        selectEntity('doors', door);
      } else
        editDoor(
          {
            id: uid(),
            name: tr('Porta'),
            type: 'normal',
            open: false,
            requirement: '',
            ...geometry,
          },
          true,
        );
      return;
    }
    if (g.kind === 'brush') {
      send('FOG_STROKES', { strokes: brushStrokes });
      brushStrokes = [];
      if (brushBefore) recordFog(brushBefore, tool === 'cover' ? 'Copri nebbia' : 'Rivela nebbia');
      brushBefore = undefined;
      save.dirty();
      return;
    }
    if (event.type === 'pointercancel') {
      if (g.kind === 'resize' && g.entity && g.originalSize) {
        Object.assign(g.entity.item, {
          width: g.originalSize.width,
          height: g.originalSize.height,
        });
        changed({ record: false });
      }
      if (g.kind === 'drag' && g.entity && g.original) {
        Object.assign(g.entity.item, g.original);
        changed({ record: false });
      }
      stage.draftRegion = null;
      stage.render();
      return;
    }
    if (g.kind === 'resize') {
      changed({ label: 'Ridimensiona animazione' });
      return;
    }
    if (g.kind === 'rectangle') {
      const points = stage.draftRegion?.points;
      if (
        points?.length === 4 &&
        Math.abs(points[2].x - points[0].x) * stage.image!.width >= 3 &&
        Math.abs(points[2].y - points[0].y) * stage.image!.height >= 3
      ) {
        if (areaTarget) finishTrapArea(points);
        else createRoom(points);
      } else {
        stage.draftRegion = null;
        stage.render();
      }
      return;
    }
    if (g.kind === 'pan' && !g.moved && g.entity && event.button === 2) {
      selectEntity(g.entity.kind, g.entity.item, false);
      editEntity(g.entity.kind, g.entity.item);
      return;
    }
    if (g.kind === 'drag') {
      if (g.moved) changed({ label: 'Sposta elemento' });
      return;
    }
    if (g.kind === 'measure' && tool === 'calibrate') {
      const pixels = Math.hypot(
        (g.last.x - g.start.x) * stage.image!.width,
        (g.last.y - g.start.y) * stage.image!.height,
      );
      if (pixels < 3) {
        toast('Traccia una linea lungo il lato di un quadretto.');
        return;
      }
      dialog(
        'Calibra la griglia',
        `<p class="dialog-copy">La linea tracciata misura ${pixels.toFixed(1)} pixel. Qual è la lunghezza reale di un quadretto?</p>${field('Metri per quadretto', 'meters', map().grid.meters, 'number', 'min="0.1" max="1000" step="0.1" required')}`,
        `${button('Annulla', 'close-modal')}<button class="button primary" type="submit">Calibra griglia</button>`,
      );
      $('#dialog-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget as HTMLFormElement);
        map().grid.pixels = pixels;
        map().grid.meters = Number(data.get('meters'));
        modal.close();
        stage.measure = null;
        setTool('ruler');
        changed({ sidebar: false });
      });
      return;
    }
    if (g.kind !== 'click' || g.moved) return;
    const p = g.start;
    const kinds: Partial<Record<Tool, EntityKind>> = {
      door: 'doors',
      creature: 'creatures',
      marker: 'markers',
      trap: 'markers',
      pin: 'pins',
      spell: 'spells',
    };
    const kind = kinds[tool];
    if (tool === 'spell') {
      const hit = stage.hit(p);
      if (hit?.kind === 'spells') {
        chooseEntity(hit.kind, hit.item);
        return;
      }
    }
    if (kind) editEntity(kind, undefined, p);
    else {
      selected = null;
      stage.selected = null;
      $('#entity-popover').hidden = true;
      setTool(tool);
      stage.render();
    }
  };
  stage.canvas.addEventListener('dblclick', (event) => {
    if ((tool === 'room-poly' || tool === 'trap') && !modal.open) finishPolygon();
    else if (tool === 'select' && !modal.open && !loading && stage.image) {
      const point = stage.point(event);
      const hit = stage.hit(point);
      if (hit) chooseEntity(hit.kind, hit.item);
      else {
        const room = [...map().rooms].reverse().find((room) => pointInRoom(point, room.points));
        if (room) roomDialog(room);
      }
    }
  });
  stage.canvas.addEventListener('pointerup', finishGesture);
  stage.canvas.addEventListener('pointercancel', finishGesture);
  stage.canvas.addEventListener('lostpointercapture', finishGesture);
  stage.canvas.addEventListener('pointerleave', () => {
    stage.cursor = null;
    stage.render();
  });
  stage.canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (!loading && stage.image) {
        stage.zoomAt(event, Math.exp(-event.deltaY * 0.0015));
        changed({ sidebar: false });
      }
    },
    { passive: false },
  );
  window.addEventListener('blur', () => {
    space = false;
  });
  document.addEventListener('keydown', (event) => {
    const editing =
      /INPUT|TEXTAREA|SELECT/.test((event.target as Element).tagName) ||
      (event.target as HTMLElement).isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save.flush().catch(report);
      return;
    }
    if (editing || loading || !stage.map) return;
    if (event.code === 'Space') {
      event.preventDefault();
      space = true;
    }
    if (event.key === 'Enter' && (tool === 'room-poly' || tool === 'trap') && !modal.open) {
      event.preventDefault();
      finishPolygon();
      return;
    }
    if (event.key === 'Backspace' && (tool === 'room-poly' || tool === 'trap') && !modal.open) {
      event.preventDefault();
      polygon.pop();
      stage.draftRegion = polygon.length ? { points: [...polygon] } : null;
      stage.render();
      return;
    }
    if (event.key === 'Escape') {
      if (stage.draftDoor || doorAlignment) {
        stage.draftDoor = null;
        doorAlignment = null;
        gesture = null;
        setTool('select');
      }
      if (areaTarget) {
        areaTarget = null;
        setTool('select');
      }
      polygon = [];
      stage.draftRegion = null;
      stage.measure = null;
      selected = null;
      stage.selected = null;
      $('#entity-popover').hidden = true;
      send('MEASURE', { measure: null });
      setTool(tool);
      stage.render();
    }
    if (modal.open) return;
    if (
      event.key === 'Enter' &&
      tool === 'select' &&
      selected &&
      !gesture &&
      event.target === stage.canvas
    ) {
      event.preventDefault();
      chooseEntity(selected.kind, selected.item);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      void stepHistory(event.shiftKey ? 'redo' : 'undo').catch(report);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      void stepHistory('redo').catch(report);
      return;
    }
    if (gesture || event.ctrlKey || event.metaKey || event.altKey) return;
    const next = tools.find((t) => t.key.toLowerCase() === event.key.toLowerCase());
    if (next) setTool(next.id);
    if (event.key.toLowerCase() === 'f') actions.fit();
  });
  document.addEventListener('keyup', (event) => {
    if (event.code === 'Space') space = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && campaign) void save.flush().catch(report);
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) {
      sync.close();
      stage.dispose();
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (save.saved < save.revision) {
      event.preventDefault();
    }
  });
  setInterval(() => {
    const connected = Date.now() - playerLastSeen < 5000;
    if (connected !== playerConnectionState) {
      playerConnectionState = connected;
      const label = connected ? 'Player collegato' : 'Player non collegato';
      $('#player-status').innerHTML =
        `<span class="status-dot ${connected ? '' : 'muted'}"></span>${label}`;
      $('#player-status').title = label;
    }
    if (navigator.onLine !== networkConnectionState) {
      networkConnectionState = navigator.onLine;
      $('#connection-status').textContent = navigator.onLine
        ? 'Pronto anche offline'
        : 'Offline · Il tavolo continua';
    }
  }, 2000);

  for (const action of ['save', 'player', 'curtain', 'media', 'import-maps', 'phase-toggle']) {
    document.querySelectorAll<HTMLButtonElement>(`[data-action="${action}"]`).forEach((node) => {
      node.disabled = true;
      node.dataset.needsMap = 'true';
    });
  }
  $('#save-status').textContent = 'Scegli una campagna';
  $('#contextbar').innerHTML =
    '<span class="context-hint">Il software qui. Le tue campagne, nei loro repository.</span>';
  try {
    const [cached, savedSource] = await Promise.all([
      cachedSession().catch(() => undefined),
      rememberedSource().catch(() => undefined),
    ]);
    source = savedSource;
    sourceLabel();
    if (cached) {
      session = cached;
      session.localId ||= uid();
      pendingHandle = session.handle || session.reconnectHandle || null;
      session.handle = null;
      session.campaign = reconcileCampaign(session.campaign, session.infos, session.campaign.name);
      campaign = session.campaign;
      await activate(campaign.activeMap);
      if (pendingHandle)
        toast(
          'Campagna ripristinata dal browser. Ricollega la cartella dal menu ⋯ per leggere lo stato su disco.',
        );
      save.dirty();
      await save.flush();
    }
  } catch (error) {
    report(error);
    $('#loading').hidden = false;
    $('#loading').textContent =
      'Impossibile caricare la campagna. Apri una cartella dal pulsante in alto.';
  }
  registerPWA();
}
