import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  untracked,
  viewChildren,
} from '@angular/core';
import { Icon } from '../../../shared/codex/icon';
import { Stage } from '../scene/stage';
import { Table } from '../table';
import { Room } from './captions';

/** A handle on each door of the map, for the DM to open it and to close it. */
@Component({
  selector: 'app-doors',
  imports: [Icon],
  template: `
    @for (door of doors(); track door.id) {
      <button
        #handle
        type="button"
        [class.open]="door.open"
        [attr.aria-pressed]="door.open"
        [attr.aria-label]="door.open ? 'Puerta abierta. Cerrarla' : 'Puerta cerrada. Abrirla'"
        [title]="door.open ? 'Cerrar la puerta' : 'Abrir la puerta'"
        (click)="table.openDoor(door.id, !door.open)"
      >
        <app-icon [name]="door.open ? 'door-open' : 'door'" />
      </button>
    }
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 1;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }

    button {
      position: absolute;
      top: -0.95rem;
      left: -0.95rem;
      width: 1.9rem;
      height: 1.9rem;
      min-height: 0;
      padding: 0.2rem;
      border: 2px solid var(--gold);
      border-radius: 50%;
      color: var(--on-lapis);
      background: #7a4a12;
      box-shadow: 0 0 0 1.5px var(--outline);
      pointer-events: auto;
      transition: background-color 0.25s;

      // Bigger than it looks, for the fingers.
      &::after {
        content: '';
        position: absolute;
        inset: -0.5rem;
      }
    }

    .open {
      background: #2a663b;
    }

    app-icon {
      width: 100%;
    }
  `,
})
export class Doors {
  protected readonly table = inject(Table);
  readonly stage = input<Stage>();
  readonly room = input.required<() => Room>();
  private readonly handles = viewChildren<ElementRef<HTMLElement>>('handle');

  protected readonly doors = computed(() =>
    [...this.table.walls().values()].filter(({ door }) => door),
  );

  constructor() {
    afterRenderEffect(() => {
      this.handles();
      untracked(() => this.follow());
    });
  }

  /** They go with the map each time that something is drawn. The ones that are out of it are not there. */
  follow(): void {
    const stage = this.stage();
    if (!stage) {
      return;
    }
    const { width, height, margins } = this.room()();
    const doors = this.doors();
    this.handles().forEach(({ nativeElement }, i) => {
      const door = doors[i];
      if (!door) {
        return;
      }
      const middle = { x: (door.fromX + door.toX) / 2, y: (door.fromY + door.toY) / 2 };
      const { x, y } = stage.eye.over(middle);
      const isSeen =
        x > margins.left &&
        x < width - margins.right &&
        y > margins.top &&
        y < height - margins.bottom;
      nativeElement.hidden = !isSeen;
      nativeElement.style.transform = `translate(${x}px, ${y}px)`;
    });
  }
}
