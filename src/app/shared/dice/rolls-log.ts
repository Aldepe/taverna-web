import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Enamel, HeroRequestView, Portion, RollView } from '../../core/api/models';
import { Rolling } from '../../core/dice/rolling';
import { Rolls } from '../../core/dice/rolls';
import { detailOf, isAProposal, outcomeOf, purposeOf } from '../../core/dice/telling';
import { Heroes } from '../../core/heroes/heroes';
import { Story } from '../../core/story/story';
import { Trying } from '../hero/trying';
import { ENAMEL_NAMES, ENAMELS } from '../medal/enamels';
import { AskForm } from './ask-form';
import { RequestCard } from './request-card';

const PORTIONS: Record<Portion, string> = {
  ALL: 'recibe todo',
  HALF: 'recibe la mitad',
  NOTHING: 'no recibe nada',
};

/** Everything that has been rolled, the last one first. The ones that are still rolling do not tell what comes out. */
@Component({
  selector: 'app-rolls-log',
  imports: [AskForm, DatePipe, RequestCard],
  template: `
    <form (submit)="$event.preventDefault(); roll(box)">
      <input
        #box
        class="plain"
        maxlength="60"
        autocomplete="off"
        spellcheck="false"
        placeholder="1d20+5, 2d6…"
        aria-label="Qué dados tiras"
      />
      <button type="submit" class="small">Tirar</button>
    </form>
    <p class="mine">
      <button
        type="button"
        class="quiet"
        [attr.aria-expanded]="isPainting()"
        (click)="rolls.bringColour(); isPainting.set(!isPainting())"
      >
        Mis dados
      </button>
      @if (story.dm()) {
        <button
          type="button"
          class="quiet"
          [attr.aria-expanded]="isAsking()"
          (click)="isAsking.set(!isAsking())"
        >
          Pedir una tirada
        </button>
      }
    </p>
    @if (isPainting()) {
      <div class="open">
        <div class="enamels" role="group" aria-label="El color de mis dados">
          @for (enamel of enamels; track enamel) {
            <button
              type="button"
              [attr.aria-label]="names[enamel]"
              [title]="names[enamel]"
              [attr.aria-pressed]="enamel === rolls.enamel()"
              [style.background]="colours[enamel]"
              (click)="paint(enamel)"
            ></button>
          }
        </div>
        <label class="check">
          <input
            #hand
            type="checkbox"
            [checked]="rolling.byHand()"
            (change)="rolling.byHand.set(hand.checked)"
          />
          Tiro con dados de verdad y escribo lo que sale
        </label>
      </div>
    }
    @if (isAsking()) {
      <div class="open">
        <app-ask-form (done)="isAsking.set(false)" />
      </div>
    }
    @if (story.dm()) {
      @for (request of heroes.requests(); track request.id) {
        <app-request-card
          [request]="request"
          [canApply]="canApply()"
          (applied)="applied.emit($event)"
        />
      }
    }
    <ol>
      @for (it of all(); track it.id) {
        @let isRolling = rolls.rolling().has(it.id);
        <li [class.rolling]="isRolling">
          <strong [style.--c]="colours[it.enamel]" [class]="tone(it, isRolling)">{{
            isRolling ? '…' : it.covered ? '?' : it.total
          }}</strong>
          <div>
            <p>
              <b>{{ it.name || 'Alguien' }}</b> {{ purposeOf(it) }}
            </p>
            @if (!isRolling) {
              <small>
                {{ detailOf(it) }}
                @if (it.secrecy !== 'EVERYBODY') {
                  <i>{{ it.secrecy === 'BLIND' ? 'a ciegas' : 'en secreto' }}</i>
                }
              </small>
              @if (outcomeOf(it); as outcome) {
                <p class="outcome">
                  {{ outcome }}
                  @if (it.aim?.portion; as portion) {
                    <i>{{ portions[portion] }}</i>
                  }
                </p>
              }
              @if (story.dm() && isAProposal(it)) {
                <p class="settle">
                  <button type="button" class="small" (click)="settle(it, 'ALL')">Todo</button>
                  <button type="button" class="small" (click)="settle(it, 'HALF')">Mitad</button>
                  <button type="button" class="small" (click)="settle(it, 'NOTHING')">Nada</button>
                </p>
              }
            }
          </div>
          <time [attr.datetime]="it.at">{{ it.at | date: 'HH:mm' }}</time>
        </li>
      } @empty {
        <li class="none">Todavía no ha tirado nadie.</li>
      }
    </ol>
    @if (rolls.hasMore() && all().length) {
      <button type="button" class="quiet" (click)="more()">Ver las de antes</button>
    }
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      gap: 0.6rem;
      padding: 0.8rem 1.1rem 1.4rem;
    }

    form {
      display: flex;
      gap: 0.5rem;

      .plain {
        flex: 1;
        min-width: 0;
        min-height: 2.5rem;
        font-variant-numeric: lining-nums;
      }

      button {
        min-height: 2.5rem;
      }
    }

    .mine {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.2rem;

      .quiet {
        min-height: 2rem;
        font-size: 1.08rem;
      }
    }

    .open {
      display: grid;
      gap: 0.6rem;
      padding: 0.6rem 0.7rem;
      border: 1.5px solid color-mix(in srgb, var(--line) 50%, transparent);
      animation: open 0.3s;
    }

    .enamels {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;

      button {
        width: 1.8rem;
        min-height: 1.8rem;
        padding: 0;
        border-width: 2px;
        border-radius: 50%;

        &::after {
          display: none;
        }

        &[aria-pressed='true'] {
          box-shadow: 0 0 0 4px var(--red);
        }
      }
    }

    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: flex-start;
      gap: 0.7rem;
      padding: 0.4rem 0;
      border-bottom: 1px solid color-mix(in srgb, var(--gold) 45%, transparent);
      font-variant-numeric: lining-nums;
      line-height: 1.2;
      animation: come 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);

      &.none {
        border: 0;
        color: var(--soft);
      }

      div {
        flex: 1;
        min-width: 0;
      }

      small,
      time {
        color: var(--soft);
        font-size: 0.95rem;
      }

      i {
        color: var(--violet);
      }
    }

    strong {
      flex: none;
      display: grid;
      place-items: center;
      min-width: 2.5rem;
      height: 2.5rem;
      padding: 0 0.4rem;
      border: 2.5px solid #e3b448;
      border-radius: 99px;
      outline: 1px solid var(--outline);
      color: #fff8e2;
      background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), var(--c);
      font: 800 1.3rem/1 var(--title-font);

      &.best {
        color: #3a2606;
        background: radial-gradient(circle at 36% 26%, #fff, #fff0 50%), #e3b448;
      }

      &.worst {
        background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), #26222c;
      }
    }

    .rolling strong {
      animation: spin 0.7s infinite linear;
    }

    .outcome {
      font-weight: 650;
    }

    .settle {
      display: flex;
      gap: 0.4rem;
      margin-top: 0.25rem;

      button {
        min-height: 2.1rem;
        padding: 0 0.9rem;
        border-width: 2px;
        font-size: 1.02rem;
      }
    }

    @keyframes open {
      from {
        opacity: 0;
        transform: translateY(-0.4rem);
      }
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: translateX(-1rem);
      }
    }

    @keyframes spin {
      to {
        transform: rotate(1turn);
      }
    }
  `,
})
export class RollsLog {
  protected readonly story = inject(Story);
  protected readonly heroes = inject(Heroes);
  protected readonly rolls = inject(Rolls);
  protected readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);

  /** At the table, the damage of what has been asked for can be given to the tokens. */
  readonly canApply = input(false);
  readonly applied = output<HeroRequestView>();

  protected readonly isPainting = signal(false);
  protected readonly isAsking = signal(false);
  protected readonly colours = ENAMELS;
  protected readonly names = ENAMEL_NAMES;
  protected readonly enamels = Object.keys(ENAMELS) as Enamel[];
  protected readonly portions = PORTIONS;
  protected readonly detailOf = detailOf;
  protected readonly outcomeOf = outcomeOf;
  protected readonly purposeOf = purposeOf;
  protected readonly isAProposal = isAProposal;
  protected readonly all = computed(() => [...this.rolls.all()].reverse());

  protected tone({ natural }: RollView, isRolling: boolean): string {
    return isRolling ? '' : natural === 20 ? 'best' : natural === 1 ? 'worst' : '';
  }

  /** What is written stays when the server does not understand it, to correct it. */
  protected async roll(box: HTMLInputElement): Promise<void> {
    const formula = box.value.trim();
    if (formula && (await this.trying.to(this.rolling.loose(formula)))) {
      box.value = '';
    }
  }

  protected paint(enamel: Enamel): void {
    void this.trying.to(this.rolls.paint(enamel));
  }

  protected settle({ id }: RollView, portion: Portion): void {
    void this.trying.to(this.rolls.settle(id, portion));
  }

  protected more(): void {
    void this.trying.to(this.rolls.older());
  }
}
