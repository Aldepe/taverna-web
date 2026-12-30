import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { Shelf } from '../../../core/catalogue/shelves';
import { Guide } from '../../../shared/catalogue/guide';
import { Table } from '../table';
import { Tools } from '../tools';

/** What somebody is looking up without leaving the map, and how they got there. */
@Injectable()
export class LookingUp implements Guide {
  private readonly tools = inject(Tools);
  private readonly table = inject(Table);
  private readonly trail = signal<readonly string[]>([]);

  /** The DM looks for monsters more than for anything else, and nobody else can. */
  readonly shelf = linkedSignal<Shelf>(() => (this.table.dm() ? 'MONSTERS' : 'SPELLS'));
  readonly entry = computed(() => this.trail().at(-1));

  open(entry: string): void {
    this.trail.update((trail) => [...trail, entry]);
    this.tools.openMargin('rules');
  }

  back(): void {
    this.trail.update((trail) => trail.slice(0, -1));
  }
}
