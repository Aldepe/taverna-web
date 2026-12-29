const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const WORDS = new Intl.RelativeTimeFormat('es', { numeric: 'always' });

/** "dentro de 6 días", rounding down so that nobody counts on time that is not there. */
export function howLong(until: string | undefined, now = Date.now()): string {
  const left = until ? Date.parse(until) - now : 0;
  if (left >= DAY) {
    return WORDS.format(Math.floor(left / DAY), 'day');
  }
  return left >= HOUR
    ? WORDS.format(Math.floor(left / HOUR), 'hour')
    : WORDS.format(Math.max(1, Math.floor(left / MINUTE)), 'minute');
}
