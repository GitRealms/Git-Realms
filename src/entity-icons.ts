/** Original tiny illustrations: the same artwork is used by menus and canvas pins. */
export const entityArtwork = {
  chest: `<g stroke="#23160f" stroke-width="1.5" stroke-linejoin="round">
    <path d="M4 13 5 5 24 2 29 7 11 15Z" fill="#8c4527"/>
    <path d="m5 5 19-3 5 5-19 4Z" fill="#bf7a3d"/>
    <path d="m8 5 3 6m11-8 3 5" fill="none" stroke="#edc35d" stroke-width="3"/>
    <path d="m5 12 23-3 2 7-24 5Z" fill="#3d241b"/>
    <g fill="#f4c54b" stroke="#ad751f" stroke-width="1">
      <circle cx="9" cy="15" r="3"/><circle cx="14" cy="13" r="3"/>
      <circle cx="20" cy="12" r="3"/><circle cx="25" cy="13" r="3"/>
      <circle cx="12" cy="17" r="3"/><circle cx="18" cy="16" r="3"/>
      <circle cx="24" cy="16" r="3"/>
    </g>
    <path d="m3 17 24-2 2 12-23 3Z" fill="#87432a"/>
    <path d="m3 17 7 3 20-3-3-2Z" fill="#e2b64c"/>
    <path d="m10 20 1 10-5-1-3-12Z" fill="#5d3022"/>
    <path d="m8 19 1 10m15-12 1 11" fill="none" stroke="#edc35d" stroke-width="3"/>
    <path d="m11 25 17-2" fill="none"/>
    <rect x="16" y="18" width="5" height="6" rx="1" fill="#eac05b"/>
    <circle cx="18.5" cy="20.5" r=".8" fill="#3d241b" stroke="none"/>
  </g>`,
  creature: `<g stroke="#29251f" stroke-width="1.5" stroke-linejoin="round">
    <path d="M5 14C3 6 8 2 16 2s13 4 11 12l-2 6-4 2v6H11v-6l-4-2Z" fill="#e5dfc6"/>
    <path d="M7 10c1-5 5-6 10-6" stroke="#fff5da" fill="none"/>
    <path d="m7 13 7 1-2 6-5-2Zm18 0-7 1 2 6 5-2Z" fill="#332d2a"/>
    <path d="m16 18-3 5h6Z" fill="#514039" stroke="none"/>
    <path d="M11 25h10m-7 0v3m4-3v3" fill="none"/>
    <path d="m20 3-2 4 3 2-1 3" fill="none" stroke="#9f927a" stroke-width="1"/>
  </g>`,
} as const;
export type EntityArtwork = keyof typeof entityArtwork;
export const entitySVG = (name: EntityArtwork) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${entityArtwork[name]}</svg>`;

export function loadEntityIcon(name: EntityArtwork, onload: () => void) {
  const image = new Image();
  image.onload = onload;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(entitySVG(name))}`;
  return image;
}
