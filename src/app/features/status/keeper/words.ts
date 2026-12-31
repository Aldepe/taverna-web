import { CopyResponse, FailureResponse, LogLineResponse } from '../../../core/api/models';

export const REASONS: Record<CopyResponse['reason'], string> = {
  HAND: 'Hecha a mano',
  EVENING: 'Al acabar una partida',
  DAY: 'La de ese día',
  LONG: 'En mitad de una partida',
  UPDATE: 'Antes de actualizar',
  STOP: 'Al apagar',
  RESTORE: 'Antes de volver atrás',
};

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

/** "una página", "un mapa": each thing that can be deleted, in the middle of a sentence. */
const DELETED: Record<NonNullable<LogLineResponse['kind']>, string> = {
  CAMPAIGN: 'la campaña',
  PAGE: 'una página',
  PIECE: 'una parte de una página',
  NOTE: 'una nota',
  TIE: 'una relación',
  MAP: 'un mapa',
  WORLD_MAP: 'un mapa del mundo',
  CHARACTER: 'un personaje',
  ENTRY: 'algo suyo del catálogo',
  IMAGE: 'una imagen de ficha',
};

/** A line of the log, as a sentence. The names of what is deleted in the campaigns of others do not come. */
export function whatHappened({ what, who, campaign, kind, about, times }: LogLineResponse): string {
  const place = campaign ? ` en «${campaign}»` : '';
  const thing = `${kind ? DELETED[kind] : 'algo'}${about ? ` («${about}»)` : ''}`;
  const again = times > 1 ? ` ${times} veces` : '';
  switch (what) {
    case 'CAME_IN':
      return `${who} ha entrado`;
    case 'SIGNED_IN':
      return `${who} ha iniciado sesión`;
    case 'WRONG_PASSWORD':
      return who
        ? `Alguien ha fallado la contraseña de ${who}${again}`
        : `Alguien ha probado con un correo que no tiene cuenta${again}`;
    case 'PASSWORD_CHANGED':
      return `${who} ha cambiado su contraseña`;
    case 'PASSWORD_RESET':
      return `${who} ha puesto otra contraseña con un enlace`;
    case 'ACCOUNT_CREATED':
      return `${who} ha creado su cuenta`;
    case 'ACCOUNT_DELETED':
      return `${who} ha borrado su cuenta`;
    case 'JOINED':
      return `${who} se ha unido a «${campaign}»`;
    case 'LEFT':
      return `${who} ha dejado «${campaign}»`;
    case 'TAKEN_OUT':
      return `${who} ha quitado a ${about ?? 'alguien'} de «${campaign}»`;
    case 'THROWN_AWAY':
      return `${who} ha borrado ${thing}${place}`;
    case 'BROUGHT_BACK':
      return `${who} ha devuelto ${thing}${place}`;
    case 'DELETED_FOR_GOOD':
      return `${who} ha borrado para siempre ${thing}${place}`;
    case 'CAMPAIGN_SAVED':
      return `${who} ha guardado «${campaign}» en un archivo`;
    case 'CAMPAIGN_BROUGHT':
      return `${who} ha traído «${campaign}» de un archivo`;
    case 'CAMPAIGN_RECOVERED':
      return `${who} ha recuperado «${campaign}» de una copia`;
  }
}
