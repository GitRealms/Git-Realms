import { createServer } from 'node:http';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  applyWorldDraft,
  previewWorldDraft,
  searchWorld,
  worldContext,
} from '../src/domain/world/world-api.ts';
import { parseCampaign } from '../src/domain/model.ts';
import type { WorldDraft } from '../src/domain/world/world-api.ts';

type JsonRpcRequest = {
  jsonrpc: '2.0';
  id?: number | string;
  method: string;
  params?: Record<string, unknown>;
};
const protocolVersion = '2025-03-26';
const campaignPath = resolve(process.env.GITREALMS_CAMPAIGN || process.argv[2] || 'campaign.json');
const fileMode = Boolean(process.env.GITREALMS_CAMPAIGN || process.argv[2]);
const bridgePort = Number(process.env.GITREALMS_BRIDGE_PORT || 38765);
const pending = new Map<
  string,
  { tool: string; arguments: Record<string, unknown>; createdAt: number }
>();
const responses = new Map<string, { result?: unknown; error?: string }>();
const bridgeRequestTtl = 120000;

const bridgeCall = (tool: string, args: Record<string, unknown>) =>
  new Promise<unknown>((resolve, reject) => {
    const id = crypto.randomUUID();
    pending.set(id, { tool, arguments: args, createdAt: Date.now() });
    const timer = setInterval(() => {
      const response = responses.get(id);
      if (!response) return;
      clearInterval(timer);
      responses.delete(id);
      if (response.error) reject(new Error(response.error));
      else resolve(response.result);
    }, 100);
    setTimeout(() => {
      clearInterval(timer);
      pending.delete(id);
      responses.delete(id);
      reject(new Error('Nessuna app GitRealms collegata al bridge locale.'));
    }, bridgeRequestTtl);
  });

const send = (id: number | string | undefined, result: unknown) => {
  if (id === undefined) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
};
const error = (id: number | string | undefined, code: number, message: string) => {
  if (id === undefined) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } })}\n`);
};
const textResult = (value: unknown) => ({
  content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
  structuredContent: value,
});

async function load() {
  return parseCampaign(await readFile(campaignPath, 'utf8'));
}

async function save(campaign: ReturnType<typeof parseCampaign>) {
  const temporary = `${campaignPath}.mcp.tmp`;
  await writeFile(temporary, `${JSON.stringify(campaign, null, 2)}\n`, 'utf8');
  await rename(temporary, campaignPath);
}

const tools = [
  {
    name: 'world_context',
    description: 'Restituisce mappe e schede del mondo per costruire nuovo contenuto coerente.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'world_search',
    description: 'Cerca luoghi, NPC, oggetti e fatti già presenti nel mondo.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'world_preview',
    description: 'Valida una bozza e mostra le modifiche senza salvarle.',
    inputSchema: {
      type: 'object',
      properties: { operations: { type: 'array' } },
      required: ['operations'],
      additionalProperties: false,
    },
  },
  {
    name: 'world_apply',
    description: 'Applica una bozza già revisionata e la salva in modo atomico.',
    inputSchema: {
      type: 'object',
      properties: { operations: { type: 'array' } },
      required: ['operations'],
      additionalProperties: false,
    },
  },
];

async function callTool(name: string, args: Record<string, unknown>) {
  if (!fileMode) return textResult(await bridgeCall(name, args));
  const campaign = await load();
  switch (name) {
    case 'world_context':
      return textResult(worldContext(campaign));
    case 'world_search':
      return textResult(searchWorld(campaign, String(args.query || '')));
    case 'world_preview': {
      const preview = previewWorldDraft(campaign, {
        operations: args.operations as WorldDraft['operations'],
      });
      return textResult({ changes: preview.changes, campaign: preview.campaign });
    }
    case 'world_apply': {
      const updated = applyWorldDraft(campaign, {
        operations: args.operations as WorldDraft['operations'],
      });
      await save(updated);
      return textResult({ applied: true, campaign: updated });
    }
    default:
      throw new Error(`Tool non trovato: ${name}.`);
  }
}

const bridgeServer = createServer(async (request, response) => {
  const origin = request.headers.origin;
  const localOrigin = !origin || /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
  if (!localOrigin) {
    response.writeHead(403).end();
    return;
  }
  if (origin) response.setHeader('access-control-allow-origin', origin);
  response.setHeader('vary', 'Origin');
  response.setHeader('access-control-allow-headers', 'content-type');
  response.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  const url = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`);
  if (request.method === 'GET' && url.pathname === '/bridge/pending') {
    const now = Date.now();
    for (const [id, value] of pending)
      if (now - value.createdAt > bridgeRequestTtl) pending.delete(id);
    response
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify([...pending].map(([id, value]) => ({ id, ...value }))));
    return;
  }
  if (request.method === 'POST' && url.pathname === '/bridge/response') {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      try {
        const value = JSON.parse(body) as { id?: string; result?: unknown; error?: string };
        if (!value.id || !pending.has(value.id)) throw new Error('Richiesta bridge sconosciuta.');
        pending.delete(value.id);
        responses.set(value.id, { result: value.result, error: value.error });
        response.writeHead(204).end();
      } catch (error) {
        response.writeHead(400, { 'content-type': 'application/json' }).end(
          JSON.stringify({
            error: error instanceof Error ? error.message : 'Payload non valido.',
          }),
        );
      }
    });
    return;
  }
  response.writeHead(404).end();
});
bridgeServer.listen(bridgePort, '127.0.0.1');

async function handle(request: JsonRpcRequest) {
  try {
    switch (request.method) {
      case 'initialize':
        return send(request.id, {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'gitrealms-world', version: '0.1.0' },
        });
      case 'notifications/initialized':
        return;
      case 'ping':
        return send(request.id, {});
      case 'tools/list':
        return send(request.id, { tools });
      case 'tools/call': {
        const name = String(request.params?.name || '');
        const args = (request.params?.arguments || {}) as Record<string, unknown>;
        return send(request.id, await callTool(name, args));
      }
      default:
        return error(request.id, -32601, `Metodo non supportato: ${request.method}`);
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Errore sconosciuto.';
    error(request.id, -32000, message);
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (!line) continue;
    try {
      const request = JSON.parse(line) as JsonRpcRequest;
      void handle(request);
    } catch {
      error(undefined, -32700, 'JSON non valido.');
    }
  }
});
