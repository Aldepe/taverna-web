import { Component, computed, inject, input, resource } from '@angular/core';
import { TallyResponse } from '../../core/api/models';
import { Rolls } from '../../core/dice/rolls';
import { written } from '../../core/heroes/words';
import { Story } from '../../core/story/story';
import { Shield } from '../codex/shield';

/** What the die of twenty has done to each one while a session was being played. Only what everybody saw. */
@Component({
  selector: 'app-evening',
  imports: [Shield],
  template: `
    @if (all().length) {
      <h2>Las cuentas de la noche</h2>
      <ul>
        @for (it of all(); track it.account; let i = $index) {
          <li [style.--i]="i">
            <app-shield [name]="it.name" [seed]="it.account" />
            <div class="who">
              <strong>{{ it.name }}</strong>
              <small>{{ it.rolls === 1 ? 'una tirada' : it.rolls + ' tiradas' }} de d20</small>
            </div>
            <p class="best" [class.none]="!it.twenties">
              <b>{{ it.twenties }}</b> {{ it.twenties === 1 ? 'veinte' : 'veintes' }}
            </p>
            <p class="worst" [class.none]="!it.ones">
              <b>{{ it.ones }}</b> {{ it.ones === 1 ? 'uno' : 'unos' }}
            </p>
            <p class="average">
              <span
                class="line"
                role="img"
                [attr.aria-label]="'De media, ' + average(it) + ' de 20'"
              >
                <i [style.width.%]="it.average * 5"></i>
                <!-- What a die does when nobody is lucky. -->
                <i class="usual"></i>
              </span>
              <span aria-hidden="true">{{ average(it) }} de media</span>
            </p>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    h2 {
      margin: 1.6rem 0 0.7rem;
      font-size: 1.5rem;
    }

    ul {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
      font-variant-numeric: lining-nums;
    }

    li {
      display: grid;
      grid-template-columns: 2.4rem minmax(7rem, 1fr) 6.2rem 5.2rem minmax(9rem, 1.3fr);
      align-items: center;
      gap: 0.3rem 1rem;
      padding: 0.45rem 0.9rem;
      border: 1.5px solid color-mix(in srgb, var(--line) 45%, transparent);
      background: color-mix(in srgb, var(--field) 65%, transparent);
      animation: come 0.45s calc(var(--i) * 0.08s) backwards cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    app-shield {
      width: 2.2rem;
    }

    .who {
      line-height: 1.15;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1rem;
    }

    b {
      display: inline-grid;
      place-items: center;
      min-width: 2.1rem;
      height: 2.1rem;
      margin-right: 0.2rem;
      padding: 0 0.3rem;
      border: 2px solid #e3b448;
      border-radius: 99px;
      outline: 1px solid var(--outline);
      font: 800 1.15rem/1 var(--title-font);
    }

    .best b {
      color: #3a2606;
      background: radial-gradient(circle at 36% 26%, #fff, #fff0 50%), #e3b448;
    }

    .worst b {
      color: #fff8e2;
      background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), #26222c;
    }

    .none {
      opacity: 0.55;
    }

    .average {
      display: grid;
      gap: 0.15rem;
      color: var(--soft);
      font-size: 1.02rem;
      line-height: 1.1;
    }

    .line {
      position: relative;
      height: 0.75rem;
      border: 1.5px solid var(--outline);
      background: #0b1433;

      i {
        display: block;
        height: 100%;
        background: linear-gradient(#6f8fe0, #2b4ea8);
        animation: grow 0.9s 0.2s backwards cubic-bezier(0.2, 0.9, 0.3, 1);
      }

      .usual {
        position: absolute;
        inset: -4px auto -4px 52.5%;
        width: 2px;
        height: auto;
        background: #e3b448;
        animation: none;
      }
    }

    @keyframes come {
      from {
        opacity: 0;
        transform: translateX(-1rem);
      }
    }

    @keyframes grow {
      from {
        width: 0;
      }
    }

    @media (max-width: 47rem) {
      li {
        grid-template-columns: 2.4rem minmax(0, 1fr) auto;
      }

      .best {
        grid-column: 3;
      }

      .worst {
        grid-row: 2;
        grid-column: 3;
      }

      .average {
        grid-row: 2;
        grid-column: 1 / 3;
      }
    }
  `,
})
export class Evening {
  readonly session = input.required<string>();

  private readonly rolls = inject(Rolls);
  private readonly story = inject(Story);

  private readonly tallies = resource({
    params: () => this.session(),
    loader: ({ params }) => this.rolls.evening(params),
  });
  /** Whoever has been the luckiest goes first. */
  protected readonly all = computed(() =>
    (this.tallies.hasValue() ? this.tallies.value() : [])
      .map((it) => ({ ...it, name: this.story.nameOf(it.account) }))
      .sort((one, other) => other.average - one.average),
  );

  protected readonly average = ({ average }: TallyResponse) =>
    written(Math.round(average * 10) / 10);
}
