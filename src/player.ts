import { loadHandout } from './handout.ts';
import { defaultTrap } from './entities.ts';
import { defaultPlayerView } from './model.ts';
import { Fog, loadImage, Stage } from './renderer.ts';
import { TableSync } from './sync.ts';
import { registerPWA } from './pwa.ts';
import type { MapState, PlayerState } from './types.ts';
const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

export async function bootPlayer() {
  document.body.classList.add('player-view');
  document.title = 'GitRealms · Player';
  $('#app').innerHTML =
    '<main id="stage" class="stage"><div id="player-handout" class="player-handout" hidden></div><div id="curtain" class="player-curtain">In attesa del Master…</div><div id="tv-calibration" class="tv-calibration" hidden><span>Misura questa linea con un righello</span><i class="calibration-line"></i><span>Inserisci i millimetri nella finestra Master</span></div></main>';
  const stage = new Stage($('#stage'), { player: true });
  document.addEventListener('gitrealms-language', () => stage.render());
  const curtain = $('#curtain');
  let state: PlayerState | undefined;
  let fog: Fog | undefined;
  let images: Partial<Record<'day' | 'night', HTMLImageElement>> = {};
  let map: MapState;
  const handout = $('#player-handout');
  let disposeHandout = () => {};
  const showHandout = (prepared: Awaited<ReturnType<typeof loadHandout>> | null) => {
    disposeHandout();
    handout.replaceChildren();
    handout.hidden = !prepared;
    if (prepared) handout.append(prepared.element);
    disposeHandout = prepared?.dispose || (() => {});
  };
  const update = () => {
    if (!state || !fog) return;
    curtain.hidden = !state.curtain;
    // A synchronized, deliberately blacked-out TV is ready, not still loading.
    curtain.textContent = '';
    $('#tv-calibration').hidden = !stage.calibration;
    map = {
      ...state,
      title: '',
      sources: {},
      notes: '',
      pins: [],
      fogFile: '',
      fogInitialized: true,
      rooms: [],
      effects: (state.effects || []).map((effect) => ({ ...effect, name: '', file: '' })),
      playerView: { ...defaultPlayerView(), table: state.table || defaultPlayerView().table },
      creatures: (state.creatures || []).map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        name: '',
        notes: '',
        ac: 0,
        hp: 0,
        maxHp: 1,
        loot: '',
        visible: true,
        defeated: false,
      })),
      markers: (state.markers || []).map((marker) => ({
        id: marker.id,
        x: marker.x,
        y: marker.y,
        name: '',
        notes: '',
        visible: true,
        kind: 'trap' as const,
        details: { ...defaultTrap(), status: marker.status, area: marker.area, showPlayers: true },
      })),
      doors: state.doors.map(({ trap, ...d }) => ({
        ...d,
        name: '',
        requirement: '',
        discovered: true,
        ...(trap
          ? {
              components: {
                trap: { ...defaultTrap(), status: trap.status, area: trap.area, showPlayers: true },
              },
            }
          : {}),
      })),
    };
    stage.characterKinds = Object.fromEntries(
      (state.creatures || []).map((c) => [c.id, c.appearance]),
    );
    const image = images[state.phase];
    if (image) stage.set(image, fog, map);
  };
  const sync = new TableSync(true, async (message) => {
    if (message.type === 'HANDOUT') {
      if (!state || state.mapId !== message.state?.mapId) return;
      const image = message.blob ? await loadHandout(message.blob) : null;
      if (state?.mapId === message.state?.mapId) state = message.state;
      showHandout(image);
      update();
      return;
    }
    if (message.type === 'FULL_SYNC') {
      const next = message.state as PlayerState;
      const assets = message.images as Partial<Record<'day' | 'night', Blob>>;
      const loaded = await Promise.all(
        Object.entries(assets).map(
          async ([phase, blob]) => [phase, await loadImage(blob)] as const,
        ),
      );
      const nextImages = Object.fromEntries(loaded) as typeof images;
      const image = nextImages[next.phase];
      if (!image) return;
      const nextFog = new Fog(image.width, image.height);
      await nextFog.restore(message.fog as Blob);
      const presented = message.handout ? await loadHandout(message.handout) : null;
      images = nextImages;
      fog = nextFog;
      state = next;
      stage.setEffectAssets(message.effectImages || {});
      stage.setPortraitAssets(message.portraits || {});
      showHandout(presented);
      stage.measure = null;
      stage.calibration = !!message.calibration;
      update();
    } else if (
      (message.type === 'STATE' || message.type === 'EFFECTS') &&
      state?.mapId === message.state.mapId
    ) {
      if (message.type === 'EFFECTS') {
        stage.setEffectAssets(message.images || {});
        stage.setPortraitAssets(message.portraits || {});
      }
      state = message.state;
      update();
    } else if (message.mapId === state?.mapId) {
      if (message.type === 'FOG_STROKES') {
        for (const stroke of message.strokes) fog?.stroke(stroke);
        stage.render();
      }
      if (message.type === 'FOG_STROKE') {
        fog?.stroke(message.stroke);
        stage.render();
      }
      if (message.type === 'FOG_REGION') {
        fog?.region(message.points, message.covered);
        stage.render();
      }
      if (message.type === 'CALIBRATION') {
        stage.calibration = !!message.active;
        update();
      }
      if (message.type === 'FOG_FILL') {
        fog?.fill(message.covered);
        stage.render();
      }
      if (message.type === 'FOG_RESTORE' && fog) {
        await fog.restore(message.fog);
        stage.render();
      }
      if (message.type === 'LASER') {
        stage.laser = message.point;
        stage.render();
      }
      if (message.type === 'MEASURE') {
        stage.measure = message.measure;
        stage.render();
      }
    }
  });
  // Retry until a Master exists; opening the Player before the Master is supported.
  const retry = setInterval(() => {
    if (!state) sync.send('REQUEST_FULL_SYNC');
  }, 2500);
  stage.canvas.addEventListener('dblclick', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  });
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    clearInterval(retry);
    sync.close();
    stage.dispose();
  });
  registerPWA();
}
