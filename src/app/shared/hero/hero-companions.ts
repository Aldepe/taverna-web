import { Component, computed, inject, input, signal } from '@angular/core';
import { BeastView } from '../../core/api/models';
import { Characters } from '../../core/heroes/characters';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { Icon } from '../codex/icon';
import { Portrait } from '../codex/portrait';
import { Dialog } from '../dialog/dialog';
import { healthOf, partOf } from '../health/health';
import { Life } from '../health/life';
import { Strike } from '../health/strike';
import { BeastList } from './beast-list';
import { Trying } from './trying';

/** The highest challenge that an animal has. Nobody says which of them somebody can have. */
const ANY = 30;

/** Whoever goes with them: a familiar, a mount, a dog. Each one has its own points and its own token. */
@Component({
  selector: 'app-hero-companions',
  imports: [BeastList, Dialog, Icon, Life, Portrait, Strike],
  template: `
    @if (all().length || canBring()) {
      <h2>Compañeros</h2>
      <ul>
        @for (it of all(); track it.id) {
          <li>
            <button
              type="button"
              class="who"
              [attr.aria-expanded]="open() === it.id"
              (click)="open.set(open() === it.id ? undefined : it.id)"
            >
              <app-portrait [of]="it.creature" />
              <span>
                <strong>{{ it.creature.name }}</strong>
                <small>{{ health(it.creature) }}</small>
              </span>
            </button>
            @if (part(it.creature); as left) {
              <app-life [part]="left" />
            }
            <button
              type="button"
              class="quiet"
              [attr.aria-label]="'Que se vaya ' + it.creature.name"
              title="Que se vaya"
              (click)="sendAway(it.id)"
            >
              <app-icon name="close" />
            </button>
            @if (open() === it.id) {
              <app-strike
                [who]="it.creature.name"
                [temporary]="false"
                (struck)="strike(it.id, $event)"
              />
            }
          </li>
        }
      </ul>
      @if (canBring()) {
        <button type="button" class="quiet more" (click)="beasts.open()">+ Traer uno</button>
      }
      <app-dialog #beasts title="¿Quién va con {{ name() }}?">
        <ng-template>
          <label class="called">
            Cómo se llama
            <input
              #called
              class="plain"
              maxlength="40"
              placeholder="Como el animal, si no pones nada"
            />
          </label>
          <app-beast-list
            [upTo]="any"
            (chosen)="beasts.close(); bring($event, called.value.trim())"
          />
        </ng-template>
      </app-dialog>
    }
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;
    }

    h2 {
      @include heading;
    }

    ul {
      @include rows;
    }

    li {
      @include line;

      display: grid;
      grid-template-columns: minmax(0, 1fr) 5rem 2.2rem;
      align-items: center;
      gap: 0.2rem 0.7rem;
      padding: 0.25rem 0;

      app-strike {
        grid-column: 1 / -1;
        margin-bottom: 0.3rem;
      }

      .quiet {
        grid-column: 3;
      }
    }

    .who {
      @include bare;

      gap: 0.6rem;
      min-height: 2.6rem;
      line-height: 1.1;

      app-portrait {
        flex: none;
        width: 2.2rem;
        border-width: 2px;
      }
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 0.97rem;
      font-variant-numeric: lining-nums;
    }

    .quiet {
      min-height: 2.1rem;
      margin: 0;

      app-icon {
        width: 1.1rem;
      }
    }

    .more {
      font-size: 1.05rem;
      text-decoration: none;
    }

    .called {
      display: grid;
      gap: 0.2rem;
      font-weight: 600;
    }
  `,
})
export class HeroCompanions {
  readonly hero = input.required<OwnHero>();
  /** Next to the map only the ones that are already there matter. */
  readonly canBring = input(true);

  private readonly characters = inject(Characters);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly any = ANY;
  protected readonly health = healthOf;
  protected readonly part = partOf;
  /** The one that is being hurt or cured. */
  protected readonly open = signal<string | undefined>(undefined);

  protected readonly name = computed(() => this.characters.of(this.hero().id)?.name ?? '');
  protected readonly all = computed(() =>
    this.hero().whole.companions.flatMap(({ id }) => {
      const creature = this.characters.of(id);
      return creature ? [{ id, creature }] : [];
    }),
  );

  protected bring({ id }: BeastView, name: string): void {
    void this.trying.to(this.heroes.bringCompanion(this.hero().id, id, name || undefined));
  }

  protected sendAway(id: string): void {
    void this.trying.to(this.heroes.sendCompanionAway(this.hero().id, id));
  }

  protected strike(id: string, { kind, amount }: Parameters<Strike['struck']['emit']>[0]): void {
    this.open.set(undefined);
    void this.trying.to(this.characters.strike(id, kind, amount));
  }
}
