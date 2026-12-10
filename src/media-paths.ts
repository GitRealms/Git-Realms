export type MediaMode = 'handouts' | 'effects';
export const staticImage = (name: string) => /\.(png|jpe?g|webp|avif|svg)$/i.test(name);
export function safeAssetPath(path: string, root: MediaMode) {
  return (
    typeof path === 'string' &&
    path.startsWith(root + '/') &&
    path
      .split('/')
      .every((part) => !!part && part !== '.' && part !== '..' && !part.includes('\\')) &&
    (root === 'effects' ? /\.gif$/i.test(path) : staticImage(path))
  );
}
