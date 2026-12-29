import { Component, computed, inject } from '@angular/core';
import { Colour, DrawingKind, Thickness } from '../../../core/api/models';
import { Icon, IconName } from '../../../shared/codex/icon';
import { INKS } from '../inks';
import { Table } from '../table';
import { Tools } from '../tools';
import { Panel } from './panel';

const KINDS: readonly { kind: DrawingKind; icon: IconName; name: string; hint?: string }[] = [
  { kind: 'FREEHAND', icon: 'freehand', name: 'A mano' },
  { kind: 'LINE', icon: 'line', name: 'Línea' },
  {
    ...{ kind: 'ARROW', icon: 'arrow', name: 'Flecha' },
    hint: 'Arrástrala, o toca cada esquina y acaba con dos toques.',
  },
  { kind: 'RECTANGLE', icon: 'rectangle', name: 'Rectángulo' },
  { kind: 'CIRCLE', icon: 'circle', name: 'Círculo', hint: 'Arrastra desde el centro.' },
  {
    ...{ kind: 'POLYGON', icon: 'polygon', name: 'Polígono' },
    hint: 'Toca cada esquina y acaba con dos toques.',
  },
  { kind: 'TEXT', icon: 'text', name: 'Texto', hint: 'Toca el mapa donde quieras escribir.' },
];

const COLOURS: readonly { colour: Colour; name: string }[] = [
  { colour: 'RED', name: 'Rojo' },
  { colour: 'GOLD', name: 'Dorado' },
  { colour: 'GREEN', name: 'Verde' },
  { colour: 'BLUE', name: 'Azul' },
  { colour: 'PURPLE', name: 'Morado' },
  { colour: 'BLACK', name: 'Negro' },
  { colour: 'WHITE', name: 'Blanco' },
];

const WIDTHS: readonly { thickness: Thickness; name: string; high: number }[] = [
  { thickness: 'FINE', name: 'Fino', high: 2 },
  { thickness: 'MEDIUM', name: 'Medio', high: 5 },
  { thickness: 'BROAD', name: 'Grueso', high: 9 },
];

/** With what to draw. */
@Component({
  selector: 'app-ink-panel',
  imports: [Panel, Icon],
  template: `
    <app-panel title="Dibujar">
      <fieldset class="kinds">
        <legend class="spoken">Qué dibujar</legend>
        @for (each of kinds; track each.kind) {
          <label class="kind" [title]="each.name">
            <input
              type="radio"
              name="kind"
              [checked]="tools.kind() === each.kind"
              (change)="tools.kind.set(each.kind)"
            />
            <app-icon [name]="each.icon" />
            <span class="spoken">{{ each.name }}</span>
          </label>
        }
      </fieldset>
      @if (hint(); as text) {
        <p class="hint">{{ text }}</p>
      }
      <fieldset class="colours">
        <legend class="spoken">Color</legend>
        @for (each of colours; track each.colour) {
          <label class="colour" [title]="each.name" [style.--ink-colour]="inks[each.colour]">
            <input
              type="radio"
              name="colour"
              [checked]="tools.colour() === each.colour"
              (change)="tools.colour.set(each.colour)"
            />
            <span class="spoken">{{ each.name }}</span>
          </label>
        }
      </fieldset>
      <fieldset>
        <legend class="spoken">{{ tools.kind() === 'TEXT' ? 'Tamaño' : 'Grosor' }}</legend>
        @for (each of widths; track each.thickness) {
          <label class="width" [title]="each.name" [style.--high.px]="each.high">
            <input
              type="radio"
              name="thickness"
              [checked]="tools.thickness() === each.thickness"
              (change)="tools.thickness.set(each.thickness)"
            />
            <span class="spoken">{{ each.name }}</span>
          </label>
        }
      </fieldset>
      @if (canBeFilled()) {
        <label class="check">
          <input
            type="checkbox"
            #fill
            [checked]="tools.filled()"
            (change)="tools.filled.set(fill.checked)"
          />
          Rellenar
        </label>
      }
      @if (table.dm()) {
        <label class="check">
          <input
            type="checkbox"
            #hide
            [checked]="tools.secret()"
            (change)="tools.secret.set(hide.checked)"
          />
          Que no lo vean los jugadores
        </label>
        <label class="check apart">
          <input
            type="checkbox"
            #allow
            [checked]="table.playersDraw()"
            (change)="table.letPlayersDraw(allow.checked)"
          />
          Los jugadores también pueden dibujar
        </label>
      }
    </app-panel>
  `,
  styles: `
    fieldset {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
      margin: 0;
      padding: 0;
      border: 0;
    }

    label {
      position: relative;
      cursor: pointer;
    }

    // The pictures say which one is chosen, and the buttons are still there for the keyboard.
    input[type='radio'] {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .kind,
    .width {
      display: grid;
      place-items: center;
      height: 2.75rem;
      border: 2px solid transparent;
      border-radius: 4px;

      &:has(:checked) {
        color: var(--on-lapis);
        background: var(--lapis);
        border-color: var(--gold);
      }
    }

    .kinds {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(3.4rem, 1fr));
    }

    .kind {
      app-icon {
        width: 1.7rem;
      }
    }

    .colours {
      justify-content: space-between;
      gap: 0;
    }

    .colour {
      width: 1.75rem;
      height: 1.75rem;
      margin: 0.15rem;
      border: 2px solid var(--outline);
      border-radius: 50% 50% 50% 0;
      background: radial-gradient(circle at 35% 30%, #fff7, transparent 45%), var(--ink-colour);
      box-shadow: 0 0 0 1px var(--field);
      transition: transform 0.15s;

      &:has(:checked) {
        transform: scale(1.12);
        box-shadow:
          0 0 0 2.5px var(--field),
          0 0 0 5px var(--red);
      }
    }

    .width {
      flex: 1;

      &::before {
        content: '';
        width: 2.4rem;
        height: var(--high);
        border-radius: 9px;
        background: currentColor;
      }
    }

    label:has(:focus-visible) {
      outline: 3px solid var(--red);
      outline-offset: 2px;
    }

    .hint {
      color: var(--soft);
    }

    .apart {
      padding-top: 0.8rem;
      border-top: 1.5px solid var(--gold);
    }
  `,
})
export class InkPanel {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly kinds = KINDS;
  protected readonly colours = COLOURS;
  protected readonly widths = WIDTHS;
  protected readonly inks = INKS;

  protected readonly hint = computed(
    () => KINDS.find(({ kind }) => kind === this.tools.kind())?.hint,
  );
  protected readonly canBeFilled = computed(() =>
    ['RECTANGLE', 'CIRCLE', 'POLYGON'].includes(this.tools.kind()),
  );
}
