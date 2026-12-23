import type { CatalogPresentation } from './features/catalogs/catalog-card.ts';
import { catalogHandoutType } from './features/media/handout.ts';
import { mountCreationMenu, mountTopMenus } from './ui/creation-menu.ts';
import { beastEntry } from './features/catalogs/bestiary.ts';
import type { BeastTemplate } from './features/catalogs/bestiary.ts';
import { copyEntity, pasteEntity } from './shared/entity-clipboard.ts';
import type { EntityCopy } from './shared/entity-clipboard.ts';
import { bootAtlas } from './features/maps/atlas.ts';
import { createJournalDrawer } from './features/journal/journal-drawer.ts';
import type { JournalTarget } from './features/journal/journal-drawer.ts';
import {
  applyJournalPatch,
  entryFor,
  entityTitle,
  journalOwner,
  journalAssets,
  journalUsesAsset,
  newJournalEntry,
  validJournalEntry,
} from './features/journal/journal.ts';
import type { JournalPatch } from './domain/types.ts';
import { createDialog } from './ui/dialog.ts';
import { bootPlayer } from './features/player/player.ts';
import { openDoorEditor } from './features/maps/door-ui.ts';
import {
  attachedTrap,
  doorDiscovered,
  doorEnds,
  doorPaint,
  isDoor,
  spanGeometry,
  validDoorStyle,
} from './features/maps/doors.ts';
import { registerPWA } from './shared/pwa.ts';
import { campaignArchive } from './domain/campaign/campaign-archive.ts';
import { imageBlob } from './features/media/media-paths.ts';
import {
  defaultTrap,
  entityDefinitions,
  trapDetails,
  trapStatuses,
  validArea,
} from './features/maps/entities.ts';
import { markerEditorHTML, mountMarkerEditor } from './ui/marker-ui.ts';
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
  RecoverySnapshot,
  Session,
  Spell,
  Tool,
  AnimatedEffect,
  AreaGeometry,
} from './domain/types.ts';
import {
  clamp,
  clone,
  escapeHTML as e,
  activeSession,
  markdown,
  playerState,
  uid,
  reconcileCampaign,
} from './domain/model.ts';
import {
  cachedSession,
  localCampaigns,
  readLocalCampaign,
  download,
  loadFiles,
  readDirectory,
  removeMediaFile,
  removeCampaignFile,
  rememberedSource,
  rememberSource,
  SaveQueue,
} from './persistence/storage.ts';
import { Fog, loadImage, Stage } from './features/maps/renderer.ts';
import { openPlayer, TableSync } from './shared/sync.ts';
import {
  brushContext,
  icon,
  installButtonTooltips,
  masterShell,
  tools,
  onDialogLeave,
} from './ui/ui.ts';
import { demoSession, firstSession } from './domain/campaign/demo.ts';
import { discoverCampaigns, discoverImported } from './shared/library.ts';
import { History } from './features/maps/history.ts';
import { mapBrowserHTML, mountMapBrowser } from './features/maps/map-browser.ts';
import { gridSettings, physicalSettings } from './ui/settings.ts';
import {
  mediaFiles,
  mediaGalleryHTML,
  mountMediaGallery,
  validateMedia,
} from './features/media/media.ts';
import type { MediaMode } from './features/media/media.ts';
import { newCampaignWizard } from './domain/campaign/campaign-wizard.ts';
import { selectSession, upsertSession } from './domain/campaign/campaign-context.ts';
import { mapImportDialog } from './features/maps/map-import.ts';
import { getLanguage, installTranslations, tr } from './ui/i18n.ts';
import { manualContent } from './ui/manual.ts';
import { diagnoseWorld } from './domain/world/world-diagnostics.ts';
import { createWorldBridge } from './domain/world/world-bridge.ts';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const app = $('#app');
const modal = $<HTMLDialogElement>('#modal');
installTranslations();
installButtonTooltips();
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string, kind: 'info' | 'error' = 'info') {
  $('#toast').textContent = message;
  $('#toast').classList.toggle('error', kind === 'error');
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 5500);
}
function report(error: unknown) {
  console.error(error);
  toast(error instanceof Error ? error.message : 'Operazione non riuscita. Riprova.', 'error');
}
const dialog = createDialog(modal);
const button = (label: string, action: string, cls = '') =>
  `<button type="button" class="button ${cls}" data-action="${action}">${label}</button>`;
const field = (label: string, name: string, value: unknown, type = 'text', attrs = '') =>
  `<label class="form-field">${label}<input name="${name}" type="${type}" value="${e(value)}" ${attrs}></label>`;
const select = (label: string, name: string, options: [string, string][], value: string) =>
  `<label class="form-field">${label}<select name="${name}">${[...options]
    .sort((a, b) => a[1].localeCompare(b[1], 'it', { numeric: true, sensitivity: 'base' }))
    .map(
      ([id, title]) => `<option value="${id}" ${value === id ? 'selected' : ''}>${title}</option>`,
    )
    .join('')}</select></label>`;

