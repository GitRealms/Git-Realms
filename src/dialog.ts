import { escapeHTML } from './model.ts';
import { icon } from './ui.ts';

export type ShowDialog = (title: string, content: string, actions: string, wide?: boolean) => void;

/** Bind lifetime handlers once, independently of form clicks and dialog replacements. */
export function createDialog(modal: HTMLDialogElement): ShowDialog {
  modal.addEventListener('cancel', (event) => {
    event.preventDefault(); // Drafts close only through explicit controls, never Escape/backdrop.
  });
  return (title, content, actions, wide = false) => {
    modal.classList.toggle('wide', wide);
    if (modal.open) modal.dispatchEvent(new Event('dialogreplace'));
    modal.innerHTML = `<form id="dialog-form"><div class="dialog-heading"><h2 id="modal-title">${escapeHTML(title)}</h2><button class="icon-button" type="button" data-action="close-modal" aria-label="Chiudi">${icon('close')}</button></div>${content}<div class="dialog-actions">${actions}</div></form>`;
    if (!modal.open) modal.showModal();
  };
}
