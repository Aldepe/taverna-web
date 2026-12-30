import { Component, computed, inject, signal } from '@angular/core';
import { filter, firstValueFrom } from 'rxjs';
import { signed } from '../../core/catalogue/words';
import { Rolls } from '../../core/dice/rolls';
import { ABILITY_KEYS, ABILITY_NAMES, AbilityKey } from '../../core/heroes/words';
import { Figure } from '../../shared/forms/figure';
import { Steps } from '../../shared/forms/steps';
import { Decision } from '../../shared/hero/decision/decision';
import { Trying } from '../../shared/hero/trying';
import { Making, Method } from './making';

const METHODS: readonly { method: Method; name: string; hint: string }[] = [
  {
    ...{ method: 'usual', name: 'Las recomendadas' },
    hint: 'Son las que van mejor con tu clase. Toca una y luego otra para cambiarlas de sitio.',
  },
  {
    ...{ method: 'dice', name: 'Tirar 4d6' },
    hint: 'Seis veces cuatro dados, sin contar el peor de cada vez. Lo ven todos. Luego se cambian de sitio tocándolas.',
  },
  {
    ...{ method: 'points', name: '27 puntos' },
    hint: 'Cada una empieza en 8 y llega hasta 15. Las últimas subidas cuestan el doble.',
  },
  { method: 'hand', name: 'A mano', hint: 'Escribe las que tengas.' },
];

const POINTS = 27;
const LEAST = 8;
const MOST = 15;
/** Over thirteen, each step costs two. */
const costOf = (score: number) => score - LEAST + Math.max(0, score - 13);

/** What they are good at. The background adds what it has to add, and the numbers already have it. */
@Component({
  selector: 'app-scores-step',
  imports: [Decision, Figure, Steps],
  template: `
    <h1>¿Qué se le da bien?</h1>
    <p class="hint">{{ about().hint }}</p>
    <ol>
      @for (it of abilities(); track it.key) {
        <li [class.good]="it.isUseful" [class.held]="held() === it.key">
          <button
            type="button"
            class="card"
            [disabled]="!canSwap()"
            [attr.aria-pressed]="canSwap() ? held() === it.key : null"
            [attr.aria-label]="it.name + ', ' + it.total"
            (click)="touch(it.key)"
          >
            <span class="name">{{ it.name }}</span>
            <b>{{ it.total }}</b>
            <span>{{ signed(it.modifier) }}</span>
          </button>
          @if (it.added) {
            <i>{{ signed(it.added) }}</i>
          }
          @if (making.method() === 'points') {
            <app-steps
              [of]="it.name"
              [value]="it.score"
              [least]="8"
              [most]="mostOf(it.score)"
              (changed)="making.scoreOf(it.key, $event)"
            />
          } @else if (making.method() === 'hand') {
            <app-figure
              [value]="it.score"
              [label]="it.name + ', sin sumar nada'"
              [least]="1"
              [most]="30"
              (changed)="making.scoreOf(it.key, $event ?? 10)"
            />
          }
        </li>
      }
    </ol>
    <p class="methods" role="group" aria-label="Cómo decidirlas">
      @for (it of methods; track it.method) {
        <button
          type="button"
          [attr.aria-pressed]="it.method === making.method()"
          [disabled]="rolling()"
          (click)="use(it.method)"
        >
          {{ it.name }}
        </button>
      }
      @if (making.method() === 'points') {
        <b>{{ left() }} puntos sin gastar</b>
      }
    </p>
    @if (making.numbers(); as numbers) {
      @for (it of making.raises(); track it.path) {
        <app-decision [decision]="it" [numbers]="numbers" (picked)="making.pick(it.path, $event)" />
      }
    }
  `,
  styles: `
    @use '../../shared/hero/hero' as *;

    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    h1 {
      font-size: clamp(1.7rem, 3vw, 2.2rem);
    }

    .hint {
      max-width: 44rem;
      color: var(--soft);
    }

    ol {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 0.6rem;
      max-width: 54rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 0.3rem;
      padding-bottom: 0.6rem;
      border: 1.5px solid var(--line);
      border-top: 5px solid var(--red);
      background: color-mix(in srgb, var(--field) 82%, transparent);
      transition:
        transform 0.25s,
        background 0.25s;

      &.good {
        background: color-mix(in srgb, var(--gold) 30%, var(--field));
      }

      &.held {
        box-shadow: 0 0 0 4px var(--blue);
        transform: translateY(-6px) rotate(-1.5deg);
      }
    }

    .card {
      @include bare;

      display: grid;
      justify-items: center;
      justify-content: center;
      width: 100%;
      padding: 0.4rem 0.2rem 0;
      font-weight: 700;
      line-height: 1.1;
    }

    .name {
      color: var(--red);
      font: 750 1.1rem/1.2 var(--title-font);
    }

    b {
      font: 800 2.6rem/1.05 var(--title-font);
      font-variant-numeric: lining-nums;
    }

    i {
      position: absolute;
      top: 1.7rem;
      right: 0.3rem;
      padding: 0 0.4rem;
      border-radius: 99px;
      color: #fff;
      background: #24602f;
      font: 700 0.9rem/1.45 var(--text-font);
    }

    app-figure {
      color: var(--soft);
    }

    .methods {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;

      button {
        @include bare;

        min-height: 2.4rem;
        padding: 0 1.1rem;
        border: 1.5px solid var(--line);
        border-radius: 99px;
        background: var(--field);
        font-weight: 600;

        &[aria-pressed='true'],
        &[aria-pressed='true']:hover {
          color: #1f1a14;
          background: #e3b448;
        }
      }

      b {
        margin-left: 0.6rem;
        font: 700 1.1rem/1 var(--text-font);
      }
    }

    @media (max-width: 47rem) {
      ol {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  `,
})
export class ScoresStep {
  protected readonly making = inject(Making);
  private readonly rolls = inject(Rolls);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly methods = METHODS;
  protected readonly rolling = signal(false);
  /** The one that is going to another place. */
  protected readonly held = signal<AbilityKey | undefined>(undefined);

