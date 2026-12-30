import { Component, computed, inject, input, output, signal } from '@angular/core';
import { KnownSpellView } from '../../core/api/models';
import { signed } from '../../core/catalogue/words';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { ABILITY_NAMES } from '../../core/heroes/words';
import { Icon } from '../codex/icon';
import { Candles } from './candles';
import { Touching } from './touching';
import { Trying } from './trying';

/** The spells that they know, and the slots that they have left. */
@Component({
  selector: 'app-hero-spells',
  imports: [Candles, Icon],
  template: `
    @let whole = hero().whole;
    @if (whole.numbers.spells.length || whole.numbers.casters.length) {
      <h2>Conjuros</h2>
      @for (it of whole.numbers.casters; track it.key) {
        <p class="magic" [class.changing]="touching.isChanging()">
          @if (whole.numbers.casters.length > 1) {
            <em>{{ it.name }}</em>
          }
          <button
            type="button"
            (click)="
              touching.touch({
                what: 'CD de sus conjuros',
                number: it.difficulty,
                figure: 'SPELL_DIFFICULTY',
                of: it.key,
              })
            "
          >
            <b>CD {{ it.difficulty.total }}</b> para resistirse
          </button>
          <button
            type="button"
            (click)="
              touching.touch({
                what: 'Ataque de sus conjuros',
                number: it.attack,
                figure: 'SPELL_ATTACK',
                of: it.key,
                as: signed,
              })
            "
          >
            <b>{{ signed(it.attack.total) }}</b> al atacar
          </button>
        </p>
      }
      @if (hero().whole.play.concentration; as it) {
        <p class="mind">
          <app-icon name="spell" />
          <span
            >Se concentra en <strong>{{ it.name }}</strong></span
          >
          <button type="button" class="quiet" (click)="forget()">Dejarlo</button>
        </p>
      }
      @if (slots().length || whole.numbers.pact) {
        <ul class="slots">
          @for (it of slots(); track it.level) {
            <li>
              @if (slots().length > 2) {
                <b class="level">{{ it.level }}</b>
              } @else {
                <span>Nivel {{ it.level }}</span>
              }
              <app-candles
                [what]="'Espacios de nivel ' + it.level"
                [most]="it.most"
                [used]="it.used"
                (changed)="spend(it.level, $event)"
              />
            </li>
          }
          @if (whole.numbers.pact; as pact) {
            <li>
              <span>Pacto, nivel {{ pact.level }}</span>
              <app-candles
                class="violet"
                what="Espacios de pacto"
                [most]="pact.slots"
                [used]="whole.play.pactSlots"
                (changed)="spendPact($event)"
              />
            </li>
          }
        </ul>
      }
      <ul class="spells">
        @for (it of spells(); track it.key) {
          <li>
            <button type="button" (click)="opened.emit(it)">
              <b class="level" [class.cantrip]="!it.level">{{ it.level || 'T' }}</b>
              <strong>{{ it.name }}</strong>
              <small>{{ detail(it) }}</small>
            </button>
          </li>
        }
      </ul>
      @if (inTheBook().length) {
        <button type="button" class="quiet" (click)="seesTheBook.set(!seesTheBook())">
          {{
            seesTheBook()
              ? 'Solo los preparados'
              : 'Ver los ' + inTheBook().length + ' del libro sin preparar'
          }}
        </button>
      }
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

    .magic {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.8rem;
      font-size: 1.05rem;

      button {
        @include bare;

        gap: 0.35em;
      }

      b {
        color: var(--violet);
      }

      em {
        color: var(--soft);
      }
    }

    .changing button {
      @include changing;
    }

    .mind {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.4rem;
      padding: 0 0.6rem;
      border-left: 4px solid var(--violet);
      background: color-mix(in srgb, var(--violet) 12%, transparent);
      font-size: 1.05rem;

      app-icon {
        flex: none;
        width: 1.2rem;
        color: var(--violet);
      }

      span {
        flex: 1;
      }

      button {
        min-height: 2.2rem;
      }
    }

    .slots {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem 1.1rem;
      margin: 0.2rem 0 0.5rem;
      padding: 0;
      list-style: none;

      li {
        display: flex;
        align-items: flex-end;
        gap: 0.55rem;
        font-size: 1.05rem;
        line-height: 1;
      }
    }

    .spells {
      @include rows;

      li {
        @include line;
      }

      button {
        @include bare;

        gap: 0.55rem;
        width: 100%;
        min-height: 1.95rem;
        line-height: 1.15;
      }

      strong {
        flex: 1;
        min-width: 0;
        font-weight: 600;
      }

      small {
        flex: none;
        color: var(--soft);
        font-size: 0.97rem;
        text-align: right;
      }
    }

    .level {
      flex: none;
      width: 1.35rem;
      border: 1.5px solid #e3b448;
      color: #fff8e2;
      background: #1e3f90;
      font: 750 0.9rem/1.3 var(--title-font);
      text-align: center;

      &.cantrip {
        background: #1f7468;
      }
    }

    .quiet {
      font-size: 1.05rem;
    }
  `,
})
export class HeroSpells {
  readonly hero = input.required<OwnHero>();
  /** Somebody wants to read one, or to cast it. */
  readonly opened = output<KnownSpellView>();

  protected readonly touching = inject(Touching);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly seesTheBook = signal(false);

  protected readonly slots = computed(() => {
    const { numbers, play } = this.hero().whole;
    return numbers.slots.flatMap((most, i) =>
      most ? [{ level: i + 1, most, used: play.slots[i + 1] ?? 0 }] : [],
    );
  });
  protected readonly inTheBook = computed(() =>
    this.hero().whole.numbers.spells.filter(({ readiness }) => readiness === 'BOOK'),
  );
  protected readonly spells = computed(() =>
    this.hero()
      .whole.numbers.spells.filter(({ readiness }) => this.seesTheBook() || readiness !== 'BOOK')
      .sort((one, other) => one.level - other.level || one.name.localeCompare(other.name, 'es')),
  );

  protected detail(it: KnownSpellView): string {
    const [first] = it.dice;
    return [
      it.readiness === 'BOOK' && 'sin preparar',
      it.level && it.readiness === 'ALWAYS' && 'siempre',
      it.concentration && 'C',
      it.ritual && 'R',
      it.attack !== undefined && signed(it.attack),
      it.save && `CD ${it.difficulty} ${ABILITY_NAMES[it.save].short}`,
      first?.formula,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected spend(level: number, used: number): void {
    void this.trying.to(this.heroes.play(this.hero().id, { slots: { [level]: used } }));
  }

  protected spendPact(pactSlots: number): void {
    void this.trying.to(this.heroes.play(this.hero().id, { pactSlots }));
  }

  /** With an empty name, there is nothing on their mind. */
  protected forget(): void {
    void this.trying.to(this.heroes.play(this.hero().id, { concentration: { name: '' } }));
  }
}
