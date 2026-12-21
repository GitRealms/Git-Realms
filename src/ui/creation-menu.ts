import { creationTools } from './ui.ts';
import { tr } from './i18n.ts';
import type { Tool } from '../domain/types.ts';

/** Native popovers stay above the canvas and dismiss on outside click or Escape. */
function mountPopoverMenu(trigger: HTMLButtonElement, menu: HTMLElement, side: 'right' | 'below') {
  const items = [...menu.querySelectorAll<HTMLButtonElement>('button')];
  let openingFocus: 'first' | 'last' | null = null;
  const isOpen = () => menu.matches(':popover-open');
  const close = () => {
    const open = isOpen();
    if (open) menu.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    return open;
  };
  menu.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open') return;
    const rect = trigger.getBoundingClientRect();
    const height = items.length * 42 + 14;
    menu.style.left = `${Math.max(8, Math.min(side === 'right' ? rect.right + 8 : rect.left, window.innerWidth - 256))}px`;
    menu.style.top = `${Math.max(8, Math.min(side === 'right' ? rect.top : rect.bottom + 6, window.innerHeight - height - 8))}px`;
    trigger.setAttribute('aria-expanded', 'true');
    queueMicrotask(() => {
      if (isOpen() && !menu.contains(document.activeElement)) {
        const target =
          openingFocus === 'last'
            ? items.at(-1)!
            : openingFocus === 'first'
              ? items[0]
              : items.find((item) => item.getAttribute('aria-checked') === 'true') || items[0];
        target.focus();
      }
      openingFocus = null;
    });
  });
  menu.addEventListener('toggle', () => {
    trigger.setAttribute('aria-expanded', String(isOpen()));
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (!isOpen() || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      trigger.focus();
    },
    true,
  );
  menu.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = current;
    if (event.key === 'ArrowDown') next = (current + 1) % items.length;
    else if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Tab') {
      close();
      return;
    } else return;
    event.preventDefault();
    items[next].focus();
  });
  trigger.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    openingFocus = event.key === 'ArrowUp' ? 'last' : 'first';
    menu.showPopover();
    (event.key === 'ArrowUp' ? items.at(-1)! : items[0]).focus();
  });
  window.addEventListener('resize', close);
  return { close, isOpen };
}
export function mountTopMenus() {
  for (const trigger of document.querySelectorAll<HTMLButtonElement>('[data-menu-target]')) {
    const menu = document.getElementById(trigger.dataset.menuTarget!)!;
    const control = mountPopoverMenu(trigger, menu, 'below');
    menu.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[data-action]')) control.close();
    });
  }
}
export function mountCreationMenu() {
  const controls = [
    { trigger: '#create-element', menu: '#create-menu', label: 'Aggiungi pin' },
    { trigger: '#create-area', menu: '#create-area-menu', label: 'Aggiungi area' },
  ].map((group) => {
    const trigger = document.querySelector<HTMLButtonElement>(group.trigger)!;
    const menu = document.querySelector<HTMLElement>(group.menu)!;
    return { ...group, trigger, menu, control: mountPopoverMenu(trigger, menu, 'right') };
  });
  return {
    close: () => controls.map((g) => g.control.close()).some(Boolean),
    isOpen: () => controls.some((g) => g.control.isOpen()),
    update(tool: Tool) {
      for (const { trigger, menu, label } of controls) {
        const active = creationTools.find(
          (item) => item.id === tool && menu.querySelector(`[data-tool="${item.id}"]`),
        );
        trigger.classList.toggle('active', !!active);
        trigger.title = active ? `${tr(label)} · ${tr(active.label)}` : tr(label);
        for (const item of menu.querySelectorAll<HTMLElement>('[data-tool]'))
          item.setAttribute('aria-checked', String(item.dataset.tool === tool));
      }
    },
  };
}
