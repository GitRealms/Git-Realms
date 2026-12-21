import { validPortrait } from './bestiary.ts';
import { escapeHTML as e } from '../../domain/model.ts';
import { schoolArt } from './spell-catalog.ts';
import { icon } from '../../ui/ui.ts';

export type CatalogEffect = (string | string[][])[];

export interface CatalogCard {
  title: string;
  school?: string;
  portrait?: string;
  subtitle: string;
  fields: [label: string, value: string, width?: 'full'][];
  effect: CatalogEffect;
  source?: string;
  sourceUrl?: string;
}

export interface CatalogPresentation {
  present: (card: CatalogCard) => void;
  stop: () => void;
  isPresenting: () => boolean;
}

export const catalogSearch = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .trim();

export function catalogPortrait(portrait?: string) {
  return `<span class="catalog-portrait" aria-hidden="true">${validPortrait(portrait) ? `<img src="${e(portrait)}" loading="lazy" decoding="async" alt="">` : icon('image')}</span>`;
}

export function catalogRow(
  action: string,
  id: string,
  name: string,
  description: string,
  art: string,
) {
  return `<li><button type="button" class="catalog-row" ${action}="${e(id)}" aria-label="${e(name)}" title="${e(name)}">
    ${art}<span class="catalog-row-text"><strong data-user-text>${e(name)}</strong>
    <small data-user-text>${e(description)}</small></span></button></li>`;
}

export function catalogResultCount(count: number, label = 'Risultati') {
  return `<p class="catalog-result-count" role="status">${count} ${e(label.toLocaleLowerCase())}</p>`;
}

export function catalogCardHTML(card: CatalogCard) {
  return `<header class="catalog-card-heading">${card.school ? schoolArt(card.school) : catalogPortrait(card.portrait)}
    <div><h3 data-user-text>${e(card.title)}</h3><span data-user-text>${e(card.subtitle)}</span></div>
  </header>
  ${card.fields.length ? `<dl class="catalog-fields">${card.fields.map(([label, value, width]) => `<div${width === 'full' ? ' class="catalog-field-full"' : ''}><dt>${e(label)}</dt><dd data-user-text>${e(value)}</dd></div>`).join('')}</dl>` : ''}
  ${card.effect.map(effectBlockHTML).join('')}
  ${card.source ? (card.sourceUrl && /^https?:\/\//i.test(card.sourceUrl) ? `<a href="${e(card.sourceUrl)}" target="_blank" rel="noopener noreferrer" data-user-text>${e(card.source)}</a>` : `<small data-user-text>${e(card.source)}</small>`) : ''}`;
}

function effectBlockHTML(block: CatalogEffect[number]) {
  if (typeof block === 'string')
    return `<p class="catalog-card-text" data-user-text>${e(block)}</p>`;
  const [header, ...rows] = block;
  return `<div class="catalog-table-scroll"><table class="catalog-table" data-user-text>
    <thead><tr>${header.map((cell) => `<th scope="col">${e(cell)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
