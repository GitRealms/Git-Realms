import { loadImage } from './renderer.ts';

/** Prepare only the explicitly presented file; callers own the resulting URL. */
export async function loadHandout(
  blob: Blob,
): Promise<{ element: HTMLElement; dispose: () => void }> {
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
