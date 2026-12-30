import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/session/session';
import { RequestLink } from '../../shared/access/request-link';

/** Without an invitation, only the first person of all can open an account. */
@Component({
  selector: 'app-ask-for-link',
  imports: [RouterLink, RequestLink],
  host: { class: 'flow' },
  template: `
    @if (firstAccount()) {
      <h1>La primera cuenta</h1>
      <p>
        Aquí todavía no ha entrado nadie.
        @if (sendsMail()) {
          Escribe tu correo y te mandamos un enlace para poner tu nombre y tu contraseña.
        } @else {
          Escribe tu correo, que es con lo que entrarás. Después, tu nombre y tu contraseña.
        }
      </p>
      <app-request-link />
    } @else {
      <h1>Hace falta una invitación</h1>
      <p>Pide a tu DM el enlace de su campaña y ábrelo en este dispositivo.</p>
      <p><a routerLink="/entrar">Ya tengo cuenta</a></p>
    }
  `,
})
export class AskForLink {
  private readonly session = inject(Session);
  protected readonly firstAccount = this.session.firstAccount;
  protected readonly sendsMail = this.session.sendsMail;
}
