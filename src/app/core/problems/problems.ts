import { HttpErrorResponse } from '@angular/common/http';
import {
  AccountProblem,
  ArchiveProblem,
  CopyProblem,
  AtlasProblem,
  CampaignProblem,
  CatalogueProblem,
  DiceProblem,
  EncounterProblem,
  HeroProblem,
  ImageProblem,
  StoryProblem,
  TabletopProblem,
} from '../api/models';

export type Reason =
  | AccountProblem
  | ArchiveProblem
  | CopyProblem
  | AtlasProblem
  | CampaignProblem
  | CatalogueProblem
  | DiceProblem
  | EncounterProblem
  | HeroProblem
  | ImageProblem
  | StoryProblem
  | TabletopProblem;

/** The server has said no to a command. Without a reason something has failed there, and it has a code. */
export class Refusal extends Error {
  constructor(
    readonly reason?: string,
    readonly code?: string,
  ) {
    super(reason);
  }
}

/** The connection was lost before the answer arrived, so nobody knows whether it was done. */
export class ConnectionLost extends Error {}

/** If the server gets a new reason, this does not compile until it has its words here. */
export const WORDS: Record<Reason, string> = {
  WRONG_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  WRONG_PASSWORD: 'La contraseña actual no es correcta.',
  ONLY_THE_KEEPER: 'Esto solo puede hacerlo quien tiene Taverna en su PC.',
  COPIES_NOT_POSSIBLE:
    'Esta Taverna no se ha abierto con start.bat, así que no puede hacer copias sola.',
  ALREADY_COPYING: 'Ya se está haciendo una copia. Espera a que acabe.',
  COPY_NOT_FOUND: 'Esa copia ya no está, o la campaña no está en ella.',
  NOT_IN_THE_TRASH: 'Esto ya no está en la papelera.',
  NOWHERE_TO_GO_BACK: 'El sitio donde estaba también se ha borrado. Devuelve eso primero.',
  FILE_NOT_FOUND: 'El archivo ya no está en Taverna. Solo espera una hora: envíalo otra vez.',
  FILE_NOT_VALID: 'Este archivo no es una campaña guardada con Taverna, o está dañado.',
  FILE_TOO_NEW:
    'La campaña se guardó con una versión de Taverna más nueva que esta. Hay que actualizar esta antes.',
  FILE_TOO_BIG: 'La campaña ocupa demasiado para ir en un archivo.',
  ANOTHER_ONE_IS_MOVING:
    'Ahora mismo se está guardando o trayendo otra campaña. Prueba dentro de un momento.',
  NO_ROOM: 'No queda sitio en el disco del PC donde está Taverna.',
  INVITATION_NEEDED:
    'Para crear una cuenta hace falta una invitación que funcione. Pide a tu DM un enlace nuevo.',
  LINK_NOT_VALID: 'Este enlace ya no sirve. Duran una hora y funcionan una sola vez.',
  EMAIL_TAKEN: 'Ya hay una cuenta con este correo. Entra con ella.',
  EMAIL_NOT_VALID: 'Este correo no parece correcto.',
  PASSWORD_TOO_SHORT: 'Necesita al menos 12 caracteres.',
  PASSWORD_TOO_LONG: 'Puede tener hasta 128 caracteres.',
  PASSWORD_TOO_EASY:
    'Es demasiado fácil de adivinar. Prueba con varias palabras que no tengan que ver contigo.',
  WITHOUT_MAIL: 'Esta Taverna no envía correos. Pide el enlace a quien la tiene en su PC.',
  MAIL_NOT_SENT:
    'El servidor de correo no ha aceptado el mensaje. Avisa a quien se encarga de Taverna.',
  NAME_NOT_VALID: 'El nombre está vacío o es demasiado largo.',
  DESCRIPTION_TOO_LONG: 'La descripción puede tener hasta 2000 caracteres.',
  CAMPAIGN_NOT_FOUND: 'Esta campaña no existe, o ya no estás en ella.',
  ONLY_THE_DM: 'Esto solo puede hacerlo quien dirige la campaña.',
  PLAYER_NOT_FOUND: 'Esta persona ya no está en la campaña.',
  DM_CANNOT_LEAVE: 'Una campaña no puede quedarse sin DM. Si ya no la quieres, bórrala.',
  STILL_A_DM: 'Todavía diriges alguna campaña. Bórrala antes de borrar la cuenta.',
  CHANGED_MEANWHILE:
    'La campaña ha cambiado desde que la abriste. Cierra esto para ver cómo está ahora.',
  INVITATION_NOT_VALID:
    'Esta invitación ya no sirve: ha caducado, se ha gastado o la han anulado. Pide otra a tu DM.',
  INVITATION_LIMITS: 'Una invitación dura de 1 a 30 días y sirve para entre 1 y 20 personas.',
  IMAGE_NOT_FOUND: 'Esta imagen ya no está.',
  NOT_AN_IMAGE: 'Este archivo no es una imagen que se pueda usar.',
  IMAGE_TOO_BIG: 'La imagen es demasiado grande.',
  IMAGE_NAME_NOT_VALID: 'El nombre de la imagen está vacío o es demasiado largo.',
  TOO_MANY_IMAGES: 'Esta campaña no puede tener más imágenes. Borra alguna antes.',
  MAP_NOT_FOUND: 'Este mapa ya no está en la mesa.',
  MAP_NAME_NOT_VALID: 'El nombre del mapa está vacío o es demasiado largo.',
  MAP_CHANGED: 'El mapa ha cambiado desde que lo abriste. Prueba otra vez.',
  GRID_NOT_VALID: 'Las casillas son demasiado pequeñas o demasiado grandes para este mapa.',
  PLACE_NOT_VALID: 'Ese sitio no está en el mapa.',
  TOKEN_NOT_FOUND: 'Esta ficha ya no está en el mapa.',
  TOKEN_NOT_VALID: 'La ficha necesita un nombre de hasta 40 caracteres.',
  TOKEN_OWNER_NOT_FOUND: 'Esta persona ya no está en la campaña.',
  NOT_YOUR_TOKEN: 'Esta ficha la lleva otra persona.',
  TOKEN_IN_ANOTHER_HAND: 'Otra persona tiene esta ficha en la mano.',
  NO_WAY_THERE: 'Por ahí no hay paso, o todavía no lo habéis visto.',
  NO_FOG: 'Este mapa no tiene niebla.',
  NOT_IN_PIECES: 'Hay que preparar la imagen del mapa antes de cubrirlo.',
  PIECES_NOT_VALID: 'La imagen del mapa no se ha podido preparar. Vuelve a intentarlo.',
  NOTHING_TO_SEE: 'Ahí no hay nada que ver, o todavía no.',
  AREA_NOT_VALID: 'Eso no es una parte de este mapa.',
  WALL_NOT_VALID: 'Una pared va de un sitio a otro.',
  WALL_NOT_FOUND: 'Esa pared ya no está.',
  TOKEN_CHANGED: 'Alguien ha sido más rápido con esta ficha.',
  CREATURE_ALREADY_HERE: 'Ya hay una ficha suya en este mapa.',
  NUMBERS_NOT_VALID: 'La clase de armadura va de 0 a 99, y la iniciativa de −50 a 50.',
  HEALTH_NOT_VALID: 'Los puntos de golpe van de 1 a 9999.',
  WITHOUT_HEALTH: 'Nadie ha apuntado cuántos puntos de golpe tiene.',
  STATE_NOT_VALID: 'Un estado puede durar de 1 a 100 asaltos.',
  NOTES_TOO_LONG: 'Los apuntes pueden tener hasta 4000 caracteres.',
  POWER_NOT_VALID: 'Esta criatura no puede hacer eso tantas veces.',
  HAS_A_SHEET: 'Tiene ficha de personaje. Sus números se cambian allí.',
  CHARACTER_NOT_FOUND: 'Este personaje ya no está.',
  NO_COMBAT: 'En este mapa no hay ningún combate.',
  NOT_FIGHTING: 'Esta ficha no está en el combate.',
  NOT_YOUR_TURN: 'Ahora no te toca a ti.',
  INITIATIVE_NOT_VALID: 'La iniciativa va de −99 a 99.',
  INITIATIVE_WRITTEN: 'El combate ha empezado. Si tu iniciativa está mal, díselo a tu DM.',
  NOT_A_TIE: 'Solo se cambian de sitio los que tienen la misma iniciativa.',
  PLAYERS_CANNOT_DRAW: 'Tu DM no deja dibujar ahora.',
  DRAWING_NOT_VALID: 'Este dibujo es demasiado corto o demasiado largo.',
  NOT_YOUR_DRAWING: 'Este dibujo es de otra persona.',
  TOO_MANY_THINGS: 'No cabe nada más en este mapa. Quita algo antes.',
  PAGE_NOT_FOUND: 'Esta página ya no está.',
  PAGE_NOT_VALID: 'Esto no puede ir ahí.',
  PAGE_TITLE_NOT_VALID: 'El título necesita entre 1 y 120 letras.',
  PAGE_CHANGED: 'Esta página ha cambiado en otra ventana. Vuelve a abrirla.',
  TAGS_NOT_VALID: 'Caben 12 etiquetas, de hasta 30 letras cada una.',
  TOO_MANY_PAGES: 'Esta campaña no puede tener más páginas. Borra alguna antes.',
  PIECE_NOT_FOUND: 'Esto ya no está en la página.',
  PIECE_NOT_VALID: 'El título de esto es demasiado largo.',
  PIECE_CHANGED: 'Esto ha cambiado en otra ventana mientras escribías.',
  TEXT_TOO_LONG: 'Este texto es demasiado largo. Sigue en otro.',
  TOO_MANY_PIECES: 'En esta página no cabe nada más. Sigue en otra.',
  NEVER_SHOWN: 'Las notas y las tareas son solo para ti.',
  READER_NOT_FOUND: 'Esta persona ya no juega en la campaña.',
  NOT_A_SCENE: 'Solo se puede poner en pantalla una escena.',
  NOT_A_SESSION: 'Esto no es una sesión.',
  NOTE_NOT_FOUND: 'Esta nota ya no está.',
  NOTE_TITLE_NOT_VALID: 'El título puede tener hasta 120 letras.',
  NOTE_CHANGED: 'Otra persona ha cambiado esta nota mientras escribías.',
  NOT_YOUR_NOTE: 'Esta nota es de otra persona.',
  TOO_MANY_NOTES: 'No puedes tener más de 300 notas en una campaña.',
  ENTRY_NOT_FOUND: 'Esto ya no está en el catálogo.',
  ENTRY_NOT_YOURS: 'Lo que viene de un libro no se cambia. Haz una variante.',
  ENTRY_CHANGED: 'Esto ha cambiado en otra ventana. Vuelve a abrirlo.',
  ENTRY_NOT_VALID: 'Hay algún número o algún nombre que no puede ser.',
  TOO_MANY_ENTRIES: 'No puedes tener más de 2000 cosas escritas por ti. Borra alguna antes.',
  ENTRY_IN_USE: 'Un personaje lo está usando. Antes tiene que elegir otra cosa.',
  BOOK_NOT_FOUND: 'Este libro ya no está en la lista.',
  ALREADY_UPDATING: 'Ya se está buscando, o se acaba de buscar. Espera un minuto.',
  NOBODY_TO_ASK: 'Este servidor está configurado para no preguntar a nadie.',
  ENEMY_NOT_FOUND: 'Este enemigo ya no está en el encuentro.',
  ENEMY_NOT_VALID: 'Necesita un nombre de hasta 36 letras y números que puedan ser.',
  PARTY_NOT_VALID: 'Caben de 1 a 12 personajes, de nivel 1 a 20.',
  TOO_MANY_ENEMIES: 'En un encuentro caben 30 enemigos distintos, y 100 en total.',
  WITHOUT_A_SHEET: 'Este personaje no tiene ficha. Elígele una en su página.',
  FORMULA_NOT_VALID: 'No entiendo esa tirada. Prueba con algo como 2d6+3.',
  ROLL_NOT_VALID: 'Eso no se puede tirar.',
  BY_HAND_NOT_VALID: 'Con esos dados no puede salir ese número.',
  ONLY_THE_DM_HIDES: 'Solo tu DM puede tirar en secreto.',
  HERO_NOT_FOUND: 'Este personaje ya no está.',
  HERO_NOT_VALID: 'Hay algún número o algún nombre que no puede ser.',
  HERO_CHANGED: 'La ficha ha cambiado en otra ventana. Prueba otra vez.',
  TOO_MANY_HEROES: 'No caben más personajes en esta campaña. Borra alguno antes.',
  LEVEL_NOT_GRANTED: 'Tu DM todavía no ha dado ese nivel.',
  NOTHING_LEFT: 'Ya no le queda nada de eso. Vuelve con un descanso.',
  CANNOT_ROLL_THAT: 'Eso ya no está en la ficha.',
  ALREADY_IN_USE: 'Ya hay algo con ese nombre.',
  BEAST_NOT_FOUND: 'Ese animal no está en los libros.',
  REQUEST_NOT_FOUND: 'Tu DM ya no espera esa tirada.',
  TIE_NOT_FOUND: 'Esta relación ya no está.',
  TIE_NOT_VALID: 'Una relación une dos cosas distintas y se dice en menos de 60 letras.',
  TIE_END_NOT_FOUND: 'Ese personaje ya no está en la campaña.',
  TIE_CHANGED: 'Alguien ha cambiado esta relación mientras tanto. Vuelve a abrirla.',
  NOT_YOUR_TIE: 'Solo puedes escribir las relaciones de tu personaje.',
  TOO_MANY_TIES: 'No caben más relaciones. Borra antes alguna.',
  WORLD_MAP_NOT_FOUND: 'Este mapa ya no está, o tu DM ha dejado de enseñarlo.',
  WORLD_MAP_NAME_NOT_VALID: 'El nombre del mapa está vacío o es demasiado largo.',
  WORLD_MAP_CHANGED: 'Alguien ha cambiado este mapa mientras tanto. Vuelve a abrirlo.',
  TOO_MANY_WORLD_MAPS: 'La campaña ya tiene 50 mapas. Borra antes alguno.',
  KILOMETRES_NOT_VALID: 'De lado a lado puede haber hasta 100 000 kilómetros.',
  SPOT_NOT_VALID: 'Eso no es un sitio del mapa.',
  PIN_NOT_VALID: 'Un lugar no puede dibujarse así.',
  PIN_NOT_FOUND: 'Ese lugar ya no está en este mapa.',
  TOO_MANY_PINS: 'En este mapa no caben más lugares.',
  ROUTE_NOT_VALID: 'Una ruta va de un lugar a otro distinto.',
  ROUTE_NOT_FOUND: 'Esa ruta ya no está.',
  TOO_MANY_ROUTES: 'En este mapa no caben más rutas.',
  WAY_NOT_VALID: 'Desde donde está el grupo no se llega por ahí.',
  REACH_NOT_VALID: 'El grupo no puede ver tan lejos.',
  LANDS_NOT_VALID: 'Eso no es una parte de este mapa.',
  NOTHING_COVERS_IT: 'Este mapa no está cubierto.',
  WORLD_MAP_NOT_IN_PIECES: 'Falta preparar la imagen antes de cubrir el mapa.',
  LAND_NOT_KNOWN: 'Todavía no habéis visto esa parte del mapa.',
};

