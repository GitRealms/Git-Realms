export function registerPWA() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js')
      .catch((error) => console.error('Installazione offline:', error));
  }
}
