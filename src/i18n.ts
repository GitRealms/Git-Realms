import { english } from './i18n-en.ts';

export type Language = 'it' | 'en';
let language: Language = 'it';
export const getLanguage = () => language;

export function translate(text: string, locale: Language): string {
  if (locale === 'it') return text;
  const key = text.trim(),
    exact = english.get(key);
  let value = exact;
  if (!value) {
    const patterns: [RegExp, (...parts: string[]) => string][] = [
      [
        /^Materiale della scheda mancante: (.+)$/,
        (_m, path) => `Missing profile material: ${path}`,
      ],
      [/^(.*) \(([A-Z])\)$/, (_m, label, shortcut) => `${translate(label, 'en')} (${shortcut})`],
      [
        /^(Annulla|Ripristina): (.*)$/,
        (_m, action, label) => `${translate(action, 'en')}: ${translate(label, 'en')}`,
      ],
      [/^SORGENTE · (.*)$/, (_m, name) => `SOURCE · ${name}`],
      [
        /^Cartella sorgente: (.*)\. Premi Apri campagna per consultarla\.$/,
        (_m, name) => `Source folder: ${name}. Use Open campaign to browse it.`,
      ],
      [/^«(.*)» aperta\. (.*)$/, (_m, name, rest) => `“${name}” opened. ${translate(rest, 'en')}`],
      [
        /^(\d+) mappe · Tutto resta sul tuo dispositivo\.$/,
        (_m, n) => `${n} maps · Everything stays on your device.`,
      ],
      [/^(\d+) \/ (\d+) mappe$/, (_m, n, total) => `${n} / ${total} maps`],
      [
        /^(· )?(\d+) cartelle disponibili$/,
        (_m, prefix, n) => `${prefix || ''}${n} folders available`,
      ],
      [
        /^(Rivela|Apri o chiudi) (.+)$/,
        (_m, action, name) => `${action === 'Rivela' ? 'Reveal' : 'Open or close'} ${name}`,
      ],
      [
        /^(Stanze|Animazioni) \((\d+)\)$/,
        (_m, kind, n) => `${kind === 'Stanze' ? 'Rooms' : 'Animations'} (${n})`,
      ],
      [
        /^(.*) · (Giorno \/ Notte|Giorno|Notte)$/,
        (_m, name, phase) => `${name} · ${translate(phase, 'en')}`,
      ],
      [/^CA (\d+) · (.*)$/, (_m, ac, rest) => `AC ${ac} · ${translate(rest, 'en')}`],
      [/^(\d+\/\d+) PF · Solo Master$/, (_m, hp) => `${hp} HP · GM only`],
      [/^Bottino · Solo Master$/, () => 'Loot · GM only'],
      [/^([+-]?\d+) PF$/, (_m, n) => `${n} HP`],
      [
        /^(Visibile nella zona esplorata|Solo Master) · (\d+)% della mappa$/,
        (_m, mode, n) => `${translate(mode, 'en')} · ${n}% of the map`,
      ],
      [
        /^La linea tracciata misura (.*) pixel\. Qual è la lunghezza reale di un quadretto\?$/,
        (_m, n) => `The line measures ${n} pixels. What is the real-world length of one square?`,
      ],
      [
        /^Vista Master e Player ruotata di (.*)°\.$/,
        (_m, n) => `GM and Player view rotated to ${n}°.`,
      ],
      [
        /^Nessun file in (.*)\/\. Aggiungi immagini dal pulsante qui sotto\.$/,
        (_m, folder) => `No files in ${folder}/. Add images using the button below.`,
      ],
      [
        /^(In TV|Punto):? (.*)$/,
        (_m, prefix, name) => `${prefix === 'In TV' ? 'On TV:' : 'Point'} ${name}`,
      ],
      [
        /^(Animazione mancante|Immagine mancante): (.*)$/,
        (_m, kind, path) =>
          `${kind === 'Animazione mancante' ? 'Missing animation' : 'Missing image'}: ${path}`,
      ],
      [
        /^Manca (.*)\. Ripristina il PNG della nebbia prima di aprire la campagna\.$/,
        (_m, path) => `Missing ${path}. Restore the fog PNG before opening the campaign.`,
      ],
      [
        /^(Elenco|Campo|Identificatore|Coordinate|PF o CA) (.*) non valid[oaie]+(.*)$/,
        (_m, kind, field, tail) =>
          `Invalid ${kind === 'PF o CA' ? 'HP or AC' : kind === 'Campo' ? 'field' : kind === 'Elenco' ? 'list' : kind === 'Coordinate' ? 'coordinates' : 'identifier'} ${field}${tail}`,
      ],
      [
        /^(Coordinate|Identificatore|PF o CA) non valid[oaie]+ in (.*)$/,
        (_m, kind, field) =>
          `Invalid ${kind === 'Coordinate' ? 'coordinates' : kind === 'Identificatore' ? 'identifier' : 'HP or AC'} in ${field}`,
      ],
    ];
    for (const [pattern, render] of patterns) {
      const match = key.match(pattern);
      if (match) {
        value = render(...match);
        break;
      }
    }
  }
  if (!value) return text;
  return text.replace(key, () => value!);
}
export const tr = (text: string) => translate(text, language);

