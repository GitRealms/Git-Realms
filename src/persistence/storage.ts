// Stable public entry point; implementations are separated by responsibility.
export {
  cacheSession,
  cachedSession,
  clearCachedSession,
  localCampaigns,
  readLocalCampaign,
  rememberSource,
  rememberedSource,
} from './local-store.ts';
export {
  readDirectory,
  readFallback,
  loadFiles,
  removeMediaFile,
  removeCampaignFile,
  backupCampaignFile,
} from './campaign-files.ts';
export { SaveQueue } from './save-queue.ts';
export { crc32, zipFiles } from './zip.ts';

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