if (new URLSearchParams(location.search).get('view') === 'atlas') {
  bootAtlas();
} else if (new URLSearchParams(location.search).get('view') === 'player') {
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
  const creationMenu = mountCreationMenu();
  mountTopMenus();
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
  let pendingRecovery: RecoverySnapshot | null = null;
  let campaign: Campaign = session.campaign;
  let source: DirectoryHandle | undefined;
  let libraryChoices: {
    name: string;
    path: string;
    handle?: DirectoryHandle;
    load: () => Promise<Session>;
  }[] = [];
  let tool: Tool = 'select';
  let fogMode: 'polygon' | 'brush' = 'brush';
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
  let requestedSessionId = '';
  let mediaMode: MediaMode = 'handouts';
  let effectSignature = '';
  let mapOptionsSignature = '';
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
  type BestiaryUI = Awaited<
    ReturnType<(typeof import('./features/catalogs/bestiary-ui.ts'))['createBestiary']>
  >;
  type SpellUI = Awaited<
    ReturnType<(typeof import('./features/catalogs/spell-catalog-ui.ts'))['createSpellCatalog']>
  >;
  type DeityUI = Awaited<
    ReturnType<(typeof import('./features/catalogs/deity-catalog-ui.ts'))['createDeityCatalog']>
  >;
  let bestiary: BestiaryUI | undefined;
  let spells: SpellUI | undefined;
  let deities: DeityUI | undefined;
  async function getBestiary() {
    if (!bestiary) {
      const { createBestiary } = await import('./features/catalogs/bestiary-ui.ts');
      bestiary = createBestiary({ ...catalogPresentation, report });
    }
    return bestiary;
  }
  async function getSpells() {
    if (!spells) {
      const { createSpellCatalog } = await import('./features/catalogs/spell-catalog-ui.ts');
      spells = createSpellCatalog(catalogPresentation);
    }
    return spells;
  }
  async function getDeities() {
    if (!deities) {
      const { createDeityCatalog } = await import('./features/catalogs/deity-catalog-ui.ts');
      deities = createDeityCatalog(catalogPresentation);
    }
    return deities;
  }
  const journal = createJournalDrawer($('.editor'), {
    campaign: () => campaign,
    files: () => session.files,
    index: () => {
      const rows: { key: string; target: JournalTarget }[] = Object.values(
        campaign.journal || {},
      ).map((entry) => ({ key: entry.id, target: { entry } }));
      for (const [mapId, scene] of Object.entries(campaign.maps))
        for (const kind of ['creatures', 'pins', 'markers'] as const)
          for (const item of scene[kind]) {
            if (item.journalId || (kind === 'markers' && (item as Marker).kind === 'trap'))
              continue;
            const key = `${mapId}:${kind}:${item.id}`;
            const entry = newJournalEntry(uid(), kind === 'pins' ? 'place' : 'npc', {
              kind,
              entity: item,
            });
            entry.name = entityTitle(campaign, kind, item);
            entry.description = item.notes;
            entry.location ||= scene.title;
            rows.push({ key, target: { entry, owner: { mapId, kind, id: item.id } } });
          }
      return rows;
    },
    commit: async (target, assets) => {
      if (!validJournalEntry(target.entry)) throw new Error('Scheda del taccuino non valida.');
      for (const path of [
        ...target.entry.materials,
        ...(target.entry.portrait ? [target.entry.portrait] : []),
      ])
        if (!assets.has(path) && !session.files.has(path))
          throw new Error('Materiale della scheda non trovato.');
      const owner = target.owner && (target.fresh || journalOwner(campaign, target.owner));
      if (target.owner && !owner) throw new Error('Il pin non è più disponibile.');
      const patch: JournalPatch = {
        entries: [
          {
            id: target.entry.id,
            before: campaign.journal?.[target.entry.id]
              ? clone(campaign.journal[target.entry.id])
              : undefined,
            after: clone(target.entry),
          },
        ],
        bindings: [],
      };
      if (target.owner && owner && owner.journalId !== target.entry.id)
        patch.bindings.push({ ...target.owner, before: owner.journalId, after: target.entry.id });
      if (target.fresh && target.owner) {
        const scene = campaign.maps[target.owner.mapId];
        if (target.owner.kind === 'creatures') {
          const c = target.fresh as Creature;
          Object.assign(c, target.entry.stats || {});
          c.name = target.entry.name;
          c.notes = target.entry.description;
        }
        if (target.owner.kind === 'pins') {
          const p = target.fresh as Pin;
          p.title = target.entry.name;
          p.notes = target.entry.description;
        }
        (scene[target.owner.kind] as AnyEntity[]).push(target.fresh);
      }
      if (owner) {
        owner.journalId = target.entry.id;
        if (target.owner?.mapId === campaign.activeMap) {
          if (target.owner.kind === 'creatures')
            Object.assign(owner, {
              name: target.entry.name,
              notes: target.entry.description,
              ...target.entry.stats,
            });
          if (target.owner.kind === 'pins')
            Object.assign(owner, { title: target.entry.name, notes: target.entry.description });
          if (target.owner.kind === 'markers' && (owner as Marker).kind !== 'trap')
            Object.assign(owner, { name: target.entry.name, notes: target.entry.description });
        }
      }
      (campaign.journal ||= {})[target.entry.id] = clone(target.entry);
      campaign.version = 2;
      for (const [path, blob] of assets) {
        session.files.set(path, blob);
        (session.pendingAssets ||= new Map()).set(path, blob);
      }
      patch.entries = patch.entries.filter(
        (change) => JSON.stringify(change.before) !== JSON.stringify(change.after),
      );
      history().record(map(), {
        label: 'Modifica scheda',
        journal: patch.entries.length || patch.bindings.length ? patch : undefined,
      });
      selected = null;
      stage.selected = null;
      if (target.fresh) setTool('select');
      changed({ record: false });
      void save.flush().catch(report);
    },
    remove: (owner) => {
      const scene = campaign.maps[owner.mapId];
      if (owner.mapId !== campaign.activeMap) {
        toast('Apri la mappa del pin per rimuoverlo.');
        return;
      }
      (scene[owner.kind] as AnyEntity[]) = scene[owner.kind].filter((item) => item.id !== owner.id);
      selected = null;
      stage.selected = null;
      changed({ label: 'Rimuovi pin dalla mappa' });
    },
    deleteEntry: (id) => {
      const entry = campaign.journal?.[id];
      if (!entry) return;
      const patch: JournalPatch = { entries: [{ id, before: clone(entry) }], bindings: [] };
      for (const value of Object.values(campaign.journal || {}))
        if (value.id !== id && value.links.some((l) => l.id === id)) {
          const before = clone(value);
          value.links = value.links.filter((l) => l.id !== id);
          patch.entries.push({ id: value.id, before, after: clone(value) });
        }
      for (const [mapId, scene] of Object.entries(campaign.maps))
        for (const kind of ['creatures', 'pins', 'markers', 'doors', 'effects', 'spells'] as const)
          for (const item of scene[kind])
            if (item.journalId === id) {
              patch.bindings.push({ mapId, kind, id: item.id, before: id });
              delete item.journalId;
            }
      delete campaign.journal![id];
      history().record(map(), { label: 'Elimina scheda', journal: patch });
      changed({ record: false });
    },
    present: presentImage,
    sceneNotes: () => setTab('notes'),
    dmDiary: openDmJournal,
    chooseItem: (pick) => getBestiary().then((ui) => ui.openItems(pick)),
    bestiary: () => {
      void getBestiary()
        .then((ui) => ui.open())
        .catch(report);
    },
    report,
  });
  let monsterTemplate: BeastTemplate | null | undefined;
  let clipboard: EntityCopy | null = null;
  const catalogPresentation: CatalogPresentation = {
    present: (card) => {
      showHandout({
        path: '',
        blob: new Blob([JSON.stringify(card)], { type: catalogHandoutType }),
        title: card.title,
      });
    },
    stop: stopHandout,
    isPresenting: () => presentedHandout?.blob.type === catalogHandoutType,
  };
  function chooseMonster() {
    creationMenu.close();
    void journal
      .guard(async () => {
        await journal.close();
        const ui = await getBestiary();
        await ui.open((template) => {
          monsterTemplate = template;
          setTool('monster');
          stage.canvas.focus();
          toast('Clicca sulla mappa per piazzare il mostro.');
        });
      })
      .catch(report);
  }
  function activateTool(next: Tool) {
    if (next === 'monster') chooseMonster();
    else setTool(next);
  }
  async function placeMonster(template: BeastTemplate | null, point: Point) {
    if (template) {
      campaign.database ||= { version: 1, collections: [], creatures: {} };
      const collection = template.collection;
      if (collection && !campaign.database.collections.some((item) => item.id === collection.id))
        campaign.database.collections.push(structuredClone(collection));
      campaign.database.creatures[template.id] = structuredClone(template);
    }
    const entry = template
      ? beastEntry(template, uid(), getLanguage())
      : newJournalEntry(uid(), 'monster');
    const item: Creature = {
      id: uid(),
      ...point,
      name: entry.name,
      ac: entry.stats!.ac,
      hp: entry.stats!.hp,
      maxHp: entry.stats!.maxHp,
      loot: '',
      notes: entry.description,
      visible: false,
      defeated: false,
    };
    const assets = new Map<string, Blob>();
    if (template?.portrait) {
      const blob = await (await fetch(template.portrait)).blob();
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `handouts/${uid()}.${ext}`;
      entry.portrait = path;
      assets.set(path, blob);
    }
    await journal.open(
      { entry, owner: { mapId: campaign.activeMap, kind: 'creatures', id: item.id }, fresh: item },
      assets,
    );
  }
  function openJournal(kind: EntityKind, item: AnyEntity, fresh = false) {
    const owner = { mapId: campaign.activeMap, kind, id: item.id };
    $('#entity-popover').hidden = true;
    return journal
      .open(() => ({
        entry:
          entryFor(campaign, item) ||
          newJournalEntry(
            uid(),
            kind === 'creatures' ? 'npc' : kind === 'pins' ? 'place' : 'item',
            {
              kind,
              entity: item,
            },
          ),
        owner,
        ...(fresh ? { fresh: item } : {}),
      }))
      .catch(report);
  }
  function hasJournalCard(kind: EntityKind, item: AnyEntity) {
    return (
      kind === 'creatures' ||
      kind === 'pins' ||
      (kind === 'markers' && (item as Marker).kind !== 'trap')
    );
  }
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
  const worldBridge = createWorldBridge({
    getCampaign: () => campaign,
    confirmApply: (message) => window.confirm(message),
    onApplied: async (updated) => {
      campaign = updated;
      session.campaign = updated;
      stage.journal = updated.journal || {};
      renderHeader();
      renderSidebar();
      stage.render();
      save.dirty();
      await save.flush();
      toast('Modifiche dell’assistente AI applicate e salvate.');
    },
    report,
  });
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
      local: 'Backup locale del browser',
      error: 'Salvataggio non riuscito',
    };
    node.innerHTML = `${icon(status === 'disk' || status === 'local' ? 'check' : status === 'error' ? 'marker' : 'save')} ${labels[status]}`;
    node.title =
      error instanceof Error
        ? error.message
        : status === 'local'
          ? 'Il lavoro è protetto nel browser, ma la fonte autorevole resta una cartella su disco. Collega la cartella o esporta la campagna.'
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
    stage.journal = campaign.journal || {};
    stage.setEffectAssets(effectImages(false));
    stage.render();
    if (sidebar) renderSidebar();
    const signature = publicAssetSignature();
    if (signature !== effectSignature) {
      effectSignature = signature;
      sync.send('EFFECTS', {
        state: playerState(campaign),
        images: effectImages(true),
      });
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
    effectSignature = publicAssetSignature();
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
      stage.journal = campaign.journal || {};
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
    const world = campaign.world;
    const sessionTitle = activeSession(campaign)?.title;
    $('#source-label').textContent = world
      ? [world.name, world.areaName, sessionTitle].filter(Boolean).join(' · ')
      : 'IL TAVOLO DEL MASTER';
    $('#demo-badge').hidden = !session.demo;
    $('#handout-status').hidden = !presentedHandout;
    const cardPresented = presentedHandout?.blob.type === catalogHandoutType;
    $('#handout-kind').textContent = tr(
      cardPresented ? 'Scheda ai giocatori' : 'Immagine ai giocatori',
    );
    $('#handout-dismiss-label').textContent = tr(
      cardPresented ? 'Chiudi scheda sulla TV' : 'Chiudi immagine',
    );
    $('#handout-title').textContent = presentedHandout?.title || '';
    $('#handout-title').title = presentedHandout?.title || '';
    const options = session.infos
      .map((info) => ({
        id: info.id,
        title: campaign.maps[info.id].title,
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'it', { numeric: true, sensitivity: 'base' }));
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
  function openDmJournal() {
    dialog(
      'Diario del DM',
      `<p class="dialog-copy">Annotazioni private della campagna, indipendenti dalle note delle singole mappe.</p><label class="journal-field"><span>Diario del DM</span><textarea id="dm-journal" rows="18" maxlength="200000" placeholder="Scrivi qui il contesto, le decisioni e gli appunti della campagna…">${e(campaign.dmJournal || '')}</textarea></label>`,
      `${button('Annulla', 'close-modal')}${button('Salva diario', 'save-dm-journal', 'primary')}`,
      true,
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
              `<button class="pin-card" data-entity="pins" data-id="${e(pin.id)}"><span class="pin-number">${pin.number}</span><span><strong>${e(entityTitle(campaign, 'pins', pin) || `Punto ${pin.number}`)}</strong><p>${e((entryFor(campaign, pin)?.description || pin.notes).slice(0, 110))}</p></span>${icon('chevron')}</button>`,
          )
          .join('')
      : '<p class="empty-state">Piazza un pin per collegare un luogo ai tuoi appunti.</p>';
    const groups = [
      { kind: 'doors' as const, ...entityDefinitions.doors, items: scene.doors },
      {
        kind: 'creatures' as const,
        ...entityDefinitions.creatures,
        label: 'NPC',
        glyph: 'npc',
        items: scene.creatures.filter((c) => entryFor(campaign, c)?.kind !== 'monster'),
      },
      {
        kind: 'creatures' as const,
        ...entityDefinitions.creatures,
        label: 'Mostri',
        items: scene.creatures.filter((c) => entryFor(campaign, c)?.kind === 'monster'),
      },
      { kind: 'markers' as const, ...entityDefinitions.markers, items: scene.markers },
      { kind: 'spells' as const, label: 'Aree incantesimo', glyph: 'spell', items: scene.spells },
    ];
    $('#entity-count').textContent = String(
      groups.reduce((sum, group) => sum + group.items.length, 0) + scene.effects.length,
    );
    const publicPins = new Set(playerState(campaign).creatures.map((c) => c.id));
    $('#entity-list').innerHTML = groups
      .map(
        (group) =>
          `<h3 class="entity-section-title">${icon(group.glyph)}${group.label} <span>(${group.items.length})</span></h3>${
            group.items
              .map((entity) => {
                const item = entity;
                const door = group.kind === 'doors' ? (entity as Door) : null;
                const creature =
                  group.kind === 'creatures'
                    ? { ...(entity as Creature), ...entryFor(campaign, entity)?.stats }
                    : null;
                const publicPin = publicPins.has(item.id);
                const character =
                  group.kind === 'creatures' ||
                  (group.kind === 'markers' && (item as Marker).kind === 'npc');
                const rowGlyph = character
                  ? entryFor(campaign, item)?.attitude === 'hostile'
                    ? 'creature'
                    : 'npc'
                  : group.glyph;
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
                    ? `${creature.defeated ? 'Bottino' : `CA ${creature.ac} · ${creature.hp}/${creature.maxHp} PF`} · ${publicPin ? 'Pin sotto la nebbia' : 'Solo Master'}`
                    : trap
                      ? `<span>Trappola</span> · <span>${trapStatuses[trap.status].label}</span> · <span>${trap.showPlayers ? 'Condivisa' : 'Solo Master'}</span>`
                      : 'Solo Master';
                return `<div class="entity-row">${icon(rowGlyph)}<button class="entity-select" data-entity="${group.kind}" data-id="${e(item.id)}"><span>${e(entityTitle(campaign, group.kind, item))}<small>${detail}</small></span></button>${group.kind === 'doors' ? `<button class="icon-button" data-toggle="doors" data-id="${e(item.id)}" title="Apri / chiudi porta" aria-label="${secret ? 'Rivela' : 'Apri o chiudi'} ${e(entityTitle(campaign, group.kind, item))}">${icon(secret ? 'eyeoff' : 'eye')}</button>` : `<span class="master-only-mark" title="${publicPin ? 'Pin sotto la nebbia' : 'Solo Master'}">${icon(publicPin ? 'eye' : 'lock')}</span>`}</div>`;
              })
              .join('') ||
            '<p class="empty-state">Nessun elemento. Usa gli strumenti sulla mappa.</p>'
          }`,
      )
      .join('');
    if (scene.effects.length)
      $('#entity-list').innerHTML +=
        `<h3 class="entity-section-title">${icon('flame')} Animazioni (${scene.effects.length})</h3>${scene.effects.map((effect) => `<div class="entity-row">${icon('flame')}<button class="entity-select" data-entity="effects" data-id="${e(effect.id)}"><span>${e(effect.name)}<small>${effect.visible ? 'Sotto la nebbia' : 'Solo Master'}</small></span></button></div>`).join('')}`;
  }
  function setTab(tab: string) {
    for (const name of ['notes', 'entities']) {
      $(`#tab-${name}`).setAttribute('aria-selected', String(name === tab));
      $(`#${name}-panel`).hidden = name !== tab;
    }
    $('.editor').classList.remove('sidebar-hidden');
  }
  function setTool(next: Tool) {
    const fromMenu = creationMenu.close();
    creationMenu.update(next);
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
        : tool === 'monster'
          ? `<span class="context-hint" data-user-text>${e(monsterTemplate?.name || tr(monsterTemplate === null ? 'Creatura personalizzata' : 'Scegli un mostro dal database'))}</span>${button('Scegli mostro', 'choose-monster')} `
          : brushContext(tool, brushSize, brushShape, fogMode);
    stage.canvas.style.cursor =
      tool === 'select'
        ? 'default'
        : (tool === 'reveal' || tool === 'cover') && fogMode === 'brush'
          ? 'none'
          : 'crosshair';
    stage.render();
    if (fromMenu && !journal.isOpen) stage.canvas.focus();
  }

  function selectEntity(kind: EntityKind, item: AnyEntity, actions = true) {
    selected = { kind, item };
    stage.selected = item.id;
    $('#entity-popover').hidden = true;
    const visibleToPlayers =
      (kind === 'creatures' || kind === 'effects' || kind === 'markers') &&
      (kind === 'markers' && (item as Marker).kind === 'trap'
        ? !!(item as Marker).details?.showPlayers
        : !!(item as Creature | AnimatedEffect | Marker).visible);
    if (tool === 'select')
      $('#contextbar').innerHTML = actions
        ? `<span class="context-hint">Trascina per spostare. Usa le maniglie per ridimensionare. Doppio clic o Invio per modificare.</span>${visibleToPlayers ? '<span class="visibility-chip public">Condiviso</span>' : '<span class="visibility-chip">Solo Master</span>'}${button('Modifica', 'edit-selected')}${kind === 'markers' && (item as Marker).kind === 'trap' ? `${button('Ridisegna area', 'trap-area')}${(item as Marker).details && trapDetails(item as Marker).area ? button('Rimuovi area', 'trap-area-remove') : ''}` : ''}${kind === 'spells' || (kind === 'markers' && (item as Marker).kind === 'trap') ? '' : button('Scheda e materiali', 'journal-selected')}${button('Elimina (Canc)', 'delete-selected', 'danger')}`
        : brushContext(tool, brushSize, brushShape, fogMode);
    stage.render();
  }
  modal.addEventListener('close', () => {
    if (!modal.open && !journal.isOpen && selected && tool === 'select')
      selectEntity(selected.kind, selected.item);
  });
  function chooseEntity(kind: EntityKind, item: AnyEntity) {
    selectEntity(kind, item, false);
    if (kind === 'effects') editEffect(item as AnimatedEffect);
    else if (hasJournalCard(kind, item)) void openJournal(kind, item);
    else if (kind === 'doors') doorDialog(item as Door);
    else editEntity(kind, item);
    if (tool === 'select' && !$('#entity-popover').hidden)
      $('#contextbar').innerHTML =
        '<span class="context-hint">Scheda aperta: chiudila per spostare gli oggetti sulla mappa.</span>';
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
    setTool('area-poly');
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
    selectEntity('markers', marker);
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
          setTool('area-poly');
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
    if (
      kind === 'creatures' ||
      kind === 'pins' ||
      (kind === 'markers' && existing && (existing as Marker).kind !== 'trap')
    ) {
      const item =
        existing ||
        (kind === 'creatures'
          ? {
              id: uid(),
              ...point!,
              name: '',
              ac: 12,
              hp: 20,
              maxHp: 20,
              loot: '',
              notes: '',
              visible: false,
              defeated: false,
            }
          : {
              id: uid(),
              ...point!,
              number: Math.max(0, ...map().pins.map((p) => p.number)) + 1,
              title: '',
              notes: '',
            });
      openJournal(kind, item as AnyEntity, fresh);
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
    if (kind === 'markers') {
      const m = item as Marker;
      title = !fresh ? 'Modifica segnalino' : 'Un dettaglio sulla mappa';
      content = markerEditorHTML(m);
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
      if (kind === 'markers') {
        Object.assign(item, {
          name: text('name'),
          kind: text('kind'),
          notes: text('notes'),
          visible: false,
        });
        (item as Marker).details = readMarkerDetails!();
      }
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
      if (kind === 'markers' && (item as Marker).kind === 'trap') selectEntity(kind, item);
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
    if (!session.handle && source) session.handle = source;
    saveStatus(session.handle ? 'disk' : 'local');
    if (next.recoveredFromBackup)
      toast(
        'Campagna recuperata dal backup. Il prossimo salvataggio sostituirà il file danneggiato.',
      );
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
        save.dirty();
        await save.flush().catch((error) => {
          failed = true;
          report(error);
        });
        if (failed)
          toast(
            'Campagna creata nella copia locale. Premi Salva ora per riprovare il salvataggio su disco.',
          );
        else
          toast(
            next.handle
              ? 'Campagna creata e salvata su disco.'
              : 'Campagna creata come backup locale del browser. Puoi esportarla come ZIP.',
          );
      },
    });
  }
  async function recoverPendingChanges() {
    if (!pendingRecovery || !session.handle)
      throw new Error('Apri prima la cartella della campagna.');
    if (pendingRecovery.campaign.name !== campaign.name)
      throw new Error('Il backup locale appartiene a un’altra campagna.');
    const recovered = reconcileCampaign(
      clone(pendingRecovery.campaign),
      session.infos,
      session.handle.name,
    );
    session.campaign = recovered;
    campaign = recovered;
    for (const [path, blob] of pendingRecovery.pendingAssets) {
      session.files.set(path, blob);
      (session.pendingAssets ||= new Map()).set(path, blob);
    }
    for (const [id, blob] of pendingRecovery.pendingFogs) {
      session.fogs.set(id, blob);
      if (campaign.maps[id]) campaign.maps[id].fogInitialized = true;
    }
    pendingRecovery = null;
    await activate(campaign.activeMap);
    save.dirty();
    await save.flush();
    modal.close();
    toast('Modifiche locali ripristinate e salvate su disco.');
  }
  async function browseLocalCampaigns() {
    await save.flush();
    const entries = await localCampaigns();
    dialog(
      'Campagne nel browser',
      entries.length
        ? `<div class="library-list">${entries.map((entry) => `<button type="button" class="library-choice" data-local-campaign="${e(entry.id)}">${icon('folder')}<span><strong data-user-text>${e(entry.name)}</strong><small data-i18n>Backup locale del browser</small></span></button>`).join('')}</div>`
        : '<p class="empty-state">Nessun backup di campagna nel browser.</p>',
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
      handle: folder.handle,
      load: () => readDirectory(folder.handle),
    }));
    await chooseLibrary();
  }
  async function chooseLibrary() {
    if (!libraryChoices.length)
      throw new Error(
        'Nessuna campagna o area trovata. Cerca immagini nella root o in maps/, fino a quattro livelli di sottocartelle.',
      );
    dialog(
      'Scegli la campagna da aprire',
      `<p class="source-description">Questa è la cartella sorgente ricordata: <strong ${source ? 'data-user-text' : 'data-i18n'}>${e(source?.name || 'Cartella importata')}</strong>. Seleziona esplicitamente la campagna da caricare.</p><div class="library-list">${libraryChoices.map((choice, index) => `<button type="button" class="library-choice" data-library-index="${index}">${icon('folder')}<span><strong>${e(choice.name)}</strong><small ${choice.path ? 'data-user-text' : 'data-i18n'}>${e(choice.path || 'Cartella principale')}</small></span>${icon('chevron')}</button>`).join('')}</div>`,
      `${button('Cambia cartella sorgente', 'pick-source')}${button('Chiudi', 'close-modal')}`,
    );
  }
  async function loadChoice(index: number) {
    const choice = libraryChoices[index];
    if (!choice) return;
    await save.flush();
    const next = await choice.load();
    // Keep the writable directory selected by the native library picker. A
    // loader may return a session without the handle when it falls back to
    // imported files, but a native choice is authoritative on disk.
    next.handle ||= choice.handle || null;
    await switchSession(next);
    pendingHandle = null;
    sourceLabel();
    saveStatus('disk');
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
    if (journal.isOpen && !(await journal.close())) return;
    if (areaTarget) setTool('select');
    clearPolygon();
    loading = true;
    renderHistory();
    try {
      await history().step(direction, async (state, fog, patch) => {
        if (patch) applyJournalPatch(campaign, patch, direction, campaign.activeMap);
        if (fog) {
          await currentRuntime.fog.restore(fog);
          currentRuntime.fogVersion++;
          send('FOG_RESTORE', { fog });
        }
        Object.assign(map(), state);
        stage.image = currentRuntime.images[map().phase];
        selected = null;
        stage.selected = null;
        $('#entity-popover').hidden = true;
        renderHeader();
        changed({ record: false });
        journal.refresh();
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
  function publicAssetSignature() {
    return JSON.stringify(
      map()
        .effects.filter((e) => e.visible)
        .map((e) => [e.id, e.file]),
    );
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
  function editEffect(effect: AnimatedEffect) {
    selected = { kind: 'effects', item: effect };
    dialog(
      'Modifica animazione',
      `${field('Nome riservato al Master', 'name', effect.name, 'text', 'required maxlength="100"')}${field('Larghezza (% della mappa)', 'width', effect.width * 100, 'number', 'min="0.5" max="200" step="any" required')}${field('Rotazione (gradi)', 'rotation', effect.rotation, 'number', 'min="-360" max="360" step="any" required')}${field('Opacità (%)', 'opacity', effect.opacity * 100, 'number', 'min="0" max="100" step="any" required')}<label class="form-field checkbox"><input type="checkbox" name="visible" ${effect.visible ? 'checked' : ''}>Visibile ai giocatori nelle zone esplorate</label>`,
      `${button('Elimina', 'delete-selected', 'danger')}${button('Annulla', 'close-modal')}<button type="submit" class="button primary">Salva animazione</button>`,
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
  async function presentImage(path: string, prepared?: Blob) {
    const blob = prepared || session.files.get(path);
    if (!blob) throw new Error('Immagine non trovata.');
    await validateMedia(blob, path, 'handouts');
    showHandout({
      path,
      blob: blob.slice(0, blob.size, blob.type),
      title: mediaFiles(new Map([[path, blob]]), 'handouts')[0].title,
    });
    toast('Immagine mostrata sulla TV. Torna alla mappa quando vuoi.');
  }
  function showHandout(handout: NonNullable<typeof presentedHandout>) {
    presentedHandout = handout;
    campaign.curtain = false;
    save.dirty();
    renderHeader();
    sync.send('HANDOUT', { blob: handout.blob, state: playerState(campaign) });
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
      journalUsesAsset(campaign, path) ||
      [...histories.values()].some((h) => h.usesAsset(path))
    ) {
      toast(
        'Il file è usato su una mappa, in una scheda o nella cronologia. Scollegalo e riapri la campagna prima di eliminarlo.',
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
          if (/\.pdf$/i.test(path)) campaign.version = 2;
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
  async function deleteMap(id: string) {
    const mapToDelete = campaign.maps[id];
    if (!mapToDelete) return;
    if (Object.keys(campaign.maps).length <= 1) {
      toast('Non puoi eliminare l’unica mappa della campagna.');
      return;
    }
    if (
      !window.confirm(
        `Eliminare la mappa «${mapToDelete.title}»? L’operazione non si può annullare.`,
      )
    )
      return;
    if (pendingHandle) {
      toast('Ricollega la cartella campagna prima di eliminare una mappa.');
      return;
    }
    await save.flush();
    const usedSources = new Set(
      Object.entries(campaign.maps)
        .filter(([otherId]) => otherId !== id)
        .flatMap(([, other]) => Object.values(other.sources).filter(Boolean)),
    );
    const files = [...new Set([...Object.values(mapToDelete.sources), mapToDelete.fogFile])];
    if (session.handle)
      for (const path of files)
        if (path && !usedSources.has(path)) await removeCampaignFile(session.handle, path);
    for (const path of files) {
      if (path && !usedSources.has(path)) {
        session.files.delete(path);
        session.pendingAssets?.delete(path);
        save.writtenAssets.delete(path);
      }
    }
    session.fogs.delete(id);
    save.writtenFogs.delete(id);
    delete campaign.maps[id];
    session.infos = session.infos.filter((info) => info.id !== id);
    histories.delete(id);
    runtimes.delete(id);
    if (campaign.activeMap === id) await activate(session.infos[0].id);
    changed({ record: false });
    await save.flush();
    toast('Mappa eliminata.');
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
        if (
          !(await journal.guard(async () => {
            await journal.close();
            await activate(id);
          }))
        )
          return;
        changed();
      },
      report,
    );
  }
  function drawingPolygon() {
    return (
      tool === 'area-poly' ||
      tool === 'trap' ||
      ((tool === 'reveal' || tool === 'cover') && fogMode === 'polygon')
    );
  }
  function clearPolygon() {
    polygon = [];
    stage.draftRegion = null;
    stage.render();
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
    } else if (tool === 'reveal' || tool === 'cover') {
      const points = [...polygon];
      if (!validArea({ shape: 'polygon', points })) {
        toast('Disegna un’area con dimensioni valide.');
        return;
      }
      const covered = tool === 'cover';
      const before = currentRuntime.fog.blob();
      currentRuntime.fog.region(points, covered);
      clearPolygon();
      recordFog(before, covered ? 'Copri nebbia' : 'Rivela nebbia');
      send('FOG_REGION', { points, covered });
      changed({ fog: true, record: false });
    }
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
        `${button('Nuova campagna', 'new-campaign', 'primary')}${button('Prima sessione guidata', 'guided-demo')}${button('Campagne nel browser', 'local-campaigns')}${button('Cambia cartella sorgente', 'pick-source')}`,
      );
      return;
    }
    dialog(
      'La tua campagna, sempre tua',
      `<div class="menu-choices">${button(`${icon('plus')} Nuova campagna`, 'new-campaign')}${button(`${icon('sparkle')} Prima sessione guidata`, 'guided-demo')}${button(`${icon('folder')} Campagne nel browser`, 'local-campaigns')}${button(`${icon('folder')} Cambia cartella sorgente`, 'pick-source')}${source ? button(`${icon('folder')} Campagne nella sorgente`, 'library') : ''}${pendingRecovery && session.handle && pendingRecovery.campaign.name === campaign.name ? button(`${icon('save')} Ripristina modifiche locali`, 'recover') : ''}${button(`${icon('book')} Mondo, campagna e sessione`, 'context')}${button(`${icon('download')} Esporta campagna completa (.zip)`, 'export')}${button(`${icon('download')} Esporta solo metadati (.json)`, 'export-json')}${button(`${icon('book')} Diagnostica mondo`, 'world-diagnostics')}${button(`${icon('grid')} Regola griglia`, 'grid-settings')}${button(`${icon('ruler')} Scala fisica TV`, 'table-settings')}${button(`${icon('grid')} Calibra griglia della mappa`, 'calibrate')}${button(`${icon('grid')} ${map().grid.visible ? 'Nascondi' : 'Mostra'} griglia`, 'grid')}${pendingHandle ? button(`${icon('folder')} Ricollega cartella campagna`, 'reconnect') : ''}${button(`${icon('map')} Riapri campagna dimostrativa`, 'demo')}</div><p class="file-warning">${session.handle ? 'Accesso diretto alla cartella attivo: il disco è la fonte autorevole. I salvataggi sono pronti per Git quando compare «Salvato su disco».' : 'Stai lavorando su un backup locale del browser, non sulla fonte autorevole. Collega una cartella su disco oppure esporta la campagna.'}</p>`,
      button('Chiudi', 'close-modal'),
    );
  }

  function contextDialog() {
    const world = campaign.world;
    const sessionContext = activeSession(campaign);
    const sessions = campaign.sessions || (sessionContext ? [sessionContext] : []);
    const sessionList = sessions.length
      ? `<div class="session-list"><strong>Sessioni della campagna</strong>${sessions
          .map(
            (item) =>
              `<button type="button" class="session-list-item ${item.id === sessionContext?.id ? 'active' : ''}" data-action="select-session" data-session-id="${e(item.id)}"><span>${e(item.number ? `Sessione ${item.number}` : item.title)}</span><small>${e(item.title)}</small></button>`,
          )
          .join('')}</div>`
      : '<p class="empty-state">Nessuna sessione registrata.</p>';
    dialog(
      'Mondo, campagna e sessione',
      `<p class="dialog-copy">Le mappe appartengono al mondo. La campagna e le sue sessioni descrivono il contesto narrativo e operativo.</p><div class="journal-grid"><label class="journal-field"><span>Mondo</span><input id="context-world-name" value="${e(world?.name || '')}" maxlength="200" placeholder="Forgotten Realms"></label><label class="journal-field"><span>Identificativo mondo</span><input id="context-world-id" value="${e(world?.id || '')}" maxlength="200" placeholder="forgotten-realms"></label><label class="journal-field"><span>Area</span><input id="context-area-name" value="${e(world?.areaName || '')}" maxlength="200" placeholder="Daggerford"></label><label class="journal-field"><span>Identificativo area</span><input id="context-area-id" value="${e(world?.areaId || '')}" maxlength="200" placeholder="daggerford"></label></div><div class="journal-grid"><label class="journal-field"><span>Campagna</span><input id="context-campaign-name" value="${e(campaign.name)}" maxlength="200" required></label><label class="journal-field"><span>Identificativo campagna</span><input id="context-campaign-id" value="${e(
        campaign.campaignWorld?.worldId === world?.id
          ? campaign.name
              .toLocaleLowerCase('it')
              .replace(/[^\\p{L}\\p{N}]+/gu, '-')
              .replace(/^-|-$/g, '')
          : '',
      )}" maxlength="200" placeholder="il-coro-del-silenzio"></label></div>${sessionList}<div class="journal-grid"><label class="journal-field"><span>Titolo sessione attiva</span><input id="context-session-title" value="${e(sessionContext?.title || '')}" maxlength="200" placeholder="La strada per il cimitero"></label><label class="journal-field"><span>Numero sessione</span><input id="context-session-number" type="number" min="1" max="9999" value="${sessionContext?.number ?? ''}"></label><label class="journal-field"><span>Data</span><input id="context-session-date" type="date" value="${e(sessionContext?.date || '')}"></label><label class="journal-field"><span>Luogo corrente</span><input id="context-session-place" value="${e(sessionContext?.placeId || '')}" maxlength="200" placeholder="daggerford:cimitero"></label></div><label class="journal-field"><span>Appunti del DM</span><textarea id="context-session-notes" rows="6" maxlength="50000" placeholder="Cosa è successo in questa sessione?">${e(sessionContext?.notes || '')}</textarea></label>`,
      `${button('Nuova sessione', 'new-session')}${button('Chiudi', 'close-modal')}${button('Salva sessione', 'save-context', 'primary')}`,
    );
  }

  function newSessionDialog() {
    const nextNumber =
      Math.max(0, ...(campaign.sessions || []).map((item) => item.number || 0)) + 1;
    dialog(
      'Nuova sessione',
      `<p class="dialog-copy">La sessione resta collegata a questa campagna e può essere riaperta in seguito. Il mondo e le mappe rimangono condivisi.</p><div class="journal-grid"><label class="journal-field"><span>Titolo</span><input id="new-session-title" maxlength="200" required placeholder="Es. Il viaggio verso Daggerford"></label><label class="journal-field"><span>Numero</span><input id="new-session-number" type="number" min="1" max="9999" value="${nextNumber}"></label><label class="journal-field"><span>Data</span><input id="new-session-date" type="date"></label><label class="journal-field"><span>Luogo</span><input id="new-session-place" maxlength="200" placeholder="daggerford:cimitero"></label></div><label class="journal-field"><span>Appunti del DM</span><textarea id="new-session-notes" rows="8" maxlength="50000" placeholder="Annotazioni iniziali della sessione"></textarea></label>`,
      `${button('Annulla', 'close-modal')}${button('Crea sessione', 'create-session', 'primary')}`,
    );
  }

  const actions: Record<string, () => void | Promise<void>> = {
    open: openCampaign,
    'new-campaign': createCampaign,
    recover: recoverPendingChanges,
    'local-campaigns': browseLocalCampaigns,
    media: () => browseMedia(),
    'media-import': () => {
      const input = $<HTMLInputElement>('#media-input');
      input.accept =
        mediaMode === 'effects' ? '.svg,image/svg+xml' : '.png,.jpg,.jpeg,.webp,.avif,.svg,.pdf';
      input.click();
    },
    'stop-handout': stopHandout,
    journal: async () => {
      await journal.openIndex();
    },
    'world-diagnostics': () => {
      const diagnostics = diagnoseWorld(campaign);
      dialog(
        'Diagnostica mondo',
        diagnostics.length
          ? `<p class="dialog-copy">Sono stati trovati ${diagnostics.length} elementi da verificare.</p><ul class="dialog-list">${diagnostics.map((item) => `<li><strong>${e(item.severity === 'warning' ? 'Verifica' : 'Informazione')}</strong> ${e(item.message)}</li>`).join('')}</ul>`
          : '<p class="dialog-copy">Il mondo non presenta incoerenze rilevabili.</p>',
        button('Chiudi', 'close-modal', 'primary'),
      );
    },
    context: contextDialog,
    'new-session': newSessionDialog,
    'select-session': () => {
      const selectedSession = (campaign.sessions || []).find(
        (item) => item.id === requestedSessionId,
      );
      if (!selectedSession) return;
      selectSession(campaign, selectedSession.id);
      save.dirty();
      renderHeader();
      contextDialog();
    },
    'create-session': () => {
      const read = (id: string) => $<HTMLInputElement | HTMLTextAreaElement>(id).value.trim();
      const title = $<HTMLInputElement>('#new-session-title').value.trim();
      if (!title) throw new Error('Inserisci il titolo della sessione.');
      const number = Number($<HTMLInputElement>('#new-session-number').value);
      const created = {
        id: uid(),
        title,
        ...(Number.isInteger(number) && number > 0 ? { number } : {}),
        ...(read('#new-session-date') ? { date: read('#new-session-date') } : {}),
        ...(read('#new-session-place') ? { placeId: read('#new-session-place') } : {}),
        ...(read('#new-session-notes') ? { notes: read('#new-session-notes') } : {}),
      };
      upsertSession(campaign, created);
      renderHeader();
      save.dirty();
      save.flush().catch(report);
      toast('Nuova sessione creata.');
      contextDialog();
    },
    'save-context': () => {
      const value = (id: string) => $<HTMLInputElement>(`#${id}`).value.trim();
      const worldName = value('context-world-name');
      const worldId = value('context-world-id');
      const areaName = value('context-area-name');
      const areaId = value('context-area-id');
      const campaignName = value('context-campaign-name');
      const campaignId = value('context-campaign-id');
      const sessionTitle = value('context-session-title');
      const sessionNumber = value('context-session-number');
      const sessionDate = value('context-session-date');
      const placeId = value('context-session-place');
      const sessionNotes = value('context-session-notes');
      if (!campaignName) throw new Error('Inserisci il nome della campagna.');
      if (
        [worldName, worldId, areaName, areaId].some(Boolean) &&
        [worldName, worldId, areaName, areaId].some((item) => !item)
      )
        throw new Error('Completa tutti i campi del mondo e dell’area.');
      campaign.name = campaignName;
      campaign.world = worldName ? { id: worldId, name: worldName, areaId, areaName } : undefined;
      campaign.campaignWorld =
        campaignId && worldId ? { campaignId, worldId, areaIds: [areaId] } : undefined;
      const currentSessionId =
        campaign.activeSessionId || campaign.session?.id || `session-${sessionNumber || '1'}`;
      campaign.session = sessionTitle
        ? {
            id: currentSessionId,
            title: sessionTitle,
            ...(sessionNumber ? { number: Number(sessionNumber) } : {}),
            ...(sessionDate ? { date: sessionDate } : {}),
            ...(placeId ? { placeId } : {}),
            ...(sessionNotes ? { notes: sessionNotes } : {}),
          }
        : undefined;
      if (campaign.session) upsertSession(campaign, campaign.session);
      campaign.version = Math.max(campaign.version, 2);
      renderHeader();
      save.dirty();
      modal.close();
      toast('Contesto mondo, campagna e sessione aggiornato.');
    },
    'journal-selected': () => {
      if (selected) openJournal(selected.kind, selected.item);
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
    'delete-map': () => deleteMap(campaign.activeMap),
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
    'finish-polygon': finishPolygon,
    'pick-source': pickSource,
    library: showLibrary,
    save: async () => {
      if (save.saved === save.revision) save.dirty();
      await save.flush();
      toast(
        session.handle
          ? 'Salvato su disco.'
          : 'Backup locale aggiornato. Collega una cartella su disco o esporta la campagna.',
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
      toast(`Vista Master e Player ruotata di ${map().rotation}°.`);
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
    'trap-area': beginTrapArea,
    'trap-area-remove': () => {
      const marker = selectedTrap();
      if (!marker || marker.kind !== 'trap') return;
      marker.details = { ...trapDetails(marker), area: null };
      changed({ label: 'Rimuovi area trappola' });
      selectEntity('markers', marker);
    },
    'close-modal': () => modal.close(),
    'save-dm-journal': () => {
      campaign.dmJournal = $<HTMLTextAreaElement>('#dm-journal').value;
      save.dirty();
      modal.close();
      toast('Diario del DM salvato.');
    },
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
    bestiary: () => {
      void journal.guard(async () => (await getBestiary()).open()).catch(report);
    },
    dmJournal: openDmJournal,
    'choose-monster': chooseMonster,
    'item-catalog': () => {
      void journal.guard(async () => (await getBestiary()).openItems()).catch(report);
    },
    'spell-catalog': () => {
      void journal.guard(async () => (await getSpells()).open()).catch(report);
    },
    'deity-catalog': () => {
      void journal.guard(async () => (await getDeities()).open()).catch(report);
    },
    'load-bestiary': () => {
      void journal.guard(async () => (await getBestiary()).openImport()).catch(report);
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
      save.dirty();
      await save.flush();
      modal.close();
      toast('Campagna dimostrativa caricata.');
    },
    'guided-demo': async () => {
      await save.flush();
      await switchSession(await firstSession());
      save.dirty();
      await save.flush();
      modal.close();
      toast(
        'Prima sessione guidata caricata. Apri gli appunti della mappa per seguire i passaggi.',
      );
    },
    reconnect: async () => {
      if (!pendingHandle) return;
      const permission = await pendingHandle.requestPermission({ mode: 'readwrite' });
      if (permission !== 'granted')
        throw new Error('Accesso non concesso. Il backup locale del browser resta disponibile.');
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
    if (node.dataset.action === 'select-session') requestedSessionId = node.dataset.sessionId || '';
    if (node.dataset.libraryIndex) {
      void loadChoice(Number(node.dataset.libraryIndex)).catch(report);
      return;
    }
    if (
      !stage.map &&
      ![
        'atlas',
        'bestiary',
        'load-bestiary',
        'item-catalog',
        'spell-catalog',
        'deity-catalog',
        'new-campaign',
        'local-campaigns',
        'open',
        'pick-source',
        'library',
        'demo',
        'guided-demo',
        'help',
        'close-modal',
        'campaign-menu',
      ].includes(node.dataset.action || '')
    )
      return;
    if (
      node.dataset.action &&
      journal.isOpen &&
      [
        'open',
        'new-campaign',
        'local-campaigns',
        'pick-source',
        'library',
        'maps',
        'media',
        'notes',
        'entities',
        'sidebar',
        'import-maps',
        'demo',
        'guided-demo',
      ].includes(node.dataset.action)
    ) {
      const action = actions[node.dataset.action];
      void journal
        .guard(async () => {
          await journal.close();
          await action?.();
        })
        .catch(report);
      return;
    }
    if (node.dataset.action) {
      const action = actions[node.dataset.action];
      if (action) Promise.resolve().then(action).catch(report);
    }
    if (node.dataset.tool && journal.isOpen) {
      const next = node.dataset.tool as Tool;
      void journal
        .guard(async () => {
          await journal.close();
          activateTool(next);
        })
        .catch(report);
      return;
    }
    if (node.dataset.tool) activateTool(node.dataset.tool as Tool);
    if (node.dataset.tab) setTab(node.dataset.tab);
    if (node.dataset.fogMode === 'polygon' || node.dataset.fogMode === 'brush') {
      fogMode = node.dataset.fogMode;
      clearPolygon();
      setTool(tool);
    }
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
      const next = (event.target as HTMLSelectElement).value;
      if (
        !(await journal.guard(async () => {
          await journal.close();
          await activate(next);
        }))
      ) {
        $<HTMLSelectElement>('#map-select').value = old;
        return;
      }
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
    kind: 'pan' | 'brush' | 'measure' | 'drag' | 'click' | 'resize' | 'door-span' | 'journal';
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
    if (
      loading ||
      !stage.image ||
      modal.open ||
      bestiary?.isOpen ||
      spells?.isOpen ||
      deities?.isOpen ||
      creationMenu.isOpen() ||
      document.querySelector('.app-menu:popover-open')
    )
      return;
    const p = stage.point(event);
    const base = {
      start: p,
      last: p,
      client: { x: event.clientX, y: event.clientY },
      viewport: { ...map().viewport },
      moved: false,
    };
    if (journal.isOpen) {
      // Only a click on another notebook pin navigates while a card is open.
      if (
        event.button !== 0 ||
        event.shiftKey ||
        space ||
        !inside(p) ||
        document.querySelector('dialog[open]')
      )
        return;
      const hit = stage.hit(p);
      if (
        !hit ||
        !hasJournalCard(hit.kind, hit.item) ||
        journal.showsOwner({ mapId: campaign.activeMap, kind: hit.kind, id: hit.item.id })
      )
        return;
      event.preventDefault();
      stage.canvas.setPointerCapture(event.pointerId);
      gesture = { ...base, kind: 'journal', entity: hit };
      return;
    }
    event.preventDefault();
    stage.canvas.focus();
    stage.canvas.setPointerCapture(event.pointerId);
    if (event.shiftKey && event.button === 0 && inside(p)) {
      stage.laser = { ...p, until: Date.now() + 2000 };
      send('LASER', { point: stage.laser });
      stage.render();
      return;
    }
    const hit = stage.hit(p);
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
    if (drawingPolygon()) {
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
    if ((tool === 'reveal' || tool === 'cover') && fogMode === 'brush')
      stage.cursor = inside(p) ? { ...p, size: brushSize, shape: brushShape, mode: tool } : null;
    if (!gesture) {
      if (drawingPolygon() && polygon.length)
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
      stage.panFrom(g.viewport, event.clientX - g.client.x, event.clientY - g.client.y);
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
      tool === 'select'
        ? 'default'
        : (tool === 'reveal' || tool === 'cover') && fogMode === 'brush'
          ? 'none'
          : 'crosshair';
    if (!g) return;
    if (g.kind === 'journal') {
      if (event.type !== 'pointerup' || g.moved || loading || !stage.image || !journal.isOpen)
        return;
      const hit = stage.hit(stage.point(event));
      if (!hit || hit.kind !== g.entity?.kind || hit.item !== g.entity.item) return;
      void openJournal(hit.kind, hit.item).then((opened) => {
        if (opened) selectEntity(hit.kind, hit.item, false);
      });
      return;
    }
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
      treasure: 'markers',
      trap: 'markers',
      pin: 'pins',
      spell: 'spells',
    };
    const kind = kinds[tool];
    if (tool === 'monster') {
      if (monsterTemplate !== undefined) void placeMonster(monsterTemplate, p).catch(report);
      else chooseMonster();
      return;
    }
    if (kind)
      editEntity(
        kind,
        tool === 'treasure' || tool === 'marker'
          ? ({
              id: uid(),
              ...p,
              kind: tool === 'treasure' ? 'treasure' : 'danger',
              name: '',
              notes: '',
              visible: false,
              details: {},
            } as Marker)
          : undefined,
        p,
        true,
      );
    else if (tool === 'select') {
      selected = null;
      stage.selected = null;
      $('#entity-popover').hidden = true;
      setTool('select');
      stage.render();
    } else {
      selected = null;
      stage.selected = null;
      $('#entity-popover').hidden = true;
      setTool(tool);
      stage.render();
    }
  };
  stage.canvas.addEventListener('dblclick', (event) => {
    if (drawingPolygon() && !modal.open) finishPolygon();
    else if (
      tool === 'select' &&
      !document.querySelector('dialog[open]') &&
      !journal.isOpen &&
      !loading &&
      stage.image
    ) {
      const point = stage.point(event);
      const hit = stage.hit(point);
      if (hit) chooseEntity(hit.kind, hit.item);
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
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!loading && stage.map && !document.querySelector('dialog[open]'))
        void journal.openIndex().catch(report);
      return;
    }
    const editing =
      /INPUT|TEXTAREA|SELECT/.test((event.target as Element).tagName) ||
      (event.target as HTMLElement).isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save.flush().catch(report);
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (
      editing ||
      loading ||
      !stage.map ||
      journal.isOpen ||
      bestiary?.isOpen ||
      spells?.isOpen ||
      deities?.isOpen
    )
      return;
    if (event.code === 'Space') {
      event.preventDefault();
      space = true;
    }
    if (event.key === 'Enter' && drawingPolygon() && !modal.open) {
      event.preventDefault();
      finishPolygon();
      return;
    }
    if (event.key === 'Backspace' && drawingPolygon() && !modal.open) {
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
    if (document.querySelector('dialog[open]')) return;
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
    if (!gesture && tool === 'select' && $('#entity-popover').hidden) {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'c' && selected) {
        // Text selection keeps its native Copy behavior.
        if (window.getSelection()?.toString()) return;
        event.preventDefault();
        clipboard = copyEntity(campaign, selected.kind, selected.item);
        toast('Elemento copiato.');
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === 'v' && clipboard) {
        event.preventDefault();
        try {
          const pasted = pasteEntity(clipboard, campaign);
          if (pasted.kind === 'effects' && !session.files.has((pasted.item as AnimatedEffect).file))
            throw new Error('Il file copiato non è più disponibile.');
          if (pasted.entry && journalAssets(pasted.entry).some((path) => !session.files.has(path)))
            throw new Error('Il materiale della creatura copiata non è più disponibile.');
          (map()[pasted.kind] as AnyEntity[]).push(pasted.item);
          if (pasted.entry) {
            (campaign.journal ||= {})[pasted.entry.id] = pasted.entry;
            history().record(map(), {
              label: 'Incolla elemento',
              journal: {
                entries: [{ id: pasted.entry.id, after: clone(pasted.entry) }],
                bindings: [],
              },
            });
          }
          selectEntity(pasted.kind, pasted.item);
          changed({ record: !pasted.entry, label: 'Incolla elemento' });
        } catch (error) {
          report(error);
        }
        return;
      }
      if (event.key === 'Delete' && selected) {
        event.preventDefault();
        actions['delete-selected']();
        setTool('select');
        return;
      }
    }
    if (gesture || event.ctrlKey || event.metaKey || event.altKey) return;
    const next = tools.find((t) => t.key.toLowerCase() === event.key.toLowerCase());
    if (next) activateTool(next.id);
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

  for (const action of [
    'save',
    'player',
    'curtain',
    'media',
    'import-maps',
    'phase-toggle',
    'delete-map',
    'journal',
  ]) {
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
    if (cached && 'kind' in cached && cached.kind === 'recovery') {
      pendingRecovery = cached;
      toast(
        'Modifiche locali in attesa. Apri la cartella della campagna: potrai ripristinarle dal menu.',
      );
    } else if (cached && !('kind' in cached) && cached.demo) {
      // The explicit demo is a disposable browser fixture. Personal campaigns
      // remain disk-first and are never reopened from a browser cache.
      await switchSession(cached);
      saveStatus('local');
    } else if (cached) {
      toast(
        'Dati locali presenti nel browser. Apri una cartella campagna dal pulsante in alto; non vengono caricati automaticamente.',
      );
    }
  } catch (error) {
    report(error);
    $('#loading').hidden = false;
    $('#loading').textContent =
      'Impossibile caricare la campagna. Apri una cartella dal pulsante in alto.';
  }
  registerPWA();
  if (new URLSearchParams(location.search).get('mcp') === '1') worldBridge.start();
}
