import { CopyResponse, FailureResponse } from '../../../core/api/models';

export const REASONS: Record<CopyResponse['reason'], string> = {
  HAND: 'Hecha a mano',
  EVENING: 'Al acabar una partida',
  DAY: 'La de ese día',
  LONG: 'En mitad de una partida',
  UPDATE: 'Antes de actualizar',
  STOP: 'Al apagar',
  RESTORE: 'Antes de volver atrás',
};

const UNITS = ['bytes', 'kB', 'MB', 'GB', 'TB'];
const STEP = 1024;

/** "214 MB", with one decimal only when it is small. */
export function sizeOf(bytes: number): { value: number; unit: string } {
  const power = Math.min(UNITS.length - 1, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
  const value = bytes / STEP ** power;
  return {
    value: value < 10 && power > 0 ? Math.round(value * 10) / 10 : Math.round(value),
    unit: UNITS[power],
  };
}

/** The names of what is in the addresses of the requests, the longest ones first. */
const THINGS: [RegExp, string][] = [
  [/control/, 'la puerta de los scripts'],
  [/copies/, 'las copias'],
  [/failures/, 'los fallos'],
  [/token-images/, 'una imagen de ficha'],
  [/images|pieces\/pictures|picture|portrait|face/, 'una imagen'],
  [/atlas/, 'el mapa del mundo'],
  [/maps\/.*fog/, 'la niebla'],
  [/arrivals/, 'los enemigos en el mapa'],
  [/maps/, 'un mapa'],
  [/table/, 'la mesa'],
  [/heroes\/.*rolls|rolls|roll-requests|casts/, 'una tirada'],
  [/heroes|characters/, 'un personaje'],
  [/encounters/, 'un encuentro'],
  [/monsters/, 'un monstruo'],
  [/catalogue|entries/, 'el catálogo'],
  [/ties/, 'una relación'],
  [/notes/, 'una nota'],
  [/stage/, 'una escena'],
  [/pages|story|secrets|search/, 'una página'],
  [/invitation/, 'una invitación'],
  [/campaigns/, 'una campaña'],
  [/account|session|password|sign-ups|email-links/, 'una cuenta'],
  [/status/, 'el estado del servidor'],
];

const VERBS: Record<string, string> = {
  GET: 'Abrir',
  POST: 'Añadir algo a',
  PUT: 'Cambiar',
  PATCH: 'Cambiar',
  DELETE: 'Borrar',
  LIVE: 'Hacer algo en',
};

const PAGES: [RegExp, string][] = [
  [/mesa/, 'En la mesa'],
  [/mapa/, 'En el mapa del mundo'],
  [/relaciones/, 'En las relaciones'],
  [/personaje/, 'En una ficha de personaje'],
  [/estado/, 'En «Cómo va Taverna»'],
  [/pagina|secretos|notas/, 'En una página de la campaña'],
  [/:id/, 'En la campaña'],
];

/** What somebody was doing when it failed. When it cannot be known, what the server says about itself. */
export function whatFailed({ side, doing }: Pick<FailureResponse, 'side' | 'doing'>): string {
  if (side === 'BROWSER') {
    return PAGES.find(([mark]) => mark.test(doing))?.[1] ?? 'En el navegador';
  }
  const [, method = '', address = ''] = /^([A-Z]+) (\S+)$/.exec(doing) ?? [];
  const verb = VERBS[method];
  const thing = THINGS.find(([mark]) => mark.test(address))?.[1];
  return verb && thing ? `${verb} ${thing}` : doing;
}
