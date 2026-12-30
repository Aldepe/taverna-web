import { Component, computed, inject, input, output, signal } from '@angular/core';
import { PieceView, ReadersView } from '../../../core/api/models';
import { KINDS } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { explain } from '../../../core/problems/problems';
import { smallAddress } from '../../../shared/images/address';
import { Emblem } from '../../../shared/story/emblem';
import { ShowButton } from '../../../shared/story/show-button';
import { Marked } from '../../../shared/writing/marked';
import { Table } from '../table';

const NAMES: Record<PieceView['kind'], string> = {
  TEXT: 'Leer en voz alta',
  NOTE: 'Solo tú',
  SECRET: 'Secreto',
  PICTURE: 'Imagen',
  LINK: '',
  GOAL: 'Objetivo',
  TASK: 'Tarea',
};

/** A line of the script, with the button that shows it. Somebody who comes in can be opened, to read about them. */
@Component({
  selector: 'app-script-piece',
  imports: [Emblem, Marked, ShowButton],
  template: `
    @let it = piece();
    <p class="kind" [class.cue]="it.backstage?.cue">{{ it.backstage?.cue || name() }}</p>
    @if (other(); as other) {
      <button type="button" class="who" [attr.aria-expanded]="isOpen()" (click)="open(other.id)">
        <app-emblem [of]="other" />
        <span>
          <strong>{{ other.title }}</strong>
          @if (other.kind === 'ENCOUNTER') {
            <small>Solo tú sabes que existe</small>
          } @else {
            <small>Verán «{{ theirTitle(other) }}»</small>
          }
        </span>
      </button>
      @if (other.kind === 'ENCOUNTER') {
        <button type="button" class="bring" (click)="ambushed.emit(other.id)">
          Sacarlo al mapa
        </button>
      } @else if (other.kind === 'PERSON' && other.entry) {
        <button type="button" class="quiet" (click)="summoned.emit(other.id)">
          Ponerlo en el mapa
        </button>
      }
      @if (isOpen()) {
        <div class="inside">
          @for (each of inside(); track each.id) {
            <app-script-piece
              [piece]="each"
              [page]="other.id"
              [isInside]="true"
              [class]="each.kind"
            />
          } @empty {
            <p>No hay nada escrito en su página.</p>
          }
        </div>
      }
    }
    @if (it.title) {
      <strong>{{ it.title }}</strong>
    }
    @if (it.picture; as picture) {
      <img [src]="small(picture)" alt="" />
    }
    @if (it.text) {
      <app-marked [text]="it.text" />
    }
    @if (canBeShown() && it.backstage; as backstage) {
      <app-show-button
        [class.secret]="it.kind === 'SECRET'"
        [what]="other()?.title || it.title || name()"
        [verb]="it.kind === 'SECRET' ? 'Romper el sello' : 'Mostrar'"
        [readers]="backstage.readers"
        [players]="story.players()"
        (changed)="show($event)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 0.8rem 0 0.9rem;
      border-bottom: 1.5px solid color-mix(in srgb, var(--gold) 60%, transparent);
      font-size: 1.25rem;
      line-height: 1.35;
    }

    .kind {
      color: var(--blue);
      font-size: 1.05rem;
      font-weight: 600;

      &.cue {
        color: var(--red);
        font-style: italic;
      }

      &:empty {
        display: none;
      }
    }

    :host(.NOTE) {
      color: var(--red);
      font-style: italic;

      .kind {
        color: inherit;
        font-style: normal;
      }
    }

    :host(.SECRET) {
      margin-inline: -1.1rem;
      padding-inline: 1.1rem;
      background: color-mix(in srgb, var(--red) 9%, transparent);
    }

    .who {
      justify-content: flex-start;
      gap: 0.9rem;
      width: 100%;
      min-height: 0;
      padding: 0.2rem 0.3rem;
      overflow: visible;
      border: 0;
      outline: 0;
      color: var(--ink);
      background: none;
      font-size: 1.25rem;
      line-height: 1.2;
      text-align: left;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:hover strong {
        text-decoration: underline;
      }

      &:focus-visible {
        outline: 3px solid var(--red);
      }

      small {
        display: block;
        color: var(--soft);
        font-size: 1.05rem;
        font-weight: 500;
      }
    }

    app-emblem {
      flex: none;
      width: 3rem;

      &[data-look='picture'] {
        width: 4.6rem;
        height: 2.8rem;
      }
    }

    .bring {
      min-height: 2.5rem;
      margin-top: 0.4rem;
      padding: 0 1rem;
      font-size: 1.1rem;
    }

    .inside {
      margin: 0.4rem 0 0.2rem 0.6rem;
      padding-left: 0.9rem;
      border-left: 3px solid var(--gold);
      font-size: 1.15rem;
    }

    img {
      display: block;
      max-width: 100%;
      max-height: 8rem;
      margin: 0.3rem 0;
      border: 2px solid var(--outline);
    }

    app-show-button {
      display: flex;
      margin-top: 0.5rem;
    }
  `,
})
export class ScriptPiece {
  readonly piece = input.required<PieceView>();
  readonly page = input.required<string>();
  /** It is part of the page of somebody, and there it does not go on opening. */
  readonly isInside = input(false);

  /** Somebody of the story, or an encounter, has to come to the map. */
  readonly summoned = output<string>();
  readonly ambushed = output<string>();

  protected readonly story = inject(Story);
  private readonly table = inject(Table);
  protected readonly small = smallAddress;
  protected readonly theirTitle = titleForThePlayers;
  protected readonly isOpen = signal(false);

  protected readonly other = computed(() => this.story.known().get(this.piece().link ?? ''));
  protected readonly canBeShown = computed(() => {
    const { kind } = this.piece();
    return kind !== 'NOTE' && kind !== 'TASK' && this.other()?.kind !== 'ENCOUNTER';
  });
  protected readonly name = computed(() => {
    const other = this.other();
    if (other) {
      return KINDS[other.kind].one;
    }
    return this.isInside() && this.piece().kind === 'TEXT'
      ? 'Lo que pueden saber'
      : NAMES[this.piece().kind];
  });
  protected readonly inside = computed(() =>
    (this.story.page(this.piece().link ?? '')?.page.pieces ?? []).filter(
      ({ kind }) => kind !== 'LINK',
    ),
  );

  protected open(page: string): void {
    this.isOpen.update((open) => !open);
    this.story.bring(page);
  }

  protected show(readers: ReadersView): void {
    this.story
      .showPiece(this.page(), this.piece(), readers)
      .catch((problem: unknown) => this.table.say(explain(problem)));
  }
}