const protectedContainers =
  '[data-user-text],#notes-preview:not([data-i18n]),textarea,.requirement';
const protectedDirect =
  '#campaign-name,#map-select option,.pin-card strong,.pin-card p,.entity-select>span,.popover-heading h3,.library-choice strong,.library-choice small,.map-card strong,.media-card strong';
const texts = new WeakMap<Text, { source: string; rendered: string }>();
const attributes = new WeakMap<Element, Map<string, { source: string; rendered: string }>>();
const attributeNames = ['title', 'placeholder', 'aria-label', 'alt'];
function authored(element: Element) {
  return (
    !element.closest('[data-i18n]') &&
    (!!element.closest(protectedContainers) || element.matches(protectedDirect))
  );
}
function textNode(node: Text) {
  const parent = node.parentElement;
  if (
    !parent ||
    parent.closest('script,style,code,pre,option[value=it],option[value=en]') ||
    authored(parent)
  )
    return;
  const previous = texts.get(node),
    source = previous && node.data === previous.rendered ? previous.source : node.data;
  const rendered =
    language === 'en' &&
    source.trim() === 'Annulla' &&
    parent.closest('#modal button,#journal-drawer button,.journal-dialog button')
      ? source.replace('Annulla', 'Cancel')
      : translate(source, language);
  texts.set(node, { source, rendered });
  if (node.data !== rendered) node.data = rendered;
}
function elementAttributes(element: Element) {
  if (element.closest('[data-user-text]')) return;
  let saved = attributes.get(element);
  if (!saved) {
    saved = new Map();
    attributes.set(element, saved);
  }
  for (const name of attributeNames) {
    const current = element.getAttribute(name);
    if (current === null) continue;
    const previous = saved.get(name),
      source = previous && current === previous.rendered ? previous.source : current,
      rendered = translate(source, language);
    saved.set(name, { source, rendered });
    if (current !== rendered) element.setAttribute(name, rendered);
  }
  if (element.id === 'language-select') (element as HTMLSelectElement).value = language;
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    textNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const element = root as Element;
  elementAttributes(element);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.nodeType === Node.TEXT_NODE) textNode(node as Text);
    else elementAttributes(node as Element);
  }
}
export function setLanguage(next: Language, persist = true) {
  language = next;
  if (persist)
    try {
      localStorage.setItem('gitrealms-language', next);
    } catch {
      /* The app still works with a session-only preference. */
    }
  document.documentElement.lang = next;
  document.title =
    new URLSearchParams(location.search).get('view') === 'player'
      ? 'GitRealms · Player'
      : next === 'en'
        ? 'GitRealms · Game Master’s table'
        : 'GitRealms · Il tavolo del Master';
  walk(document.body);
  document.dispatchEvent(new CustomEvent('gitrealms-language', { detail: next }));
}
export function installTranslations() {
  try {
    language = localStorage.getItem('gitrealms-language') === 'en' ? 'en' : 'it';
  } catch {
    language = 'it';
  }
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') textNode(record.target as Text);
      else if (record.type === 'attributes') elementAttributes(record.target as Element);
      else record.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: attributeNames,
  });
  document.addEventListener('change', (event) => {
    const node = event.target as HTMLSelectElement;
    if (node.id === 'language-select') setLanguage(node.value === 'en' ? 'en' : 'it');
  });
  window.addEventListener('storage', (event) => {
    if (event.key === 'gitrealms-language')
      setLanguage(event.newValue === 'en' ? 'en' : 'it', false);
  });
  setLanguage(language, false);
}
