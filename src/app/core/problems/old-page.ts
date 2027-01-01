/** Each browser says it in its own way. */
const MISSING_FILE =
  /dynamically imported module|importing a module script failed|error loading dynamically/i;

/** What is remembered in this tab, so that a page that really is broken is not loaded for ever. */
const TRIED = 'taverna.loaded-again';
const A_MOMENT = 30_000;

/** The page was open before an update, and what it asks for has another name now. */
export const isAnOldPage = (error: unknown): boolean =>
  error instanceof Error && MISSING_FILE.test(error.message);

/** Goes to that address from the beginning, with the new version. Gives back whether it is going to. */
export function loadAgain(url: string): boolean {
  const last = Number(sessionStorage.getItem(TRIED) ?? 0);
  if (Date.now() - last < A_MOMENT) {
    return false;
  }
  sessionStorage.setItem(TRIED, String(Date.now()));
  location.assign(url);
  return true;
}
