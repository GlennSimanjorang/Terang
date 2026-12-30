import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./icons";

const moreIcon = "M5 12h.8M11.6 12h.8M18.2 12h.8";

export function RowActionMenu({ label, children, vertical = false }: { label: string; children: ReactNode; vertical?: boolean }) {
  const id = useId();
  const anchor = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      menu.current?.hidePopover();
    };
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, [open]);

  function show(last = false) {
    const element = menu.current;
    const trigger = anchor.current;
    if (!element || !trigger || element.matches(":popover-open")) return;
    element.showPopover({ source: trigger });
    const rect = trigger.getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    element.style.left = Math.max(8, Math.min(rect.right - width, document.documentElement.clientWidth - width - 8)) + "px";
    const below = rect.bottom + 5;
    const above = rect.top - height - 5;
    element.style.top = Math.max(8, below + height <= window.innerHeight - 8 ? below : above) + "px";
    const buttons = [...element.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter(button => !(button instanceof HTMLButtonElement && button.disabled));
    if (buttons.length) buttons[last ? buttons.length - 1 : 0]?.focus({ preventScroll: true });
    else element.focus({ preventScroll: true });
  }

  function hide(restore = false) {
    menu.current?.hidePopover();
    if (restore) anchor.current?.focus({ preventScroll: true });
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .filter(button => !(button instanceof HTMLButtonElement && button.disabled));
    const index = buttons.findIndex(button => button === document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide(true);
      return;
    }
    if (event.key === "Tab") {
      hide(true);
      return;
    }
    const next = { ArrowUp: (index + buttons.length - 1) % buttons.length, ArrowDown: (index + 1) % buttons.length, Home: 0, End: buttons.length - 1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      buttons[next]?.focus({ preventScroll: true });
    }
  }

  return <>
    <button ref={anchor} type="button" aria-label={label} title={label}
      className={vertical ? "cms-user-menu-trigger is-vertical" : "cms-user-menu-trigger"}
      aria-haspopup="menu" aria-expanded={open} aria-controls={id}
      onClick={() => menu.current?.matches(":popover-open") ? hide() : show()}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          show(event.key === "ArrowUp");
        }
      }}><Icon path={moreIcon} size={20} /></button>
    <div ref={menu} id={id} popover="auto" role="menu" tabIndex={-1} aria-label={label} className="cms-user-menu"
      onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))} onKeyDown={handleKeys}
      onClick={event => {
        if (event.target instanceof Element && event.target.closest('[role="menuitem"]')) hide(true);
      }}>
      {children}
    </div>
  </>;
}
