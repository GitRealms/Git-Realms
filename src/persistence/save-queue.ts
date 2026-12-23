import { cacheSession, clearCachedSession } from './local-store.ts';
import { backupCampaignFile, writeCampaignFile } from './campaign-files.ts';
import type { DirectoryHandle, Session, SaveStatus } from '../domain/types.ts';

// One writer, immutable snapshots, and revision tracking prevent overlapping autosaves.
export class SaveQueue {
  snapshot: () => Promise<Session>;
  status: (status: SaveStatus, error?: unknown) => void;
  revision: number;
  saved: number;
  pending: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | null;
  writtenFogs = new Map<string, Blob>();
  lastHandle: DirectoryHandle | null = null;
  writtenAssets = new Map<string, Blob>();
  private cache: (session: Session) => Promise<void>;
  constructor({
    snapshot,
    status,
    cache = cacheSession,
  }: {
    snapshot: () => Promise<Session>;
    status: (status: SaveStatus, error?: unknown) => void;
    cache?: (session: Session) => Promise<void>;
  }) {
    this.snapshot = snapshot;
    this.cache = cache;
    this.status = status;
    this.revision = 0;
    this.saved = 0;
    this.pending = null;
    this.timer = null;
  }
  dirty() {
    this.revision++;
    this.status('dirty');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(() => {}), 1000);
  }
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    if (this.pending) {
      await this.pending;
      if (this.saved < this.revision) return this.flush();
      return;
    }
    if (this.saved === this.revision) return;
    this.pending = this.run();
    try {
      await this.pending;
    } finally {
      this.pending = null;
    }
    if (this.saved < this.revision) return this.flush();
  }
  async run() {
    const revision = this.revision;
    this.status('saving');
    try {
      const session = await this.snapshot();
      if (session.handle && this.lastHandle !== session.handle) {
        // A newly connected handle has no in-memory write ledger yet. Keep the
        // conservative first flush: after it succeeds, later saves touch only
        // fog blobs whose identity changed.
        this.writtenFogs.clear();
        this.writtenAssets.clear();
        this.lastHandle = session.handle;
      }
      session.pendingFogs = new Map(
        [...session.fogs].filter(([id, blob]) => this.writtenFogs.get(id) !== blob),
      );
      session.pendingAssets = new Map(
        [...(session.pendingAssets || [])].filter(
          ([path, blob]) => this.writtenAssets.get(path) !== blob,
        ),
      );
      await this.cache(session);
      if (session.handle) {
        for (const [path, blob] of session.pendingAssets || []) {
          if (this.writtenAssets.get(path) !== blob) {
            await writeCampaignFile(session.handle, path, blob);
            this.writtenAssets.set(path, blob);
          }
        }
        for (const [id, blob] of session.fogs) {
          const map = session.campaign.maps[id];
          if (map && this.writtenFogs.get(id) !== blob) {
            await writeCampaignFile(session.handle, map.fogFile, blob);
            this.writtenFogs.set(id, blob);
          }
        }
        // Metadata is committed last; binary fog never enters the JSON.
        await backupCampaignFile(session.handle);
        await writeCampaignFile(
          session.handle,
          'campaign.json',
          JSON.stringify(session.campaign, null, 2) + '\n',
        );
      }
      if (session.handle) await clearCachedSession();
      this.saved = revision;
      this.status(this.saved < this.revision ? 'dirty' : session.handle ? 'disk' : 'local');
    } catch (error) {
      this.status('error', error);
      throw error;
    }
  }
}
