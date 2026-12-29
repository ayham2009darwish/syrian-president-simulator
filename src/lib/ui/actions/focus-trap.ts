/**
 * Accessible modal focus management (one place, reused by every dialog we own).
 *
 * A blocking overlay used to leave the game shell keyboard-reachable: a
 * keyboard-only player could Tab to the (visually hidden) end-turn control
 * beneath the fail screen and keep playing. This action moves focus into the
 * dialog on mount, traps Tab/Shift+Tab inside it, and restores the previously
 * focused element on close. Pair it with role="dialog", aria-modal="true" and
 * an aria-label on the dialog element.
 */
const FOCUSABLE =
  'a[href], area[href], summary, input:not([disabled]):not([type="hidden"]), select:not([disabled]), ' +
  'textarea:not([disabled]), button:not([disabled]), iframe, object, embed, ' +
  '[contenteditable="true"], [tabindex]:not([tabindex="-1"])';

// A nested dialog (including a native <dialog> inside a sheet) owns Tab.
const activeTraps: HTMLElement[] = [];

export interface FocusTrapOptions {
  /** Trapping can be switched off while the dialog is inert (e.g. behind a
      higher alert modal). */
  enabled?: boolean;
}

export function focusTrap(
  node: HTMLElement,
  options: FocusTrapOptions = {}
): { update: (next: FocusTrapOptions) => void; destroy: () => void } {
  let enabled = options.enabled ?? true;
  const previouslyFocused =
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  let frame = 0;
  let resumeAt: HTMLElement | null = null;

  function isVisibleFocusable(el: HTMLElement): boolean {
    return (
      el.tabIndex >= 0 &&
      !el.matches(':disabled') &&
      !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === 'visible'
    );
  }

  function getFocusable(): HTMLElement[] {
    const own = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      isVisibleFocusable
    );
    // A native modal makes everything outside it implicitly inert.
    if (typeof document === 'undefined' || node.matches('dialog[open]')) return own;
    const exemptRoots = Array.from(
      document.querySelectorAll<HTMLElement>('[data-focus-trap-exempt]')
    );
    const exempt = exemptRoots.flatMap((root) =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisibleFocusable)
    );
    return exempt.length > 0 ? [...own, ...exempt] : own;
  }

  function focusFirst(): void {
    if (activeTraps.at(-1) !== node || !node.isConnected) return;
    if (resumeAt && node.contains(resumeAt) && isVisibleFocusable(resumeAt)) {
      resumeAt.focus();
      resumeAt = null;
      return;
    }
    const target = node.querySelector<HTMLElement>('[data-autofocus]') ?? getFocusable()[0];
    if (target) {
      target.focus({ preventScroll: true });
      return;
    }
    if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
    node.focus({ preventScroll: true });
  }

  function onKeydown(event: KeyboardEvent): void {
    if (!enabled || activeTraps.at(-1) !== node || event.key !== 'Tab') return;
    const focusable = getFocusable();
    if (focusable.length === 0) {
      event.preventDefault();
      if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
      node.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeEl = document.activeElement as HTMLElement | null;
    const inside = activeEl
      ? node.contains(activeEl) || Boolean(activeEl.closest('[data-focus-trap-exempt]'))
      : false;
    if (event.shiftKey) {
      if (!inside || activeEl === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || activeEl === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function activate(): void {
    activeTraps.push(node);
    document.addEventListener('keydown', onKeydown, true);
    // Wait one frame so the dialog's reactive content exists before focusing.
    frame = requestAnimationFrame(focusFirst);
  }

  function deactivate(): void {
    const index = activeTraps.lastIndexOf(node);
    if (index >= 0) activeTraps.splice(index, 1);
    document.removeEventListener('keydown', onKeydown, true);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  if (enabled) activate();

  return {
    update(next: FocusTrapOptions) {
      const nextEnabled = next.enabled ?? true;
      if (nextEnabled === enabled) return;
      enabled = nextEnabled;
      if (enabled) activate();
      else {
        const active = document.activeElement;
        if (active instanceof HTMLElement && node.contains(active)) resumeAt = active;
        deactivate();
      }
    },
    destroy() {
      deactivate();
      if (enabled && previouslyFocused?.isConnected && !previouslyFocused.closest('[inert]')) previouslyFocused.focus();
    },
  };
}
