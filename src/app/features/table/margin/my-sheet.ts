import { Component, computed, inject, linkedSignal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Characters } from '../../../core/heroes/characters';
import { Heroes } from '../../../core/heroes/heroes';
import { Portrait } from '../../../shared/codex/portrait';
import { Combat } from '../combat/combat';
import { Table } from '../table';
import { Tools } from '../tools';
import { HeroMargin } from './hero-margin';

/** The sheet of whoever this person plays with. With several, the one that plays now or the one that they touch. */
@Component({
  selector: 'app-my-sheet',
  imports: [HeroMargin, Portrait, RouterLink],
  template: `
    @if (hero(); as hero) {
      @for (it of [hero]; track it.id) {
        <app-hero-margin [hero]="it" />
      }
      @if (heroes.mine().length > 1) {
        <nav aria-label="Tus personajes">
          @for (each of heroes.mine(); track each.id) {
            @let creature = characters.of(each.id);
            <button
              type="button"
              [attr.aria-label]="creature?.name"
              [title]="creature?.name"
              [attr.aria-pressed]="each.id === hero.id"
              (click)="chosen.set(each.id)"
            >
              @if (creature) {
                <app-portrait [of]="creature" />
              }
            </button>
          }
        </nav>
      }
    } @else if (heroes.ready()) {
      <div class="none">
        <p>Todavía no tienes personaje.</p>
        <a class="button" [routerLink]="['/campanas', table.campaign, 'personaje-nuevo']">
          Crear el tuyo
        </a>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
      min-height: 0;
    }

    nav {
      display: flex;
      gap: 0.5rem;
      padding: 0.5rem 1.1rem;
      border-top: 2px solid var(--gold);
    }

    button {
      width: 2.5rem;
      min-height: 2.5rem;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 50%;
      outline: 0;
      background: none;
      opacity: 0.7;

      &::after {
        display: none;
      }

      &[aria-pressed='true'] {
        box-shadow: 0 0 0 4px var(--red);
        opacity: 1;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 3px;
      }
    }

    app-portrait {
      width: 100%;
      border-width: 2.5px;
    }

    .none {
      display: grid;
      justify-items: start;
      align-content: start;
      gap: 0.9rem;
      padding: 1.2rem 1.1rem;
      font-size: 1.2rem;
    }
  `,
})
export class MySheet {
  protected readonly table = inject(Table);
  protected readonly heroes = inject(Heroes);
  protected readonly characters = inject(Characters);
  private readonly combat = inject(Combat);
  private readonly tools = inject(Tools);

  protected readonly chosen = linkedSignal<
    { playing?: string; touched?: string },
    string | undefined
  >({
    source: () => ({
      playing: this.combat.playing()?.creature.id,
      touched: this.tools.chosen()?.creature.id,
    }),
    computation: ({ playing, touched }, before) => {
      const next = touched !== before?.source.touched ? touched : playing;
      const isMine = untracked(this.heroes.mine).some(({ id }) => id === next);
      return isMine ? next : before?.value;
    },
  });
  protected readonly hero = computed(() => {
    const mine = this.heroes.mine();
    return mine.find(({ id }) => id === this.chosen()) ?? mine[0];
  });
}
