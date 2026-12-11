// Stable public entry point; implementations are separated by responsibility.
export {
  cacheSession,
  cachedSession,
  localCampaigns,
  readLocalCampaign,
  rememberSource,
  rememberedSource,
} from './persistence/local-store.ts';
export {
  readDirectory,
  readFallback,
  loadFiles,
  removeMediaFile,
} from './persistence/campaign-files.ts';
export { SaveQueue } from './persistence/save-queue.ts';
export { crc32, zipFiles } from './persistence/zip.ts';

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
