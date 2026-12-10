type Message = { protocol: number; type: string; [key: string]: any };
export class TableSync {
  player: boolean;
  channel: BroadcastChannel;
  incoming: Promise<void>;
  outgoing: Promise<void>;
  heartbeat?: ReturnType<typeof setInterval>;
  constructor(
    player: boolean,
    receive: (data: Message) => void | Promise<void>,
    requestFull: () => void = () => {},
  ) {
    this.player = player;
    this.channel = new BroadcastChannel('gitrealms-table-v1');
    this.incoming = Promise.resolve();
    this.outgoing = Promise.resolve();
    this.channel.onmessage = ({ data }) => {
      if (!data || data.protocol !== 1) return;
      if (!player && data.type === 'REQUEST_FULL_SYNC') {
        requestFull();
        return;
      }
      if (!player && data.type === 'HEARTBEAT') {
        receive(data);
        return;
      }
      if (player)
        this.incoming = this.incoming
          .then(() => receive(data))
          .catch((error) => console.error('Sincronizzazione:', error));
    };
    if (player) {
      this.send('REQUEST_FULL_SYNC');
      this.heartbeat = setInterval(() => this.send('HEARTBEAT'), 2000);
    }
  }
  send(type: string, payload: Record<string, unknown> = {}) {
    this.outgoing = this.outgoing
      .then(() => this.channel.postMessage({ protocol: 1, type, ...payload }))
      .catch(console.error);
  }
  full(makeSnapshot: () => Promise<Record<string, unknown>>) {
    // Capture snapshot now. Serialization of Blob is asynchronous; later strokes wait behind it.
    const snapshot = makeSnapshot();
    this.outgoing = this.outgoing
      .then(async () =>
        this.channel.postMessage({ protocol: 1, type: 'FULL_SYNC', ...(await snapshot) }),
      )
      .catch(console.error);
  }
  close() {
    clearInterval(this.heartbeat);
    this.channel.close();
  }
}

export async function openPlayer() {
  const url = new URL('./index.html?view=player', document.baseURI);
  // Open synchronously while user activation is available, before asking for screen permission.
  const child = window.open(url.href, 'gitrealms-player', 'popup,width=1280,height=800');
  if (!child) throw new Error('Consenti i popup per aprire lo schermo Player.');
  let external = false;
  if (window.getScreenDetails) {
    try {
      const details = await window.getScreenDetails();
      const screen =
        details.screens.find((s) => !s.isPrimary) ||
        details.screens.find((s) => s !== details.currentScreen);
      if (screen) {
        child.moveTo(screen.availLeft, screen.availTop);
        child.resizeTo(screen.availWidth, screen.availHeight);
        external = true;
      }
    } catch {
      /* Denied or Wayland: the already open window can be dragged manually. */
    }
  }
  child.focus();
  return { child, external };
}
