import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  host: { class: 'flow' },
  template: `
    <h1>Esta página está en blanco</h1>
    <p>Aquí no hay nada escrito. Puede que el enlace esté incompleto o que ya no exista.</p>
    <p><a routerLink="/">Volver al principio</a></p>
  `,
})
export class NotFoundPage {}
