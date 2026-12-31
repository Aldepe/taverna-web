import { DatePipe } from '@angular/common';
import { Component, inject, input, output, signal, viewChild } from '@angular/core';
import { DiscardedResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { Icon, IconName } from '../../shared/codex/icon';
import { Confirmation } from '../../shared/dialog/confirmation';
import { Dialog } from '../../shared/dialog/dialog';
import { timeLeft, Trash } from './trash';

/** What each thing is called, and its picture. */
const KINDS: Record<DiscardedResponse['kind'], { name: string; icon: IconName; colour: string }> = {
  CAMPAIGN: { name: 'Campaña', icon: 'lore', colour: '#1b3a93' },
  PAGE: { name: 'Página', icon: 'page', colour: '#1b3a93' },
  PIECE: { name: 'Parte de una página', icon: 'text', colour: '#1b3a93' },
  NOTE: { name: 'Nota', icon: 'draw', colour: '#4a463c' },
  TIE: { name: 'Relación', icon: 'ties', colour: '#a01f18' },
  MAP: { name: 'Mapa', icon: 'maps', colour: '#2a663b' },
  WORLD_MAP: { name: 'Mapa del mundo', icon: 'world', colour: '#2a663b' },
  CHARACTER: { name: 'Personaje', icon: 'shield', colour: '#a01f18' },
  ENTRY: { name: 'Escrito por ti, para todas tus campañas', icon: 'beast', colour: '#5a3a86' },
  IMAGE: { name: 'Imagen de ficha', icon: 'picture', colour: '#8a6a1c' },
};

/** The time that something takes to leave the list. */
const FAREWELL = 550;

/** Things that somebody has deleted. Each one can come back as it was, or go away for good. */
@Component({
  selector: 'app-trash-list',
  imports: [DatePipe, Icon, Dialog, Confirmation],
  template: `
    @if (problem()) {
      <p role="alert">{{ problem() }}</p>
    }
    <ul>
      @for (thing of things(); track thing.id) {
        @let kind = kinds[thing.kind];
        <li
          class="written"
          [style.--order]="$index % 12"
          [class.back]="leaving().get(thing.id) === 'back'"
          [class.burnt]="leaving().get(thing.id) === 'burnt'"
        >
          <app-icon [name]="kind.icon" [style.background]="kind.colour" />
          <div>
            <strong>{{ thing.name || 'Sin título' }}</strong>
            <small>
              {{ kind.name }}. {{ thing.by ? 'Lo borró ' + thing.by : 'Se borró' }} el
              {{ thing.deletedAt | date: "d 'de' MMMM, H:mm" }}. {{ timeLeft(thing.until) }}.
            </small>
          </div>
          <div class="actions">
            <button
              type="button"
              class="small"
              [disabled]="leaving().size"
              [attr.aria-label]="'Devolver ' + thing.name"
              (click)="bringBack(thing)"
            >
              Devolver
            </button>
            <button
              type="button"
              class="quiet danger"
              [disabled]="leaving().size"
              [attr.aria-label]="'Borrar ya ' + thing.name"
              (click)="chosen.set(thing); burning.open()"
            >
              Borrar ya
            </button>
          </div>
        </li>
      }
    </ul>

    <app-dialog #burning title="¿Borrarlo para siempre?">
      <ng-template>
        <app-confirmation
          action="Borrar para siempre"
          [confirm]="burn"
          (cancelled)="burning.close()"
        >
          <strong>{{ chosen()?.name || 'Esto' }}</strong> no se podrá recuperar.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      grid-template-columns: 2.6rem minmax(0, 1fr) auto;
      gap: 0.4rem 1rem;
      align-items: center;
      padding: 0.8rem 0;
      border-top: 1px solid var(--line);
    }

    app-icon {
      width: 2.6rem;
      padding: 0.45rem;
      border: 1.5px solid var(--outline);
      color: #fff8e2;
    }

    strong {
      overflow-wrap: anywhere;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1rem;
    }

    .back {
      animation: back 0.55s cubic-bezier(0.5, 0, 0.8, 0.4) forwards;
    }

    .burnt {
      animation: burnt 0.55s ease-in forwards;
    }

    @keyframes back {
      40% {
        background: color-mix(in srgb, var(--gold) 45%, transparent);
      }

      to {
        opacity: 0;
        transform: translateY(-3rem) scale(0.9);
      }
    }

    @keyframes burnt {
      30% {
        background: #d9572b66;
      }

      to {
        opacity: 0;
        clip-path: inset(0 0 100% 0);
        filter: sepia(1) brightness(0.4);
      }
    }

    @media (max-width: 47.5rem) {
      .actions {
        grid-column: 2 / -1;
      }
    }
  `,
})
export class TrashList {
  readonly things = input.required<readonly DiscardedResponse[]>();
  /** Something has come back or has gone for good, so there is one less. */
  readonly changed = output();

  private readonly trash = inject(Trash);
  private readonly burning = viewChild.required<Dialog>('burning');
  protected readonly kinds = KINDS;
  protected readonly timeLeft = timeLeft;
  protected readonly problem = signal('');
  protected readonly chosen = signal<DiscardedResponse | undefined>(undefined);
  protected readonly leaving = signal<ReadonlyMap<string, 'back' | 'burnt'>>(new Map());

  protected async bringBack(thing: DiscardedResponse): Promise<void> {
    this.problem.set('');
    try {
      await this.trash.bringBack(thing);
      await this.sayGoodbye(thing, 'back');
    } catch (error) {
      this.problem.set(explain(error));
    }
  }

  protected readonly burn = async (): Promise<void> => {
    const thing = this.chosen()!;
    await this.trash.deleteForGood(thing);
    this.burning().close();
    void this.sayGoodbye(thing, 'burnt');
  };

  private async sayGoodbye({ id }: DiscardedResponse, how: 'back' | 'burnt'): Promise<void> {
    this.leaving.set(new Map([[id, how]]));
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await new Promise((done) => setTimeout(done, isStill ? 0 : FAREWELL));
    this.leaving.set(new Map());
    this.changed.emit();
  }
}
