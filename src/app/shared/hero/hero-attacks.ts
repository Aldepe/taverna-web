import { Component, computed, inject, input, signal } from '@angular/core';
import { AttackView, EmblemView } from '../../core/api/models';
import { signed } from '../../core/catalogue/words';
import { Rolling } from '../../core/dice/rolling';
import { Rolls } from '../../core/dice/rolls';
import { OwnHero } from '../../core/heroes/heroes';
import { plus, PROPERTIES } from '../../core/heroes/words';
import { Tile } from './tile';
import { Touching } from './touching';
import { Trying } from './trying';

const HANDS: EmblemView = { drawing: 'fist', enamel: 'BROWN' };
const TEETH: EmblemView = { drawing: 'saber-toothed-cat-head', enamel: 'GREEN' };
const NEAR: EmblemView = { drawing: 'crossed-swords', enamel: 'RED' };
const FAR: EmblemView = { drawing: 'high-shot', enamel: 'RED' };

const rankOf = ({ key, inUse, dice }: AttackView) =>
  key === 'hands' && !dice.includes('d') ? 2 : inUse ? 0 : 1;

/** What they attack with. One number is to hit and the other one is what it hurts. */
@Component({
  selector: 'app-hero-attacks',
  imports: [Tile],
  template: `
    <h2>
      Ataques
      @if (hero().whole.numbers.times > 1) {
        <small>{{ hero().whole.numbers.times }} en cada acción de atacar</small>
      }
    </h2>
    <ul [class.changing]="touching.isChanging()">
      @for (it of attacks(); track it.key) {
        <li [class.away]="!it.inUse" [class.both]="it.withTwoHands">
          <app-tile [of]="emblemOf(it)" />
          <div>
            <strong>{{ it.name || 'Sin armas' }}</strong>
            <small>{{ detail(it) }}</small>
          </div>
          <button
            type="button"
            class="chip hit"
            [attr.aria-label]="
              'Atacar con ' + (it.name || 'las manos') + ', ' + signed(it.hit.total)
            "
            (click)="hit(it)"
          >
            {{ signed(it.hit.total) }}
          </button>
          <button
            type="button"
            class="chip hurt"
            [class.twice]="isCritical(it)"
            [attr.aria-label]="'Daño con ' + (it.name || 'las manos') + ', ' + damageOf(it, false)"
            (click)="hurt(it, false)"
          >
            {{ isCritical(it) ? '¡Crítico! ' : '' }}{{ damageOf(it, false) }}
          </button>
          @if (it.withTwoHands) {
            <button
              type="button"
              class="chip hurt two"
              title="Con las dos manos"
              [attr.aria-label]="'Daño a dos manos, ' + damageOf(it, true)"
              (click)="hurt(it, true)"
            >
              {{ damageOf(it, true) }}
            </button>
          }
        </li>
      }
    </ul>
    @if (hero().whole.numbers.extras.length) {
      <p class="extras" role="group" aria-label="Lo que se suma al próximo daño">
        Sumar al daño
        @for (extra of hero().whole.numbers.extras; track extra.name) {
          <button
            type="button"
            [attr.aria-pressed]="extras().has(extra.name)"
            (click)="toggle(extra.name)"
          >
            {{ extra.name }} <b>{{ extra.roll.dice || '' }}{{ plus(extra.roll.bonus) }}</b>
          </button>
        }
      </p>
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
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 0.25rem 0.6rem;
      padding: 0.32rem 0;
      line-height: 1.1;
    }

    // It is in the bag, and not in the hand.
    .away {
      opacity: 0.72;
    }

    // The damage with two hands goes under the one with only one.
    .both {
      > :not(.hurt) {
        grid-row: 1 / span 2;
      }

      .two {
        grid-row: 2;
        grid-column: 4;
      }
    }

    strong {
      font-size: 1.12rem;
      font-weight: 700;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 0.97rem;
    }

    .chip {
      @include chip;
    }

    .changing .chip {
      @include changing;
    }

    .twice {
      box-shadow:
        0 0 0 2.5px #e3b448,
        0 0 12px 3px #e3b44888;
      animation: beat 0.8s infinite alternate ease-in-out;
    }

    .extras {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem 0.5rem;
      margin-top: 0.5rem;
      color: var(--soft);
      font-size: 1.02rem;

      button {
        @include bare;

        gap: 0.35rem;
        padding: 0.1rem 0.7rem;
        border: 1.5px solid var(--line);
        border-radius: 99px;
        color: var(--ink);
        font-weight: 600;

        &[aria-pressed='true'],
        &[aria-pressed='true']:hover {
          color: #1f1a14;
          background: #e3b448;
        }
      }
    }

    @keyframes beat {
      to {
        filter: brightness(1.35);
      }
    }
  `,
})
export class HeroAttacks {
  readonly hero = input.required<OwnHero>();

