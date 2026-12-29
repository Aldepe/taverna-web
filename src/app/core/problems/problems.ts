import { HttpErrorResponse } from '@angular/common/http';
import { AccountProblem, CampaignProblem } from '../api/models';

export type Reason = AccountProblem | CampaignProblem;

/** If the server gets a new reason, this does not compile until it has its words here. */
export const WORDS: Record<Reason, string> = {
  WRONG_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  WRONG_PASSWORD: 'La contraseña actual no es correcta.',
  INVITATION_NEEDED:
    'Para crear una cuenta hace falta una invitación que funcione. Pide a tu DM un enlace nuevo.',
  LINK_NOT_VALID: 'Este enlace ya no sirve. Duran una hora y funcionan una sola vez.',
  EMAIL_TAKEN: 'Ya hay una cuenta con este correo. Entra con ella.',
  EMAIL_NOT_VALID: 'Este correo no parece correcto.',
  PASSWORD_TOO_SHORT: 'Necesita al menos 12 caracteres.',
  PASSWORD_TOO_LONG: 'Puede tener hasta 128 caracteres.',
  PASSWORD_TOO_EASY:
    'Es demasiado fácil de adivinar. Prueba con varias palabras que no tengan que ver contigo.',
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
};

/** Why a rule of the server refused something, if that is what happened. */
export function reasonOf(error: unknown): Reason | undefined {
  const reason = error instanceof HttpErrorResponse ? bodyOf(error)?.reason : undefined;
  return reason !== undefined && Object.hasOwn(WORDS, reason) ? (reason as Reason) : undefined;
}

/** In the requests that expect no answer, Angular leaves what the server says as plain text. */
function bodyOf({ error }: HttpErrorResponse): { reason?: string } | null {
  if (typeof error !== 'string') {
    return error as { reason?: string } | null;
  }
  try {
    return JSON.parse(error) as { reason?: string } | null;
  } catch {
    return null;
  }
}

/** What went wrong, said to a person. */
export function explain(error: unknown): string {
  const reason = reasonOf(error);
  if (reason) {
    return WORDS[reason];
  }
  switch (error instanceof HttpErrorResponse ? error.status : undefined) {
    case 0:
      return 'Taverna no responde. Comprueba que está encendida y que sigues en la misma red.';
    case 429:
      return 'Demasiados intentos seguidos. Espera un cuarto de hora y prueba otra vez.';
    case 503:
      return 'La base de datos no responde. Espera un momento y prueba otra vez.';
    default:
      return 'Algo ha fallado en Taverna. Prueba otra vez.';
  }
}
