/** Simple, high-contrast symbols shared by menus and canvas pins. */
export const entityArtwork = {
  chest: `<g stroke="#171b1e" stroke-width="2" stroke-linejoin="round">
    <path d="M5 11V8a5 5 0 0 1 5-5h12a5 5 0 0 1 5 5v3Z" fill="#f2cb62"/>
    <path d="M8 10V8h16v2" fill="none"/>
    <g fill="#f2cb62"><circle cx="10" cy="15" r="3"/><circle cx="16" cy="14" r="3"/><circle cx="22" cy="15" r="3"/></g>
    <path d="M4 18h24v11H4Z" fill="#f2cb62"/>
    <path d="M9 19v9m14-9v9" fill="none"/>
    <rect x="13" y="17" width="6" height="7" rx="1" fill="#171b1e"/>
  </g>`,
  creature: `<g fill="#f3eedb" stroke="#171b1e" stroke-width="2" stroke-linejoin="round">
    <path d="M5 13C5 6 9 3 16 3s11 3 11 10v6l-5 3v6H10v-6l-5-3Z"/>
    <g fill="#171b1e" stroke="none"><circle cx="11" cy="14" r="3"/><circle cx="21" cy="14" r="3"/><path d="m16 18-3 5h6Z"/></g>
    <path d="M14 25v3m4-3v3" fill="none"/>
  </g>`,
} as const;
export type EntityArtwork = keyof typeof entityArtwork;
export const entitySVG = (name: EntityArtwork) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${entityArtwork[name]}</svg>`;

export function loadEntityIcon(name: EntityArtwork, onload: () => void) {
  const image = new Image();
  image.onload = onload;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(entitySVG(name))}`;
  return image;
}