  protected readonly touching = inject(Touching);
  private readonly rolling = inject(Rolling);
  private readonly rolls = inject(Rolls);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly plus = plus;
  /** The features that are added to the next damage, by their names. */
  protected readonly extras = signal<ReadonlySet<string>>(new Set());

  /** What they have in their hands goes first. A fist goes last, unless it is one of those that hurt. */
  protected readonly attacks = computed(() =>
    [...this.hero().whole.numbers.attacks].sort((one, other) => rankOf(one) - rankOf(other)),
  );

  /** The last thing that they have rolled, if it was an attack that nobody could stop. */
  private readonly critical = computed(() => {
    const last = this.rolls
      .all()
      .filter(({ creature }) => creature === this.hero().id)
      .at(-1);
    const isSo =
      last?.kind === 'ATTACK' &&
      (last.natural ?? 0) >= this.hero().whole.numbers.criticalFrom &&
      last.aim?.outcome !== 'MISS';
    return isSo ? last.label : undefined;
  });

  protected isCritical({ name }: AttackView): boolean {
    return this.critical() !== undefined && this.critical() === (name ?? '');
  }

  protected emblemOf({ key, ranged }: AttackView): EmblemView {
    return key === 'hands' ? HANDS : key.startsWith('beast/') ? TEETH : ranged ? FAR : NEAR;
  }

  protected detail({ type, properties, range, mastery, withTwoHands }: AttackView): string {
    return [
      type,
      range && `${range} m`,
      ...properties
        .filter((each) => each !== 'VERSATILE' || !withTwoHands)
        .map((each) => PROPERTIES[each].toLowerCase()),
      withTwoHands && `versátil (${withTwoHands})`,
      mastery,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected damageOf({ dice, damage, withTwoHands }: AttackView, both: boolean): string {
    const formula = (both ? withTwoHands : dice) ?? '';
    return formula.includes('d')
      ? `${formula}${plus(damage.total)}`
      : `${Math.max(0, Number(formula) + damage.total)}`;
  }

  protected toggle(name: string): void {
    this.extras.update((extras) => {
      const next = new Set(extras);
      if (!next.delete(name)) {
        next.add(name);
      }
      return next;
    });
  }

  protected hit({ key, name = 'Sin armas', hit }: AttackView): void {
    this.touching.touch({ what: `Atacar con ${name}`, number: hit, as: signed }, () => {
      const roll = { kind: 'ATTACK', key } as const;
      void this.trying.to(this.rolling.roll(this.hero().id, roll, name));
    });
  }

  protected hurt(it: AttackView, twoHands: boolean): void {
    const { key, name = 'Sin armas', damage, type } = it;
    this.touching.touch({ what: `Daño con ${name}`, number: damage, as: signed }, () => {
      const extras = this.hero().whole.numbers.extras.filter((each) =>
        this.extras().has(each.name),
      );
      const critical = this.isCritical(it);
      const roll = {
        ...({ kind: 'DAMAGE', key, twoHands, critical } as const),
        extras: extras.map((each) => each.name),
      };
      const twice = critical ? ' (dos veces los dados)' : '';
      const parts = [
        { dice: this.damageOf(it, twoHands) + twice, type },
        ...extras.map(({ name: type, roll: { dice = '', bonus } }) => ({
          dice: dice + plus(bonus) + twice,
          type,
        })),
      ];
      this.extras.set(new Set());
      void this.trying.to(this.rolling.roll(this.hero().id, roll, name, parts));
    });
  }
}
