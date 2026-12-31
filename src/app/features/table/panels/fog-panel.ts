import { Component, computed, effect, inject, signal } from '@angular/core';
import { explain } from '../../../core/problems/problems';
import { Icon, IconName } from '../../../shared/codex/icon';
import { Area, meshOver } from '../../../shared/geometry/area';
import { Covering } from '../covering';
import { Table } from '../table';
import { FogShape, Tools, WallWork } from '../tools';
import { Panel } from './panel';

const SHAPES: readonly { shape: FogShape; name: string; icon: IconName; hint?: string }[] = [
  { shape: 'BRUSH', name: 'Pincel', icon: 'draw' },
  { shape: 'BOX', name: 'Rectángulo', icon: 'rectangle' },
  {
    ...{ shape: 'OUTLINE', name: 'Polígono', icon: 'polygon' },
    hint: 'Toca cada esquina y acaba con dos toques.',
  },
];

const WORKS: readonly { work: WallWork; name: string; icon: IconName; hint: string }[] = [
  {
    ...{ work: 'WALL', name: 'Pared', icon: 'wall' },
    hint: 'Toca cada esquina y acaba con dos toques, o vuelve a la primera.',
  },
  { work: 'ROOM', name: 'Sala', icon: 'rectangle', hint: 'Arrastra de una esquina a la otra.' },
  {
    ...{ work: 'DOOR', name: 'Puerta', icon: 'door' },
    hint: 'Arrástrala encima de una pared. Para abrirla, toca su tirador.',
  },
  { work: 'DEMOLISH', name: 'Quitar', icon: 'erase', hint: 'Toca la pared que sobre.' },
];

/** What covers the map, and how it is opened. Only for the DM. */
@Component({
  selector: 'app-fog-panel',
  imports: [Panel, Icon],
  template: `
    <app-panel title="Niebla">
      @if (covering.cutting(); as part) {
        <p role="status">Preparando el mapa… {{ percent(part) }} %</p>
        <progress [value]="part" aria-label="Preparando el mapa"></progress>
      } @else if (backstage(); as fog) {
        <div class="pair" role="group" aria-label="Qué hacer con la niebla">
          <button
            type="button"
            [attr.aria-pressed]="painting() && tools.fogOpens()"
            (click)="paint(true)"
          >
            Descubrir
          </button>
          <button
            type="button"
            [attr.aria-pressed]="painting() && !tools.fogOpens()"
            (click)="paint(false)"
          >
            Tapar
          </button>
        </div>
        <fieldset>
          <legend class="spoken">Con qué</legend>
          @for (each of shapes; track each.shape) {
            <label class="kind">
              <input
                type="radio"
                name="fog-shape"
                [checked]="painting() && tools.fogShape() === each.shape"
                (change)="shape(each.shape)"
                (click)="shape(each.shape)"
              />
              <app-icon [name]="each.icon" />
              {{ each.name }}
            </label>
          }
        </fieldset>
        @if (painting()) {
          @if (tools.fogShape() === 'BRUSH') {
            <label class="reach">
              Tamaño
              <input
                #reach
                type="range"
                min="0.5"
                max="5"
                step="0.5"
                [value]="tools.fogReach()"
                (input)="tools.fogReach.set(reach.valueAsNumber)"
              />
            </label>
          } @else if (hint(); as text) {
            <p class="hint">{{ text }}</p>
          }
        }
        @if (players().length) {
          <label class="for">
            Para
            <select #only (change)="tools.fogFor.set(only.value || undefined)">
              <option value="" [selected]="!tools.fogFor()">todos</option>
              @for (player of players(); track player.account) {
                <option [value]="player.account" [selected]="tools.fogFor() === player.account">
                  solo {{ player.name }}
                </option>
              }
            </select>
          </label>
          @if (tools.fogFor(); as player) {
            <p class="hint">Ahora ves el mapa como {{ table.nameOf(player) }}.</p>
          }
        }
        <p class="all">
          <button type="button" class="quiet" (click)="everything(true)">Descubrirlo todo</button>
          <button type="button" class="quiet" (click)="everything(false)">Taparlo todo</button>
        </p>

        <label class="check apart">
          <input
            #eyes
            type="checkbox"
            [checked]="fog.eyes"
            [disabled]="busy()"
            (change)="change(eyes.checked, fog.dark)"
          />
          Los personajes descubren lo que ven
        </label>
        @if (fog.eyes) {
          <label class="check">
            <input
              #dark
              type="checkbox"
              [checked]="fog.dark"
              [disabled]="busy()"
              (change)="change(true, dark.checked)"
            />
            El mapa está a oscuras
          </label>
          @if (fog.dark) {
            <p class="hint">
              Cada uno ve lo que dice su ficha, o lo que alumbra la luz que lleve. La luz se
              enciende en la hoja de su ficha.
            </p>
          }
          <fieldset class="works">
            <legend>Paredes y puertas</legend>
            @for (each of works; track each.work) {
              <label class="kind">
                <input
                  type="radio"
                  name="wall-work"
                  [checked]="building() && tools.wallWork() === each.work"
                  (change)="work(each.work)"
                  (click)="work(each.work)"
                />
                <app-icon [name]="each.icon" />
                {{ each.name }}
              </label>
            }
          </fieldset>
          <p class="hint">
            {{ workHint() ?? 'Lo que no tiene paredes se ve entero. Dibújalas y pon las puertas.' }}
          </p>
        }
        <button type="button" class="quiet danger apart" [disabled]="busy()" (click)="remove()">
          Quitar la niebla
        </button>
      } @else {
        <p>
          Los jugadores ven el mapa entero. Con la niebla solo ven lo que tú descubras, y lo que
          quede debajo no les llega.
        </p>
        <button type="button" [disabled]="busy()" (click)="change(false, false)">
          Cubrir el mapa
        </button>
        @if (!table.preparing()) {
          <p class="hint">Este mapa ya está en la mesa: lo que hayan visto, visto está.</p>
        }
      }
      @if (problem(); as text) {
        <p role="alert">{{ text }}</p>
      }
    </app-panel>
  `,
  styleUrl: './fog-panel.scss',
})
export class FogPanel {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly covering = inject(Covering);
  protected readonly shapes = SHAPES;
  protected readonly works = WORKS;
  protected readonly busy = signal(false);
  protected readonly problem = signal('');

