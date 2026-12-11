export type MediaMode = 'handouts' | 'effects';
export const staticImage = (name: string) => /\.(png|jpe?g|webp|avif|svg)$/i.test(name);
export const imageBlob = (blob: Blob, name: string) =>
  /\.svg$/i.test(name) && blob.type !== 'image/svg+xml'
    ? blob.slice(0, blob.size, 'image/svg+xml')
    : blob;
export function safeAssetPath(path: string, root: MediaMode) {
  return (
    typeof path === 'string' &&
    path.startsWith(root + '/') &&
    path
      .split('/')
      .every((part) => !!part && part !== '.' && part !== '..' && !part.includes('\\')) &&
    (root === 'effects' ? /\.(svg|gif)$/i.test(path) : staticImage(path))
  );
}
