/**
 * "Remember me": when unticked, the session ends when the browser is closed.
 * Supabase keeps the session in localStorage; we pair it with a sessionStorage
 * marker that the browser clears on close, and sign out if the marker is gone.
 */
const REMEMBER = "eb.remember";
const ALIVE = "eb.alive";

export function setRemember(on: boolean) {
  try {
    localStorage.setItem(REMEMBER, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function markSessionAlive() {
  try {
    sessionStorage.setItem(ALIVE, "1");
  } catch {
    /* ignore */
  }
}

/** True when the user chose not to be remembered and this is a new browser session. */
export function sessionShouldEnd(): boolean {
  try {
    return localStorage.getItem(REMEMBER) === "0" && sessionStorage.getItem(ALIVE) !== "1";
  } catch {
    return false;
  }
}