  protected readonly backstage = computed(() => this.table.fog()?.backstage);
  protected readonly players = computed(() => this.table.people().filter(({ dm }) => !dm));
  protected readonly painting = computed(() => this.tools.tool() === 'fog');
  protected readonly building = computed(() => this.tools.tool() === 'wall');
  protected readonly hint = computed(
    () => SHAPES.find(({ shape }) => shape === this.tools.fogShape())?.hint,
  );
  protected readonly workHint = computed(() =>
    this.building() ? WORKS.find(({ work }) => work === this.tools.wallWork())?.hint : undefined,
  );

  constructor() {
    // Whoever has left cannot be the only one who sees something.
    effect(() => {
      const only = this.tools.fogFor();
      if (only && this.players().every(({ account }) => account !== only)) {
        this.tools.fogFor.set(undefined);
      }
    });
  }

  protected percent = (part: number) => Math.round(part * 100);

  protected paint(opens: boolean): void {
    this.tools.fogOpens.set(opens);
    this.tools.use('fog');
  }

  protected shape(shape: FogShape): void {
    this.tools.fogShape.set(shape);
    this.tools.use('fog');
  }

  protected work(work: WallWork): void {
    this.tools.wallWork.set(work);
    this.tools.use('wall');
  }

  protected everything(opens: boolean): void {
    const map = this.table.map();
    if (map) {
      const all = Area.all(meshOver(map));
      const only = this.tools.fogFor();
      if (opens) {
        this.table.uncover(all, only);
      } else {
        this.table.coverAgain(all, only);
      }
    }
  }

  protected change(eyes: boolean, dark: boolean): Promise<void> {
    return this.orSay(() => this.covering.cover(eyes, dark));
  }

  protected remove(): Promise<void> {
    return this.orSay(() => this.covering.takeAway());
  }

  private async orSay(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.problem.set('');
    try {
      await work();
    } catch (problem) {
      this.problem.set(explain(problem));
    } finally {
      this.busy.set(false);
    }
  }
}
