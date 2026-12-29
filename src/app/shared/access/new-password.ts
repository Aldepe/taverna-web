import { minLength, required, SchemaPath } from '@angular/forms/signals';
import { WORDS } from '../../core/problems/problems';

export const NEW_PASSWORD_HINT =
  'Al menos 12 caracteres. Varias palabras sueltas sirven, y se recuerdan bien.';

/** What can be said before asking the server, which has the last word. */
export function newPassword(path: SchemaPath<string>): void {
  required(path, { message: 'Elige una contraseña.' });
  minLength(path, 12, { message: WORDS.PASSWORD_TOO_SHORT });
}
