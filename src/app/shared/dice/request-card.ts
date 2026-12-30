import { Component, computed, inject, input, output } from '@angular/core';
import { HeroRequestView } from '../../core/api/models';
import { Heroes } from '../../core/heroes/heroes';
import { whatFor } from '../../core/heroes/words';
import { Icon } from '../codex/icon';
import { Trying } from '../hero/trying';

/** What the DM has asked for: who has already rolled, and how it went. */
@Component({
  selector: 'app-request-card',
  imports: [Icon],
  template: `
    @let it = request();
    <div class="top">
      <strong>
        {{ what() }}
        @if (it.whole?.difficulty; as difficulty) {
          <b>CD {{ difficulty }}</b>
        }
      </strong>
      @if (it.label) {
        <p>{{ it.label }}</p>
      }
      <button
        type="button"
        class="quiet"
        [attr.aria-label]="'Dejar de pedir ' + what()"
        (click)="close()"
      >
        <app-icon name="close" />
      </button>
    </div>
    <ul>
      @for (each of it.whole?.asked; track each.creature + (each.token ?? '')) {
        <li [class.passed]="each.passed" [class.failed]="each.passed === false">
          <span>{{ each.name }}</span>
          @if (each.total === undefined) {
            <i>aún no ha tirado</i>
          } @else {
            <b>{{ each.total }}</b>
            @if (each.passed !== undefined) {
              <app-icon [name]="each.passed ? 'check' : 'close'" />
              <span class="spoken">{{ each.passed ? 'lo consigue' : 'no lo consigue' }}</span>
            }
          }
        </li>
      }
    </ul>
    @if (it.whole?.damage; as damage) {
      <footer>
        <p>
          {{ damage.amount }} de {{ damage.type || 'daño' }}{{ damage.half ? ', o la mitad' : '' }}
        </p>
        @if (canApply()) {
          <button
            type="button"
            class="small"
            [disabled]="!hasEverybody()"
            (click)="applied.emit(it)"
          >
            {{ hasEverybody() ? 'Aplicarlo' : 'Falta alguien' }}
          </button>
        }
      </footer>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 0.5rem 0.7rem 0.6rem;
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 80%, transparent);
      box-shadow: inset 0 0 0 2.5px color-mix(in srgb, var(--gold) 55%, transparent);
      animation: open 0.35s;
    }

    .top {
      position: relative;
      padding-right: 2rem;

      p {
        color: var(--soft);
        font-style: italic;
        line-height: 1.15;
      }
    }

    strong {
      color: var(--red);
      font: 750 1.2rem/1.2 var(--title-font);

      b {
        margin-left: 0.4rem;
        color: var(--violet);
        font-variant-numeric: lining-nums;
      }
    }

    .quiet {
      position: absolute;
      top: -0.2rem;
      right: -0.3rem;
      width: 2rem;
      min-height: 2rem;
      margin: 0;
      padding: 0.4rem;

      app-icon {
        width: 100%;
      }
    }

    ul {
      margin: 0.3rem 0 0;
      padding: 0;
      list-style: none;
      font-variant-numeric: lining-nums;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 1.7rem;

      > span:first-child {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
        line-height: 1.1;
      }

      i {
        color: var(--soft);
      }

      app-icon {
        width: 1.1rem;
      }

      &.passed {
        color: var(--green);
      }

      &.failed {
        color: var(--red);
      }
    }

    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem 1rem;
      margin-top: 0.4rem;

      p {
        font-weight: 700;
      }
    }

    @keyframes open {
      from {
        opacity: 0;
        transform: translateY(-0.4rem);
      }
    }
  `,
  host: { role: 'group', '[attr.aria-label]': 'what()' },
})
export class RequestCard {
  readonly request = input.required<HeroRequestView>();
  /** Only at the table are there tokens to hurt. */
  readonly canApply = input(false);
  readonly applied = output<HeroRequestView>();

  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly what = computed(() => whatFor(this.request().kind, this.request().key));
  protected readonly hasEverybody = computed(() =>
    (this.request().whole?.asked ?? []).every(({ total }) => total !== undefined),
  );

  protected close(): void {
    void this.trying.to(this.heroes.close(this.request().id));
  }
}
