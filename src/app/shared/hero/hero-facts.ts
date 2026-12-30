import { Component, computed, inject, input, signal } from '@angular/core';
import { CreatureView, Figure, NumberView } from '../../core/api/models';
import { signed } from '../../core/catalogue/words';
import { Rolling } from '../../core/dice/rolling';
import { Characters } from '../../core/heroes/characters';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { metres } from '../../core/heroes/words';
import { Strike } from '../health/strike';
import { Boxes } from './boxes';
import { DeathSaves } from './death-saves';
import { Touching } from './touching';
import { Trying } from './trying';

/** What everybody asks for all the time: the armour, the points, how fast they are... */
@Component({
  selector: 'app-hero-facts',
  imports: [Boxes, DeathSaves, Strike],
  template: `
    @let it = hero().whole.numbers;
    <ul [class.changing]="touching.isChanging()" [class.small]="small()">
      <li>
        <button type="button" (click)="ask('Clase de armadura', it.armorClass, 'ARMOR_CLASS')">
          <b>{{ it.armorClass.total }}</b><span>CA</span>
        </button>
      </li>
      <li class="points">
        @if (health(); as now) {
          <button
            type="button"
            [attr.aria-expanded]="touching.isChanging() ? null : isOpen()"
            (click)="points()"
          >
            <span class="life">
              <i class="track"
                ><i [style.width.%]="(100 * now.current) / now.max" [class]="tone()"></i
              ></i>
              <b>{{ now.current }}</b>
              <small
                >de {{ now.max }}{{ now.temporary ? ' y ' + now.temporary + ' temp.' : '' }}</small
              >
            </span>
            <span>Puntos de golpe</span>
          </button>
        }
      </li>
      <li>
        <button type="button" (click)="initiative()">
          <b>{{ signed(it.initiative.bonus.total) }}</b><span>Iniciativa</span>
        </button>
      </li>
      <li>
        <button type="button" (click)="ask('Velocidad', it.speed, 'SPEED', metres)">
          <b>{{ metres(it.speed.total) }}</b><span>Velocidad</span>
        </button>
      </li>
      @if (!small()) {
        <li class="wide">
          <button
            type="button"
            (click)="ask('Percepción pasiva', it.passivePerception, 'PASSIVE_PERCEPTION')"
          >
            <b>{{ it.passivePerception.total }}</b><span>Percepción pasiva</span>
          </button>
        </li>
        <li>
          <button type="button" (click)="ask('Competencia', it.proficiency, 'PROFICIENCY', signed)">
            <b>{{ signed(it.proficiency.total) }}</b><span>Competencia</span>
          </button>
        </li>
        @for (dice of it.hitDice; track dice.sides) {
          <li class="dice">
            <app-boxes
              [what]="'Dados de golpe de ' + dice.sides"
              [times]="dice.count"
              [used]="hero().whole.play.hitDice[dice.sides] || 0"
              (changed)="spend(dice.sides, $event)"
            />
            <span>Dados de golpe, d{{ dice.sides }}</span>
          </li>
        }
      }
    </ul>
    @if (isOpen() && !touching.isChanging()) {
      <div class="open">
        <app-strike [who]="creature().name" (struck)="strike($event.kind, $event.amount)" />
        <button
          type="button"
          class="quiet"
          (click)="ask('Puntos de golpe', it.hitPoints, 'HIT_POINTS')"
        >
          De dónde salen los {{ it.hitPoints.total }}
        </button>
      </div>
    }
    @if (creature().fallen) {
      <app-death-saves [hero]="hero()" />
    }
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      flex: 1 1 4.4rem;
      min-height: 3.7rem;
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 80%, transparent);
      box-shadow: inset 0 0 0 2.5px color-mix(in srgb, var(--gold) 55%, transparent);
      text-align: center;
    }

    button:not(.quiet) {
      @include bare;

      display: grid;
      justify-content: stretch;
      justify-items: center;
      align-content: center;
      padding: 0.25rem 0.5rem 0.35rem;
      text-align: center;
    }

    .changing button {
      @include changing;

      outline-offset: -5px;
    }

    b {
      font: 750 1.6rem/1.1 var(--title-font);
    }

    span {
      color: var(--soft);
      font-size: 0.98rem;
      line-height: 1.1;
    }

    .wide {
      flex: 1.3 1 6.4rem;
    }

    .points {
      flex: 2.6 1 10rem;

      button {
        justify-items: stretch;
      }
    }

    // Next to the map, the health is a line over the rest.
    .small {
      gap: 0.4rem;

      .points {
        flex: 1 0 100%;
        order: -1;
        min-height: 0;
        border: 0;
        background: none;
        box-shadow: none;

        button {
          padding: 0;
        }

        button > span:last-child {
          display: none;
        }
      }

      li {
        min-height: 3.1rem;
      }
    }

    .life {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      color: var(--ink);
      white-space: nowrap;

      b {
        font-size: 1.5rem;
      }

      small {
        color: inherit;
        font-size: 1.05rem;
      }
    }

    .track {
      flex: 1;
      height: 0.95rem;
      border: 1.5px solid var(--outline);
      background: #2b1718;

      i {
        display: block;
        height: 100%;
        background: linear-gradient(#6cb27c, #2a663b);
        transition: width 0.5s;
      }

      .half {
        background: linear-gradient(#eec25a, #b5790f);
      }

      .low {
        background: linear-gradient(#e0584a, #8f1d15);
      }
    }

    .dice {
      flex: 1.5 1 8.2rem;
      justify-items: center;
      align-content: center;
      gap: 0.3rem;
      padding: 0.35rem 0.5rem;
    }

    .open {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 1.2rem;
      max-width: 40rem;
      padding: 0.6rem 0 0;
      animation: open 0.25s;

      app-strike {
        flex: 1 1 18rem;
      }
    }

    @keyframes open {
      from {
        opacity: 0;
        transform: translateY(-0.4rem);
      }
    }
  `,
})
export class HeroFacts {
  readonly hero = input.required<OwnHero>();
  readonly creature = input.required<CreatureView>();
  /** Next to the map there is only room for what is asked for in a fight. */
  readonly small = input(false);

