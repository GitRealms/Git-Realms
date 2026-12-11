declare const __APP_VERSION__: string;
declare const __BUILD_REVISION__: string;

// Node model tests can import UI helpers without a Vite build.
export const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'development';
export const buildRevision = typeof __BUILD_REVISION__ === 'string' ? __BUILD_REVISION__ : 'local';
