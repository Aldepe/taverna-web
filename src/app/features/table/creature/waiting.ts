import { computed, inject, Injectable } from '@angular/core';
import { Characters } from '../../../core/heroes/characters';
import { Table } from '../table';

/** The characters that are not on the map that is open. They can wait in the bag for the next one. */
@Injectable()
export class Waiting {
  private readonly table = inject(Table);
  private readonly characters = inject(Characters);

  readonly waiting = computed(() => {
    const here = new Set([...this.table.tokens().values()].map(({ creature }) => creature.id));
    return [...this.characters.all().values()].filter(({ id }) => !here.has(id));
  });

  delete(character: string): Promise<void> {
    return this.characters.delete(character);
  }
}
