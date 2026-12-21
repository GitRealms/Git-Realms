import type { DirectoryHandle } from '../../src/domain/types.ts';

/** Filesystem contract for deterministic writer errors and concurrent-save tests. */
export class MemoryDirectory {
  files = new Map<string, Blob>();
  directories = new Set(['']);
  events: string[] = [];
  beforeWrite: (path: string) => Promise<void> = async () => {};
  root = this.directory('');
  directory(path: string): DirectoryHandle {
    return memoryDirectory(this, path);
  }
}
function memoryDirectory(fs: MemoryDirectory, path: string): DirectoryHandle {
  const child = (name: string) => (path ? `${path}/${name}` : name);
  return {
    name: path.split('/').pop() || 'Campaign',
    kind: 'directory',
    async *entries() {
      const prefix = path ? path + '/' : '';
      for (const dir of fs.directories)
        if (dir.startsWith(prefix) && dir !== path && !dir.slice(prefix.length).includes('/'))
          yield [dir.slice(prefix.length), fs.directory(dir)];
      for (const file of fs.files.keys())
        if (file.startsWith(prefix) && !file.slice(prefix.length).includes('/'))
          yield [file.slice(prefix.length), await this.getFileHandle(file.slice(prefix.length))];
    },
    async getDirectoryHandle(name, options) {
      const key = child(name);
      if (!fs.directories.has(key) && !options?.create)
        throw new DOMException('Missing', 'NotFoundError');
      fs.directories.add(key);
      return fs.directory(key);
    },
    async getFileHandle(name, options) {
      const key = child(name);
      if (!fs.files.has(key) && !options?.create)
        throw new DOMException('Missing', 'NotFoundError');
      if (!fs.files.has(key)) fs.files.set(key, new Blob());
      return {
        kind: 'file',
        async getFile() {
          const blob = fs.files.get(key)!;
          return new File([blob], name, { type: blob.type });
        },
        async createWritable() {
          let staged = new Blob();
          return {
            async write(value: string | Blob) {
              fs.events.push(`write:${key}`);
              await fs.beforeWrite(key);
              staged = typeof value === 'string' ? new Blob([value]) : value;
            },
            async close() {
              fs.files.set(key, staged);
              fs.events.push(`commit:${key}`);
            },
            async abort() {
              fs.events.push(`abort:${key}`);
            },
          } as unknown as FileSystemWritableFileStream;
        },
      };
    },
    async removeEntry(name) {
      if (!fs.files.delete(child(name))) throw new DOMException('Missing', 'NotFoundError');
    },
    async queryPermission() {
      return 'granted';
    },
    async requestPermission() {
      return 'granted';
    },
  };
}
