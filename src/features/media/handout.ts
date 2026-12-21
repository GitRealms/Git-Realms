import { loadImage } from '../maps/renderer.ts';
import { catalogCardHTML } from '../catalogs/catalog-card.ts';
import type { CatalogCard } from '../catalogs/catalog-card.ts';

export const catalogHandoutType = 'application/vnd.gitrealms.catalog+json';

/** Prepare only the explicitly presented file; callers own the resulting URL. */
export async function loadHandout(
  blob: Blob,
): Promise<{ element: HTMLElement; dispose: () => void }> {
  if (blob.type === catalogHandoutType) {
    const card = JSON.parse(await blob.text()) as CatalogCard;
    const element = document.createElement('article');
    element.className = 'catalog-card player-catalog-card';
    element.setAttribute('aria-label', card.title);
    element.tabIndex = 0;
    element.innerHTML = catalogCardHTML(card);
    return { element, dispose: () => {} };
  }
  if (blob.type === 'application/pdf') {
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.className = 'player-document';
    frame.title = 'Documento mostrato dal Master';
    frame.src = url;
    return {
      element: frame,
      dispose: () => {
        frame.removeAttribute('src');
        URL.revokeObjectURL(url);
      },
    };
  }
  const image = await loadImage(blob);
  image.alt = 'Immagine mostrata dal Master';
  image.draggable = false;
  return { element: image, dispose: () => {} };
}
