import { icon } from '../../ui/ui.ts';
export const atlasUrl = 'https://loremaps.net/maps/faerun/';
/** Reference link only: no map data, imports, campaign access or Player sync. */
export function bootAtlas() {
  document.querySelector<HTMLElement>('#app')!.innerHTML =
    `<main class="read-only"><div><h1>${icon('map')} Atlante</h1><p>Consulta la mappa di Faerûn su LoreMaps.</p><a class="button primary" href="${atlasUrl}" target="_blank" rel="noopener noreferrer" title="Apri la mappa di Faerûn su LoreMaps">Apri LoreMaps ↗</a><p>Il sito esterno richiede una connessione Internet.</p></div></main>`;
}
