/**
 * Pop-up wallets (Albedo, xBull) need two things that their libraries do not handle:
 *
 * - Browsers allow a pop-up only right after a click, and preparing a transaction takes seconds. So
 *   the person is asked to click once more when everything is ready.
 * - If the window is blocked or closed, the library waits for it forever. We watch the window.
 */
export interface Approval {
  walletName: string;
  approve: () => void;
  cancel: () => void;
}

let pending: Approval | null = null;
const listeners = new Set<() => void>();
const setPending = (next: Approval | null) => {
  pending = next;
  listeners.forEach((listener) => listener());
};

export const approvals = {
  current: () => pending,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** Resolves when the person clicks to open their wallet. `ApprovalDialog` shows the button. */
export function askToOpen(walletName: string): Promise<void> {
  pending?.cancel();
  return new Promise((resolve, reject) => {
    setPending({
      walletName,
      approve: () => { setPending(null); resolve(); },
      cancel: () => { setPending(null); reject(new Error("Cancelled. Nothing was signed.")); },
    });
  });
}

const CLOSE_CHECK_MS = 500;
/** A wallet closes its window just before its answer arrives. */
const GRACE_MS = 1500;

/** Runs a wallet call that opens a window, and fails if that window is blocked or closed early. */
export function watchPopup<T>(walletName: string, call: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const open = window.open;
    let timer: ReturnType<typeof setInterval> | undefined;
    const finish = () => {
      window.open = open;
      clearInterval(timer);
    };
    window.open = (...args) => {
      const popup = open.apply(window, args);
      window.open = open;
      if (!popup) {
        reject(new Error(`Your browser blocked the ${walletName} window. Allow pop-ups for this site, then try again.`));
        return popup;
      }
      timer = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(timer);
        setTimeout(() => reject(new Error(`The ${walletName} window was closed. Nothing was signed.`)), GRACE_MS);
      }, CLOSE_CHECK_MS);
      return popup;
    };
    call().then(resolve, reject).finally(finish);
  });
}
