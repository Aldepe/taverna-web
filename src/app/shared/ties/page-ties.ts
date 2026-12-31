import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Atlas } from '../../core/atlas/atlas';
import { Story } from '../../core/story/story';
import { Things } from '../../core/story/things';
import { TIE_KINDS, Ties } from '../../core/story/ties';
import { Dialog } from '../dialog/dialog';
import { ThingDisc } from '../story/thing-disc';
import { around, Thread, threadsOf } from './threads';
import { TieForm } from './tie-form';

/** What a page, or a character, has to do with everything else. */
@Component({
  selector: 'app-page-ties',
  imports: [RouterLink, Dialog, ThingDisc, TieForm],
  template: `
    @if (near().length || canWrite()) {
      <h2>Relaciones</h2>
      <ul>
        @for (each of near(); track each.thread.id) {
          @let other = things.of(each.other);
          <li [style.--tone]="toneOf(each.thread)">
            <app-thing-disc [of]="other!" [mark]="markOf(each.other)" />
            <span>
              {{ each.words }}
              @if (other?.way; as way) {
                <a [routerLink]="way">{{ other?.name }}</a>
              } @else {
                <b>{{ other?.name }}</b>
              }
              @if (each.thread.tie?.aside) {
                <small>No lo sabéis todos</small>
              }
              @if (each.thread.secret && story.dm()) {
                <small>Los jugadores no lo saben</small>
              }
            </span>
            @if (each.thread.tie?.backstage) {
              <button
                type="button"
                class="quiet"
                [attr.aria-label]="'Cambiar: ' + each.words + ' ' + other?.name"
                (click)="edit(each.thread)"
              >
                Cambiar
              </button>
            }
          </li>
        }
      </ul>
      <p class="more">
        @if (canWrite()) {
          <button type="button" class="quiet" (click)="edit()">+ Relación</button>
        }
        @if (near().length) {
          <a [routerLink]="['/campanas', story.campaign, 'relaciones']" [queryParams]="{ de: of() }"
            >Verlas dibujadas</a
          >
        }
      </p>
    }
    <app-dialog #writing [title]="editing() ? 'Cambiar una relación' : 'Una relación nueva'">
      <ng-template>
        <app-tie-form [of]="things.of(of())!" [thread]="editing()" (done)="writing.close()" />
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 2rem;
    }

    h2 {
      font-size: 1.4rem;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
      gap: 0.5rem 1.4rem;
      margin: 0.6rem 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      padding-left: 0.6rem;
      border-left: 4px solid var(--tone);
      line-height: 1.2;
    }

    app-thing-disc {
      --disc: 2.5rem;

      flex: none;
    }

    li > span {
      flex: 1;
    }

    a,
    b {
      font-weight: 700;
    }

    small {
      display: block;
      color: var(--soft);
      font-weight: 600;
    }

    li .quiet {
      min-height: 2.2rem;
      font-size: 1.05rem;
    }

    .more {
      display: flex;
      align-items: center;
      gap: 1.4rem;
    }
  `,
})
export class PageTies {
  readonly of = input.required<string>();

  protected readonly story = inject(Story);
  protected readonly things = inject(Things);
  private readonly ties = inject(Ties);
  private readonly atlas = inject(Atlas);
  private readonly writing = viewChild.required<Dialog>('writing');
  protected readonly editing = signal<Thread | undefined>(undefined);

  /** Only what somebody has written. Where it is mentioned is already in another part of the page. */
  protected readonly near = computed(() =>
    around(threadsOf(this.ties.all(), [], this.things.all()), this.of()),
  );
  protected readonly canWrite = computed(
    () => this.story.dm() || this.things.mine().some(({ id }) => id === this.of()),
  );

  constructor() {
    effect(() => {
      // Another page takes the place of this one.
      this.of();
      this.editing.set(undefined);
    });
  }

  protected toneOf({ kind }: Thread): string {
    const { day, night } = TIE_KINDS[kind!];
    return `light-dark(${day}, ${night})`;
  }

  protected markOf(id: string) {
    return this.atlas.where(id).at(0)?.pins.get(id)?.mark;
  }

  protected edit(thread?: Thread): void {
    this.editing.set(thread);
    this.writing().open();
  }
}
