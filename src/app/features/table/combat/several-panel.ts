import { Component, computed, inject, OnDestroy } from '@angular/core';
import { BlowKind } from '../../../core/api/models';
import { Heroes } from '../../../core/heroes/heroes';
import { ABILITY_NAMES } from '../../../core/heroes/words';
import { Trying } from '../../../shared/hero/trying';
import { Creatures } from '../creature/creatures';
import { healthOf } from '../../../shared/health/health';
import { Portrait } from '../../../shared/codex/portrait';
import { Strike } from '../../../shared/health/strike';
import { Panel } from '../panels/panel';
import { Table } from '../table';
import { Tools } from '../tools';
import { Blow, Combat, Share } from './combat';

/** One blow for several at once, as with a fireball. They are chosen here, on the map or in the frieze. */
@Component({
  selector: 'app-several-panel',
  imports: [Panel, Portrait, Strike],
  template: `
    @let blow = combat.blow();
    <app-panel [title]="blow?.label ?? 'Daño a varios'">
      @if (blow) {
        @if (blow.damage; as damage) {
          <p class="blow">
            {{ damage.amount }} de {{ damage.type || 'daño'
            }}{{ damage.half ? ', o la mitad si lo resisten' : '' }}
          </p>
        }
        <p class="hint">Toca en el mapa, en el friso o aquí a quien alcanza.</p>
        <div class="then">
          @if (blow.save; as save) {
            <button
              type="button"
              class="small"
              [disabled]="!combat.targets()?.size"
              (click)="ask(blow)"
            >
              Pedir salvación de {{ abilities[save.key].name }}, CD {{ save.difficulty }}
            </button>
          }
          @if (blow.damage; as damage) {
            <button
              type="button"
              class="quiet"
              [disabled]="!combat.targets()?.size"
              (click)="strike('HURT', damage.amount)"
            >
              Aplicarlo sin tirar
            </button>
          }
        </div>
      } @else {
        <p class="hint">
          Tócalos en el mapa, en el friso o aquí. Con otro toque se llevan la mitad, y con otro más,
          nada.
        </p>
        <app-strike
          who="los elegidos"
          [temporary]="false"
          (struck)="strike($event.kind, $event.amount)"
        />
      }
      <p class="chosen" aria-live="polite">{{ chosen() }}</p>
      <ul>
        @for (token of all(); track token.id) {
          @let share = combat.targets()?.get(token.id);
          <li [class.chosen]="share">
            <app-portrait [of]="token.creature" />
            <span class="name">
              {{ token.creature.name }}
              <small>{{ health(token.creature) }}</small>
            </span>
            <span
              class="shares"
              role="group"
              [attr.aria-label]="'Cuánto se lleva ' + token.creature.name"
            >
              @for (each of shares; track each.share) {
                <button
                  type="button"
                  [attr.aria-pressed]="share === each.share"
                  [attr.aria-label]="each.name"
                  [title]="each.name"
                  (click)="combat.choose(token.id, share === each.share ? undefined : each.share)"
                >
                  {{ each.sign }}
                </button>
              }
            </span>
          </li>
        } @empty {
          <li>Nadie tiene puntos de golpe apuntados todavía.</li>
        }
      </ul>
    </app-panel>
  `,
  styles: `
    .hint,
    small {
      color: var(--soft);
    }

    p.chosen {
      font-weight: 700;
    }

    .blow {
      font-weight: 700;
    }

    .then {
      display: grid;
      justify-items: start;
      gap: 0.2rem;

      .small {
        padding-block: 0.25rem;
      }
    }

    ul {
      display: grid;
      gap: 0.3rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    app-portrait {
      flex: none;
      width: 2.2rem;
      border-width: 2px;
    }

    li.chosen app-portrait {
      border-color: #d8402f;
      box-shadow: 0 0 0 2px #d8402f;
    }

    .name {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      line-height: 1.1;
    }

    small {
      display: block;
      font-size: 0.95rem;
      font-variant-numeric: lining-nums;
    }

    .shares {
      display: flex;
      gap: 0.3rem;
    }

    .shares button {
      width: 2.5rem;
      min-height: 2.5rem;
      padding: 0;
      border: 1.5px solid var(--line);
      outline: 0;
      color: var(--ink);
      background: none;
      font-size: 1.15rem;
      text-shadow: none;

      &[aria-pressed='true'] {
        color: #fff8e2;
        background: #a01f18;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 1px;
      }
    }
  `,
})
export class SeveralPanel implements OnDestroy {
  private readonly table = inject(Table);
  private readonly creatures = inject(Creatures);
  private readonly tools = inject(Tools);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly combat = inject(Combat);

  protected readonly health = healthOf;
  protected readonly shares: readonly { share: Share; sign: string; name: string }[] = [
    { share: 'whole', sign: '✓', name: 'Todo el daño' },
    { share: 'half', sign: '½', name: 'La mitad' },
  ];
  protected readonly all = computed(() =>
    [...this.table.tokens().values()]
      .filter(({ creature }) => creature.health)
      .sort((a, b) => a.creature.name.localeCompare(b.creature.name, 'es', { numeric: true })),
  );
  protected readonly chosen = computed(() => {
    const shares = [...(this.combat.targets()?.values() ?? [])];
    const halves = shares.filter((share) => share === 'half').length;
    if (!shares.length) {
      return 'Todavía no has elegido a nadie.';
    }
    const many = shares.length === 1 ? 'Uno elegido' : `${shares.length} elegidos`;
    return halves ? `${many}, ${halves} con la mitad.` : `${many}.`;
  });

  protected readonly abilities = ABILITY_NAMES;

  constructor() {
    this.combat.aim();
  }

  /** The monsters roll at once, and each player when they see it. */
  protected async ask({ label, save, damage }: Blow): Promise<void> {
    const tokens = [...(this.combat.targets()?.keys() ?? [])].filter((token) =>
      this.table.tokens().has(token),
    );
    if (save && tokens.length) {
      const { key, difficulty } = save;
      const question = {
        ...{ kind: 'SAVE' as const, key, label, difficulty, blind: false },
        ...{ damage, characters: [], tokens },
      };
      if (await this.trying.to(this.heroes.ask(question))) {
        this.tools.close();
        this.tools.openMargin('rolls');
      }
    }
  }

  ngOnDestroy(): void {
    this.combat.forget();
  }

  protected strike(kind: BlowKind, amount: number): void {
    const there = this.table.tokens();
    const targets = [...this.combat.targets()!]
      .filter(([token]) => there.has(token))
      .map(([token, share]) => ({ token, half: share === 'half' }));
    if (targets.length) {
      void this.creatures.strike(kind, amount, targets);
      this.tools.close();
    }
  }
}
