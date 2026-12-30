import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { AdjustmentView } from '../../core/api/models';
import { signed } from '../../core/catalogue/words';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { shareOf } from '../../core/heroes/words';
import { Figure } from '../forms/figure';
import { Touched } from './touching';
import { Trying } from './trying';

/** Where a number comes from. Whatever the rules say, it can be corrected by hand, and it says that somebody did. */
@Component({
  selector: 'app-number-card',
  imports: [Figure],
  template: `
    <table>
      <caption class="spoken">
        De dónde sale
      </caption>
      <tbody>
        @for (share of it().number.shares; track $index) {
          <tr [class.own]="share.of === 'BY_HAND'">
            <th scope="row">{{ shareOf(share) }}</th>
            <td>{{ $first ? share.amount : signed(share.amount) }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          <td>{{ total() }}</td>
        </tr>
      </tfoot>
    </table>
    @if (it().figure) {
      <form (submit)="$event.preventDefault(); save()">
        <p>¿Tu DM dice otra cosa? Ponlo aquí, y se suma siempre.</p>
        <p class="how">
          <select #how aria-label="Cómo cambiarlo" (change)="exact.set(how.value === 'exact')">
            <option value="more" [selected]="!exact()">Sumarle</option>
            <option value="exact" [selected]="exact()">Dejarlo en</option>
          </select>
          <app-figure
            [label]="exact() ? 'El número' : 'Cuánto se suma'"
            [value]="amount()"
            [least]="exact() ? 0 : -99"
            [most]="999"
            [signed]="!exact()"
            (changed)="amount.set($event ?? 0)"
          />
          <input
            #why
            class="plain"
            maxlength="60"
            placeholder="Por qué, si quieres"
            aria-label="Por qué"
            [value]="reason()"
            (input)="reason.set(why.value)"
          />
        </p>
        <div class="actions">
          <button type="submit">Guardar</button>
          @if (before()) {
            <button type="button" class="quiet danger" (click)="remove()">Quitar el cambio</button>
          }
        </div>
      </form>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 1.2rem;
      font-variant-numeric: lining-nums;
    }

    th,
    td {
      padding: 0.2rem 0.3rem;
      border-bottom: 1px solid color-mix(in srgb, var(--gold) 50%, transparent);
      font-weight: 500;
      text-align: left;
    }

    td {
      text-align: right;
      font-weight: 700;
    }

    tfoot :is(th, td) {
      border: 0;
      border-top: 2px solid var(--gold);
      color: var(--red);
      font: 750 1.4rem/1.4 var(--title-font);
    }

    .own {
      color: var(--blue);
    }

    form {
      gap: 0.6rem;
      padding-top: 0.6rem;
    }

    .how {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;

      .plain {
        flex: 1 1 11rem;
        min-width: 0;
      }

      app-figure {
        font: 750 1.5rem/1 var(--title-font);
      }
    }
  `,
})
export class NumberCard {
  readonly hero = input.required<OwnHero>();
  readonly it = input.required<Touched>();
  readonly done = output();

  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly shareOf = shareOf;
  protected readonly total = computed(() => {
    const { as, number } = this.it();
    return as ? as(number.total) : `${number.total}`;
  });

  /** What somebody has already corrected in it. */
  protected readonly before = computed(() =>
    this.hero().whole.build.adjustments.find((each) => this.isThis(each)),
  );
  protected readonly exact = linkedSignal(() => this.before()?.exact ?? false);
  protected readonly amount = linkedSignal(() => this.before()?.amount ?? 0);
  protected readonly reason = linkedSignal(() => this.before()?.why ?? '');

  private isThis({ figure, of }: AdjustmentView): boolean {
    return figure === this.it().figure && (of ?? '') === (this.it().of ?? '');
  }

  protected save(): void {
    const { figure, of } = this.it();
    const [amount, exact] = [this.amount(), this.exact()];
    if (figure && (amount || exact)) {
      this.write({ figure, of, amount, exact, why: this.reason().trim() || undefined });
    } else {
      this.remove();
    }
  }

  protected remove(): void {
    this.write();
  }

  private write(adjustment?: AdjustmentView): void {
    this.done.emit();
    void this.trying.to(
      this.heroes.build(this.hero().id, ({ adjustments }) => ({
        adjustments: [
          ...adjustments.filter((each) => !this.isThis(each)),
          ...(adjustment ? [adjustment] : []),
        ],
      })),
    );
  }
}
