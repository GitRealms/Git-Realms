import { applyWorldDraft, previewWorldDraft, searchWorld, worldContext } from './world-api.ts';
import type { Campaign } from './types.ts';
import type { WorldDraft } from './world-api.ts';

interface BridgeRequest {
  id: string;
  tool: 'world_context' | 'world_search' | 'world_preview' | 'world_apply';
  arguments: Record<string, unknown>;
}

interface WorldBridgeOptions {
  getCampaign: () => Campaign;
  onApplied: (campaign: Campaign) => Promise<void>;
  confirmApply: (summary: string) => Promise<boolean> | boolean;
  report: (error: unknown) => void;
  url?: string;
}

/** Browser side of the localhost bridge used by the MCP process. */
export function createWorldBridge(options: WorldBridgeOptions) {
  const url = options.url || 'http://127.0.0.1:38765';
  let stopped = false;
  let polling = false;
  const handled = new Set<string>();

  async function respond(id: string, result?: unknown, error?: string) {
    await fetch(`${url}/bridge/response`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, result, error }),
    });
  }

  async function handle(request: BridgeRequest) {
    try {
      const campaign = options.getCampaign();
      switch (request.tool) {
        case 'world_context':
          await respond(request.id, worldContext(campaign));
          return;
        case 'world_search':
          await respond(request.id, searchWorld(campaign, String(request.arguments.query || '')));
          return;
        case 'world_preview': {
          const draft = { operations: request.arguments.operations as WorldDraft['operations'] };
          const preview = previewWorldDraft(campaign, draft);
          await respond(request.id, { changes: preview.changes, campaign: preview.campaign });
          return;
        }
        case 'world_apply': {
          const draft = { operations: request.arguments.operations as WorldDraft['operations'] };
          const preview = previewWorldDraft(campaign, draft);
          const summary = preview.changes.map((change) => `• ${change.summary}`).join('\n');
          const approved = await options.confirmApply(
            `L'assistente AI propone ${preview.changes.length} modifiche al mondo:\n\n${summary}\n\nApplicare e salvare?`,
          );
          if (!approved) {
            await respond(request.id, undefined, 'Modifiche rifiutate dal Master.');
            return;
          }
          const updated = applyWorldDraft(campaign, draft);
          await options.onApplied(updated);
          await respond(request.id, { applied: true, changes: preview.changes, campaign: updated });
          return;
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Richiesta AI non riuscita.';
      await respond(request.id, undefined, message);
      options.report(error);
    }
  }

  async function poll() {
    if (stopped || polling) return;
    polling = true;
    try {
      const response = await fetch(`${url}/bridge/pending`, { signal: AbortSignal.timeout(2500) });
      if (response.ok) {
        const requests = (await response.json()) as BridgeRequest[];
        for (const request of requests) {
          if (handled.has(request.id)) continue;
          handled.add(request.id);
          void handle(request).finally(() => handled.delete(request.id));
        }
      }
    } catch {
      // The MCP process is optional; do not disturb the table when it is not running.
    } finally {
      polling = false;
      if (!stopped) setTimeout(poll, 750);
    }
  }

  return {
    start() {
      stopped = false;
      void poll();
    },
    stop() {
      stopped = true;
    },
  };
}
