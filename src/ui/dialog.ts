import { layoutDrawer, mountDrawer } from './drawer.ts';
import { escapeHTML } from '../domain/model.ts';
import { icon } from './ui.ts';

// Legacy wide arguments remain compatible; drawer expansion is now an explicit user choice.
export type ShowDialog = (title: string, content: string, actions: string, wide?: boolean) => void;

/** Bind lifetime handlers once, independently of form clicks and dialog replacements. */
export function createDialog(modal: HTMLDialogElement): ShowDialog {
  mountDrawer(modal);
  return (title, content, actions) => {
    if (modal.open) modal.dispatchEvent(new Event('dialogreplace'));
    modal.innerHTML = `<form id="dialog-form"><div class="dialog-heading"><h2 id="modal-title">${escapeHTML(title)}</h2><button class="icon-button" type="button" data-action="close-modal" aria-label="Chiudi">${icon('close')}</button></div>${content}<div class="dialog-actions">${actions}</div></form>`;
    layoutDrawer(modal);
    if (!modal.open) modal.showModal();
  };
}
