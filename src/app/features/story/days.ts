/** From "2027-01-09" to a date that is that day here, and not the evening before in another part of the world. */
export const asDate = (day: string): Date => new Date(`${day}T12:00:00`);

const LONG = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const WITH_YEAR = new Intl.DateTimeFormat('es', {
  ...{ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
});

/** "sábado, 9 de enero". The year is only there when it is another one. */
export function longDay(day: string, now = new Date()): string {
  const date = asDate(day);
  return (date.getFullYear() === now.getFullYear() ? LONG : WITH_YEAR).format(date);
}

/** Today in this device, as the server writes the days. */
export const today = (now = new Date()): string => now.toLocaleDateString('sv');
