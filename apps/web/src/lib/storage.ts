/** Small wrapper around localStorage that never throws (private mode, quotas, SSR). */
const TOKEN_KEY = 'crypt-brawl.token';
const NAME_KEY = 'crypt-brawl.name';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the player just won't be remembered.
  }
}

export const storage = {
  getToken: () => read(TOKEN_KEY),
  setToken: (token: string | null) => write(TOKEN_KEY, token),
  getName: () => read(NAME_KEY) ?? '',
  setName: (name: string) => write(NAME_KEY, name),
};

/** Room code from an invite link (`?room=ABCDE`), if any. */
export function roomFromUrl(): string | null {
  const code = new URLSearchParams(window.location.search).get('room');
  return code ? code.trim().toUpperCase() : null;
}

/** Keeps the address bar in sync with the current room, so links and reloads work. */
export function setRoomInUrl(code: string | null): void {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  if (url.href !== window.location.href) window.history.replaceState(null, '', url);
}