/** Why a rule of the server refused something, if that is what happened. */
export function reasonOf(error: unknown): Reason | undefined {
  const reason =
    error instanceof Refusal
      ? error.reason
      : error instanceof HttpErrorResponse
        ? bodyOf(error)?.reason
        : undefined;
  return reason !== undefined && Object.hasOwn(WORDS, reason) ? (reason as Reason) : undefined;
}

/** In the requests that expect no answer, Angular leaves what the server says as plain text. */
function bodyOf({ error }: HttpErrorResponse): { reason?: string; code?: string } | null {
  if (typeof error !== 'string') {
    return error as { reason?: string; code?: string } | null;
  }
  try {
    return JSON.parse(error) as { reason?: string; code?: string } | null;
  } catch {
    return null;
  }
}

/** What whoever looks after Taverna needs to know which failure it was. Only when nobody expected it. */
const codeOf = (error: unknown): string | undefined =>
  error instanceof Refusal
    ? error.code
    : error instanceof HttpErrorResponse
      ? bodyOf(error)?.code
      : undefined;

/** The server has not been reached. It is only a matter of asking again. */
export const isACut = (problem: unknown): boolean =>
  problem instanceof HttpErrorResponse && problem.status === 0;

/** What went wrong, said to a person. */
export function explain(error: unknown): string {
  const reason = reasonOf(error);
  if (reason) {
    return WORDS[reason];
  }
  if (error instanceof ConnectionLost) {
    return 'Se ha cortado la conexión antes de guardar esto.';
  }
  switch (error instanceof HttpErrorResponse ? error.status : undefined) {
    case 0:
      return 'Taverna no responde. Comprueba que tienes conexión y que quien la tiene en su PC la ha encendido.';
    case 413:
      return WORDS.IMAGE_TOO_BIG;
    case 429:
      return 'Demasiados intentos seguidos. Espera un cuarto de hora y prueba otra vez.';
    case 503:
      return 'La base de datos no responde. Espera un momento y prueba otra vez.';
    default: {
      const code = codeOf(error);
      const again = 'Algo ha fallado en Taverna. Prueba otra vez.';
      return code
        ? `${again} Si sigue igual, dile este código a quien la tiene en su PC: ${code}.`
        : again;
    }
  }
}
