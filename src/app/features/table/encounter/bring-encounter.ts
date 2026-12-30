import { Component, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import { EncounterView, EnemyView } from '../../../core/api/models';
import { Encounters } from '../../../core/encounters/encounters';
import { Story } from '../../../core/story/story';
import { STATUSES } from '../../../core/story/kinds';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { Weight } from '../../../shared/encounters/weight';
import { Combat } from '../combat/combat';
import { Maps } from '../maps';
import { Table } from '../table';

/** An encounter that comes to the map. The page knows where there is room for the ones without a place. */
export interface Ambush {
  encounter: EncounterView;
  /** Nobody else sees them until the DM says so. */
  hidden: boolean;
  /** The combat begins with them, or they join it. */
  fight: boolean;
  /** Its enemies wait on the map that is open, so their places are good. */
  isItsMap: boolean;
}

const WHEN = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short' });

/** Chooses an encounter that was prepared at home and how its enemies come to the map. */
@Component({
  selector: 'app-bring-encounter',
  imports: [Dialog, Icon, Portrait, Weight],
  template: `
    <app-dialog #dialog title="Sacar un encuentro" (closed)="chosen.set(undefined)">
      <ng-template>
        @if (encounter(); as it) {
          <h3>{{ cover()?.title }}</h3>
          @if (it.enemies.length) {
            <ul class="enemies">
              @for (enemy of it.enemies; track enemy.id) {
                <li>
                  <app-portrait
                    [of]="{ name: enemy.name, image: enemy.face, emblem: enemy.emblem }"
                  />
                  <span>{{ enemy.name }}</span> <b>×{{ enemy.count }}</b>
                </li>
              }
            </ul>
            <app-weight [of]="it" />
            @if (warning(); as words) {
              <p class="warning">{{ words }}</p>
            }
            <p>{{ where() }}</p>
            <label class="check">
              <input
                #hide
                type="checkbox"
                [checked]="hidden()"
                (change)="hidden.set(hide.checked)"
              />
              Que no los vean todavía
            </label>
            <label class="check">
              <input
                #begin
                type="checkbox"
                [checked]="fight()"
                (change)="fight.set(begin.checked)"
              />
              {{ combat.on() ? 'Que se unan al combate' : 'Que empiece el combate' }}
            </label>
            <div class="actions">
              <button type="button" data-first (click)="bring(it)">Sacarlos al mapa</button>
              <button type="button" class="quiet" (click)="chosen.set(undefined)">Otro</button>
            </div>
          } @else {
            <p>No tiene ningún enemigo todavía.</p>
            <button type="button" class="quiet" (click)="chosen.set(undefined)">Otro</button>
          }
        } @else if (chosen()) {
          <p>Buscándolo…</p>
        } @else if (all().length) {
          <ul>
            @for (each of all(); track each.id) {
              <li>
                <button type="button" class="choice" (click)="choose(each.id)">
                  <app-icon name="combat" />
                  <span>{{ each.title }}</span>
                  <small>{{ statuses[each.status!] }}</small>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p>
            Los encuentros se preparan en la campaña, desde «Encuentros» o desde el bestiario. Para
            un monstruo suelto, búscalo en «Consultar».
          </p>
        }
      </ng-template>
    </app-dialog>
  `,
  styles: `
    h3 {
      font-size: 1.35rem;
    }

    ul {
      display: grid;
      max-height: 20rem;
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }

    .choice {
      width: 100%;

      span {
        flex: 1;
      }

      small {
        color: var(--soft);
        font-size: 1.05rem;
      }

      app-icon {
        width: 1.7rem;
        padding: 0.2rem;
        border-radius: 3px;
        color: #fff8e2;
        background: #7a1a4c;
      }
    }

    .enemies {
      grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
      gap: 0.5rem 1rem;

      li {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        line-height: 1.15;
      }

      app-portrait {
        flex: none;
        width: 2.6rem;
        border-width: 2.5px;
      }

      b {
        font-family: var(--title-font);
        font-variant-numeric: lining-nums;
      }
    }

    .warning {
      padding: 0.3rem 0.9rem;
      border-left: 4px solid var(--red);
      background: color-mix(in srgb, var(--red) 9%, transparent);
    }
  `,
})
export class BringEncounter {
  readonly brought = output<Ambush>();

  private readonly story = inject(Story);
  private readonly encounters = inject(Encounters);
  private readonly table = inject(Table);
  private readonly maps = inject(Maps);
  protected readonly combat = inject(Combat);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  protected readonly statuses = STATUSES;
  protected readonly chosen = signal<string | undefined>(undefined);
  protected readonly hidden = signal(true);
  protected readonly fight = signal(false);
  protected readonly cover = computed(() => this.story.known().get(this.chosen() ?? ''));
  protected readonly encounter = computed(() => this.encounters.of(this.chosen()));
  /** The ones that are ready go first, and at the end the ones that are over. */
  protected readonly all = computed(() => {
    const place = { READY: 0, DRAFT: 1, DONE: 2 } as Record<string, number>;
    return this.story
      .covers()
      .filter(({ kind }) => kind === 'ENCOUNTER')
      .sort((one, other) => place[one.status!] - place[other.status!]);
  });
  private readonly isItsMap = computed(
    () => !!this.table.map() && this.cover()?.backstage?.map === this.table.map()?.id,
  );
  private readonly placed = computed(() =>
    (this.encounter()?.enemies ?? []).reduce((all, { spots }) => all + spots.length, 0),
  );
  protected readonly where = computed(() => {
    const [map, theirs] = [this.table.map()?.name, this.cover()?.backstage?.map];
    if (this.isItsMap() && this.placed()) {
      return 'Cada uno saldrá donde lo dejaste. Los que no tenían sitio, donde estás mirando.';
    }
    const other = this.maps.all.value()?.find(({ id }) => id === theirs)?.name;
    return other && !this.isItsMap()
      ? `Los preparaste para «${other}», y aquí está «${map}». Saldrán donde estás mirando.`
      : 'Saldrán donde estás mirando.';
  });
  protected readonly warning = computed(() => {
    const { begunAt } = this.encounter() ?? {};
    return begunAt
      ? `Ya salieron a la mesa el ${WHEN.format(new Date(begunAt))}. Si los sacas otra vez, habrá más.`
      : '';
  });

  constructor() {
    effect(() => this.encounters.bring(this.chosen()));
  }

  /** Without one, the DM chooses it here. */
  open(encounter?: string): void {
    this.chosen.set(encounter);
    this.dialog().open();
  }

  protected choose(encounter: string): void {
    this.chosen.set(encounter);
  }

  protected bring(encounter: EncounterView): void {
    const [hidden, fight, isItsMap] = [this.hidden(), this.fight(), this.isItsMap()];
    // Closing it forgets which one it was.
    this.dialog().close();
    this.brought.emit({ encounter, hidden, fight, isItsMap });
  }
}

/** Each one of these enemies, with its place if it has one. */
export const eachOf = ({ id, count, spots, size }: EnemyView) =>
  Array.from({ length: count }, (_, i) => ({ who: id, size, spot: spots[i] }));
