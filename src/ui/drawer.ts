import { icon } from './ui.ts';
import { tr } from './i18n.ts';

/** A shared frame preserves forms, handlers and drafts while only the body scrolls. */
export function layoutDrawer(dialog: HTMLDialogElement) {
  const frame =
    dialog.querySelector<HTMLFormElement>(':scope > form') || document.createElement('div');
  const heading = (frame.parentElement ? frame : dialog).querySelector<HTMLElement>(
    ':scope > header, :scope > .dialog-heading',
  )!;
  const container = frame.parentElement ? frame : dialog;
  const actions =
    container.querySelector<HTMLElement>(':scope > .dialog-actions, :scope > footer') ||
    document.createElement('footer');
  heading.classList.add('drawer-heading', 'panel-heading');
  const title = heading.querySelector('h2')!;
  title.id ||= 'journal-choice-title';
  dialog.setAttribute('aria-labelledby', title.id);
  actions.classList.add('drawer-actions', 'panel-footer');
  const body = document.createElement('div');
  body.className = 'drawer-body panel-body';
  for (const node of [...container.childNodes])
    if (node !== heading && node !== actions) body.append(node);
  frame.classList.add('drawer-layout');
  frame.replaceChildren(heading, body, actions);
  dialog.replaceChildren(frame);
  const expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'icon-button drawer-expand';
  expand.dataset.drawerExpand = 'true';
  expand.innerHTML = icon('fit');
  const label = () => {
    expand.title = tr(
      dialog.classList.contains('expanded') ? 'Riduci la scheda' : 'Espandi la scheda',
    );
    expand.setAttribute('aria-label', expand.title);
    expand.setAttribute('aria-expanded', String(dialog.classList.contains('expanded')));
  };
  label();
  heading.insertBefore(expand, heading.lastElementChild);
  expand.addEventListener('click', () => {
    dialog.classList.toggle('expanded');
    label();
  });
  positionDrawer(dialog);
}

function positionDrawer(dialog: HTMLDialogElement) {
  const editor = document.querySelector<HTMLElement>('.editor');
  const rect = editor?.getBoundingClientRect();
  const style = editor && getComputedStyle(editor);
  const border = (side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
    style ? parseFloat(style[`border${side}Width`]) || 0 : 0;
  const bounds =
    rect && rect.width > 0 && rect.height >= 160
      ? {
          top: rect.top + border('Top'),
          right: rect.right - border('Right'),
          height: rect.height - border('Top') - border('Bottom'),
          width: rect.width - border('Left') - border('Right'),
        }
      : { top: 0, right: innerWidth, height: innerHeight, width: innerWidth };
  dialog.style.setProperty('--drawer-top', `${bounds.top}px`);
  dialog.style.setProperty('--drawer-right', `${Math.max(0, innerWidth - bounds.right)}px`);
  dialog.style.setProperty('--drawer-height', `${bounds.height}px`);
  dialog.style.setProperty('--drawer-max-width', `${bounds.width}px`);
}

export function mountDrawer(dialog: HTMLDialogElement) {
  dialog.classList.add('dm-drawer', 'panel-frame');
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  let observed: Element | null = null;
  const observer = new ResizeObserver(() => {
    if (dialog.open) positionDrawer(dialog);
  });
  const watchEditor = () => {
    const editor = document.querySelector('.editor');
    if (editor === observed) return;
    observer.disconnect();
    if (editor) observer.observe(editor);
    observed = editor;
  };
  const position = () => {
    if (dialog.open) {
      watchEditor();
      positionDrawer(dialog);
    }
  };
  dialog.addEventListener('beforetoggle', () => {
    watchEditor();
    positionDrawer(dialog);
  });
  watchEditor();
  window.addEventListener('resize', position);
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    observer.disconnect();
    window.removeEventListener('resize', position);
  });
}
