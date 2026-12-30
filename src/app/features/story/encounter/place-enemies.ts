import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { EncounterView, EnemyView, SpotView } from '../../../core/api/models';
import { Encounters } from '../../../core/encounters/encounters';
import { Carried } from '../../../shared/carry/carried';
import { Carry } from '../../../shared/carry/carry';
import { Carrying, isInside, Medallion, Spot } from '../../../shared/carry/carrying';
import { Portrait } from '../../../shared/codex/portrait';
import { freePlace, next, snap, squareAt } from '../../../shared/geometry/grid';
import { address } from '../../../shared/images/address';
import { FromTheTable } from '../from-the-table';
import { Notice } from '../notice';

/** One of the enemies on the map, and which one it is of the ones of its kind. */
interface Placed {
  enemy: EnemyView;
  index: number;
  spot: SpotView;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Where the enemies wait on the map of the encounter. The ones that have no place yet are next to it, and they can be
 * dragged or put with a tap.
 */
@Component({
  selector: 'app-place-enemies',
  imports: [Carried, Carry, Portrait],
  templateUrl: './place-enemies.html',
  styleUrl: './place-enemies.scss',
})
export class PlaceEnemies {
  readonly encounter = input.required<EncounterView>();
  /** The one of the encounter. */
  readonly map = input.required<string>();

  private readonly encounters = inject(Encounters);
  private readonly table = inject(FromTheTable);
  private readonly notice = inject(Notice);
  private readonly carrying = inject(Carrying);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  protected readonly address = address;
  protected readonly opened = resource({
    params: () => this.map(),
    loader: ({ params }) => this.table.open(params),
  });
  protected readonly placed = computed(() =>
    this.encounter().enemies.flatMap((enemy) =>
      enemy.spots.map((spot, index): Placed => ({ enemy, index, spot })),
    ),
  );
  /** Whoever has not got a place yet. */
  protected readonly waiting = computed(() =>
    this.encounter().enemies.flatMap((enemy) => {
      const many = enemy.count - enemy.spots.length;
      return many > 0 ? [{ enemy, many }] : [];
    }),
  );
  /** Something is about to fall on the map. */
  protected readonly near = computed(() => {
    const sheet = this.sheet()?.nativeElement;
    return !!sheet && this.carrying.isOver(sheet);
  });
  /** The one that has the keyboard, which has just been moved and is another button now. */
  protected readonly held = signal('');

  constructor() {
    effect(() => {
      this.placed();
      const key = this.held();
      if (key) {
        setTimeout(() =>
          this.sheet()?.nativeElement.querySelector<HTMLElement>(`[data-key='${key}']`)?.focus(),
        );
      }
    });
  }

  protected keyOf({ enemy, index }: Placed): string {
    return `${enemy.id} ${index}`;
  }

  protected medallion({ name, face, emblem }: EnemyView): Medallion {
    return { name, image: face, emblem };
  }

  protected describe({ enemy, index, spot }: Placed): string {
    const { column, row } = squareAt(this.opened.value()!.grid, spot);
    const number = enemy.count > 1 ? ` ${index + 1}` : '';
    return `${enemy.name}${number}, columna ${column}, fila ${row}`;
  }

  /** Lets go of it over the map, or somewhere else, and then it has no place again. */
  protected leave(enemy: EnemyView, at: Spot, index = enemy.spots.length): void {
    const sheet = this.sheet()!.nativeElement;
    const others = enemy.spots.filter((_, each) => each !== index);
    if (isInside(sheet, at)) {
      const { left, top, width } = sheet.getBoundingClientRect();
      const { width: whole, grid } = this.opened.value()!;
      const scale = whole / width;
      const place = { x: (at.x - left) * scale, y: (at.y - top) * scale };
      const spots = [...enemy.spots];
      spots[index] = this.inside(snap(grid, place, enemy.size));
      this.save(enemy, spots);
    } else if (others.length !== enemy.spots.length) {
      this.save(enemy, others);
    }
  }

  /** The next one of these goes to somewhere free near the middle. */
  protected put(enemy: EnemyView): void {
    const { width, height, grid } = this.opened.value()!;
    const middle = { x: width / 2, y: height / 2 };
    const taken = this.placed().map(({ spot, enemy: { size } }) => ({ ...spot, size }));
    const place = freePlace(grid, middle, taken, enemy.size);
    this.held.set(this.keyOf({ enemy, index: enemy.spots.length, spot: place }));
    this.save(enemy, [...enemy.spots, this.inside(place)]);
  }

  protected press(event: KeyboardEvent, { enemy, index, spot }: Placed): void {
    const arrow = ARROWS[event.key];
    if (arrow) {
      const spots = [...enemy.spots];
      spots[index] = this.inside(next(this.opened.value()!.grid, spot, enemy.size, ...arrow));
      this.held.set(this.keyOf({ enemy, index, spot }));
      this.save(enemy, spots);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      this.held.set('');
      this.save(
        enemy,
        enemy.spots.filter((_, each) => each !== index),
      );
    } else {
      return;
    }
    event.preventDefault();
  }

  protected clear(): void {
    for (const enemy of this.encounter().enemies) {
      if (enemy.spots.length) {
        this.save(enemy, []);
      }
    }
  }

  private save(enemy: EnemyView, spots: SpotView[]): void {
    void this.notice.try(this.encounters.place(this.encounter().page, enemy, spots));
  }

  private inside({ x, y }: SpotView): SpotView {
    const { width, height } = this.opened.value()!;
    return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
  }
}
