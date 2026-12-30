const KEY = "after-login";

/** Only allow paths inside this app, never "//evil.example" or absolute URLs. */
export const safePath = (path: string | null) =>
  path && /^\/(?![/\\])/.test(path) ? path : "/";

export const rememberDestination = (path: string | null) =>
  sessionStorage.setItem(KEY, safePath(path));

export function takeDestination() {
  const path = safePath(sessionStorage.getItem(KEY));
  sessionStorage.removeItem(KEY);
  return path;
}
