import { loadFiles } from './storage.ts';
import { Fog } from './renderer.ts';

export async function demoSession() {
  const [day, night] = await Promise.all(
    ['day', 'night'].map(async (phase) => {
      const response = await fetch(`./assets/demo-${phase}.svg`);
      if (!response.ok) throw new Error('Mappa dimostrativa non disponibile.');
      return response.blob();
    }),
  );
  const session = await loadFiles(
    new Map([
      ['maps/01_abbazia_sommersa_giorno.svg', day],
      ['maps/01_abbazia_sommersa_notte.svg', night],
    ]),
    'Le cronache di Valdombra',
  );
  session.demo = true;
  const map = session.campaign.maps[session.campaign.activeMap];
  map.title = 'L’abbazia sommersa';
  map.notes =
    '## Il silenzio delle rovine\nL’odore della terra bagnata si mescola a quello della cera. Da qualche parte, oltre il chiostro, risuona una campana.\n\n**Atmosfera:** umida, antica, sospesa.\n- Le torce si accendono al passaggio del party.\n- Chi tocca l’altare sente una voce sussurrare il proprio nome.\n\n**Obiettivo:** trovare il sigillo dell’abate prima del tramonto.';
  map.doors = [
    {
      id: 'door-1',
      x: 0.498,
      y: 0.858,
      name: 'Ingresso dell’abbazia',
      type: 'normal',
      open: true,
      requirement: '',
    },
    {
      id: 'door-2',
      x: 0.406,
      y: 0.36,
      name: 'Porta del refettorio',
      type: 'locked',
      open: false,
      requirement: 'CD 15 Scassinare o Chiave d’ottone',
    },
    {
      id: 'door-3',
      x: 0.586,
      y: 0.36,
      name: 'Passaggio dell’abate',
      type: 'secret',
      open: false,
      requirement: 'CD 16 Percezione · Ruotare il candelabro',
    },
  ];
  map.creatures = [
    {
      id: 'creature-1',
      x: 0.7,
      y: 0.58,
      name: 'Custode delle rovine',
      ac: 15,
      hp: 32,
      maxHp: 32,
      loot: 'Chiave d’ottone, 12 mo',
      notes: 'Difende l’altare. Si ritira a 5 PF.',
      visible: false,
      defeated: false,
    },
    {
      id: 'creature-2',
      x: 0.29,
      y: 0.33,
      name: 'Ombra del novizio',
      ac: 12,
      hp: 16,
      maxHp: 16,
      loot: 'Un rosario spezzato',
      notes: 'Attacca chi porta una fonte di luce.',
      visible: false,
      defeated: false,
    },
  ];
  map.markers = [
    {
      id: 'marker-1',
      x: 0.49,
      y: 0.64,
      name: 'Lastra a pressione',
      kind: 'trap',
      notes: 'CD 13 Percezione · 1d6 danni perforanti',
      visible: false,
    },
  ];
  map.pins = [
    {
      id: 'pin-1',
      x: 0.46,
      y: 0.74,
      number: 1,
      title: 'Il vestibolo',
      notes: 'Sulle tombe sono incisi nomi cancellati dalla pioggia.',
    },
    {
      id: 'pin-2',
      x: 0.5,
      y: 0.37,
      number: 2,
      title: 'L’altare del sigillo',
      notes: 'Il sigillo si apre pronunciando il nome dell’abate: **Eldran**.',
    },
  ];
  const fog = new Fog(1500, 1080);
  fog.stroke({
    from: { x: 0.5, y: 0.94 },
    to: { x: 0.5, y: 0.67 },
    size: 235,
    shape: 'circle',
    mode: 'reveal',
  });
  fog.stroke({
    from: { x: 0.5, y: 0.61 },
    to: { x: 0.5, y: 0.39 },
    size: 300,
    shape: 'circle',
    mode: 'reveal',
  });
  session.fogs.set(session.campaign.activeMap, await fog.blob());
  return session;
}
