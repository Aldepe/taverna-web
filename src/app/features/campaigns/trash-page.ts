import { Component, computed, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { explain } from '../../core/problems/problems';
import { Trash } from './trash';
import { TrashList } from './trash-list';

/** What has been deleted in a campaign. A player only finds here what they have deleted. */
@Component({
  selector: 'app-trash-page',
  imports: [TrashList],
  template: `
    <h1>Papelera</h1>
    @if (things.error(); as error) {
      <p role="alert">{{ explain(error) }}</p>
    } @else if (things.value(); as all) {
      <p class="about">
        Lo que se borra se queda aquí 30 días, y puede volver tal como estaba. Los dibujos de los
        mapas no pasan por aquí.
      </p>
      @if (all.length) {
        <app-trash-list [things]="all" (changed)="things.reload()" />
      } @else {
        <p>Está vacía.</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 56rem;
      margin: 0 auto;
      padding: 1.7rem max(3vw, 1.2rem) 4rem;
    }

    .about {
      max-width: 42rem;
      margin: 0.4rem 0 1.4rem;
      color: var(--soft);
    }
  `,
})
export class TrashPage {
  private readonly trash = inject(Trash);
  private readonly address = toSignal(inject(ActivatedRoute).params, { requireSync: true });
  private readonly campaign = computed(() => this.address()['id'] as string);

  protected readonly explain = explain;
  protected readonly things = resource({
    params: () => this.campaign(),
    loader: ({ params }) => this.trash.in(params),
  });
}
