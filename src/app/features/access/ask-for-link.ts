import { Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { explain } from '../../core/problems/problems';
import { Session } from '../../core/session/session';
import { RequestLink } from '../../shared/access/request-link';

/** Without an invitation, only the first person of all can open an account. */
@Component({
  selector: 'app-ask-for-link',
  imports: [RouterLink, RequestLink],
  host: { class: 'flow' },
  template: `
    @if (known.error(); as error) {
      <p role="alert">{{ explain(error) }}</p>
    } @else if (known.hasValue() && known.value().firstAccount) {
      <h1>La primera cuenta</h1>
      <p>
        Aquí todavía no ha entrado nadie. Escribe tu correo y te mandamos un enlace para poner tu
        nombre y tu contraseña.
      </p>
      <app-request-link />
    } @else if (known.hasValue()) {
      <h1>Hace falta una invitación</h1>
      <p>Pide a tu DM el enlace de su campaña y ábrelo en este dispositivo.</p>
      <p><a routerLink="/entrar">Ya tengo cuenta</a></p>
    }
  `,
})
export class AskForLink {
  private readonly session = inject(Session);
  protected readonly explain = explain;
  protected readonly known = resource({ loader: () => this.session.known() });
}