  protected readonly touching = inject(Touching);
  private readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);
  private readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  protected readonly signed = signed;
  protected readonly metres = metres;
  protected readonly isOpen = signal(false);

  protected readonly health = computed(() => {
    const { health } = this.creature();
    return health?.type === 'NUMBERS' ? health : undefined;
  });
  protected readonly tone = computed(() => {
    const { current = 1, max = 1 } = this.health() ?? {};
    const part = current / max;
    return part > 0.5 ? '' : part > 0.2 ? 'half' : 'low';
  });

  protected ask(
    what: string,
    number: NumberView,
    figure: Figure,
    as?: (total: number) => string,
  ): void {
    this.touching.touch({ what, number, figure, as });
  }

  protected points(): void {
    if (this.touching.isChanging()) {
      this.ask('Puntos de golpe', this.hero().whole.numbers.hitPoints, 'HIT_POINTS');
    } else {
      this.isOpen.update((open) => !open);
    }
  }

  protected initiative(): void {
    const { bonus } = this.hero().whole.numbers.initiative;
    const it = { what: 'Iniciativa', number: bonus, figure: 'INITIATIVE', as: signed } as const;
    this.touching.touch(it, () => {
      const roll = { kind: 'INITIATIVE', key: '' } as const;
      void this.trying.to(this.rolling.roll(this.hero().id, roll, 'Iniciativa'));
    });
  }

  protected spend(sides: number, used: number): void {
    void this.trying.to(this.heroes.play(this.hero().id, { hitDice: { [sides]: used } }));
  }

  protected strike(kind: 'HURT' | 'HEAL' | 'TEMPORARY', amount: number): void {
    void this.trying.to(this.characters.strike(this.hero().id, kind, amount));
  }
}