  protected readonly about = computed(() =>
    METHODS.find(({ method }) => method === this.making.method())!,
  );
  protected readonly canSwap = computed(() => /usual|dice/.test(this.making.method()));
  protected readonly abilities = computed(() => {
    const useful = this.making.heroClass()?.heroClass?.primary ?? [];
    const numbers = new Map(this.making.numbers()?.abilities.map((it) => [it.ability, it]));
    return ABILITY_KEYS.map((key) => {
      const score = this.making.build().scores[key] ?? 10;
      const total = numbers.get(key)?.score.total ?? score;
      return {
        ...{ key, name: ABILITY_NAMES[key].name, score, total, added: total - score },
        modifier: Math.floor((total - 10) / 2),
        isUseful: useful.includes(key),
      };
    });
  });
  protected readonly left = computed(
    () => POINTS - this.abilities().reduce((all, { score }) => all + costOf(score), 0),
  );

  /** As far as the points that are left can take it. */
  protected mostOf(score: number): number {
    let most = score;
    while (most < MOST && costOf(most + 1) - costOf(score) <= this.left()) {
      most++;
    }
    return most;
  }

  protected touch(key: AbilityKey): void {
    const held = this.held();
    if (held && held !== key) {
      this.making.swap(held, key);
      this.held.set(undefined);
    } else {
      this.held.set(held ? undefined : key);
    }
  }

  protected async use(method: Method): Promise<void> {
    this.held.set(undefined);
    this.making.use(method);
    if (method === 'dice') {
      this.rolling.set(true);
      const scores: number[] = [];
      for (const key of ABILITY_KEYS) {
        await this.trying.to(this.roll(ABILITY_NAMES[key].name).then((it) => scores.push(it)));
      }
      if (scores.length === ABILITY_KEYS.length) {
        this.making.score(scores);
      }
      this.rolling.set(false);
    }
  }

  /** The server rolls them, so that nobody has to believe anybody. */
  private async roll(ability: string): Promise<number> {
    const label = `Puntuación de ${ability}`;
    const answer = firstValueFrom(this.rolls.news.pipe(filter((roll) => roll.label === label)));
    await this.rolls.loose('4d6kh3', { label });
    return (await answer).total ?? 10;
  }
}
