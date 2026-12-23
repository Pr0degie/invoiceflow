import { useSyncExternalStore } from "react";

/**
 * Hands the address from the register form to the "check your inbox" screen.
 * sessionStorage instead of `?email=`: a URL ends up in the browser history and
 * in proxy and access logs. It survives a reload and is gone with the tab.
 */
const KEY = "invoiceflow.pending-email";

export function savePendingEmail(email: string) {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage blocked: the screen falls back to its text without the address
    // and asks for it before resending.
  }
}

function readPendingEmail(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

// Nothing changes the value while the screen is open
const subscribe = () => () => {};

/** Empty on the server and until hydration, then the stored address. */
export function usePendingEmail(): string {
  return useSyncExternalStore(subscribe, readPendingEmail, () => "");
}
