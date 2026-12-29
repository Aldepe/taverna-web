import { computed, inject, Injectable, resource } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Api } from '../../../core/api/api';
import { deleteCharacter, listCharacters } from '../../../core/api/functions';
import { CreatureView } from '../../../core/api/models';
import { Table } from '../table';

/** The creatures that somebody plays with. They are of the campaign, so they can wait here for the next map. */
@Injectable()
export class Characters {
  private readonly api = inject(Api);
  private readonly table = inject(Table);
  private readonly campaign = this.table.campaign;

  readonly all = resource({
    params: () => (this.table.dm() ? { campaign: this.campaign } : undefined),
    loader: ({ params }): Promise<CreatureView[]> => this.api.invoke(listCharacters, params),
  });

  constructor() {
    // One that loses its token on this map goes back to waiting.
    this.table.news.pipe(takeUntilDestroyed()).subscribe(({ type }) => {
      if (type === 'TOKEN_GONE') {
        this.all.reload();
      }
    });
  }

  /** The ones that are not on the map that is open. */
  readonly waiting = computed(() => {
    const here = new Set([...this.table.tokens().values()].map(({ creature }) => creature.id));
    return (this.all.hasValue() ? this.all.value() : []).filter(({ id }) => !here.has(id));
  });

  /** With its tokens on every map. */
  async delete(character: string): Promise<void> {
    await this.api.invoke(deleteCharacter, { campaign: this.campaign, character });
    this.all.reload();
  }
}
