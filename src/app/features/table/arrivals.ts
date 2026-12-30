import { inject, Injectable } from '@angular/core';
import { ArrivalKind, ArrivalView } from '../../core/api/models';
import { Encounters } from '../../core/encounters/encounters';
import { newId } from '../../core/new-id';
import { explain } from '../../core/problems/problems';
import { Place } from '../../shared/geometry/grid';
import { Table } from './table';

/** Somebody who is going to be on the map, and where. */
export interface Newcomer extends Place {
  /** The enemy of an encounter, the monster of the bestiary or the person of the story. */
  who: string;
}

/** Brings monsters to the map with their numbers. The server gives them, and also a number to each name. */
@Injectable()
export class Arrivals {
  private readonly table = inject(Table);
  private readonly encounters = inject(Encounters);

  /** Gives back the tokens that they have now, or nothing if they could not come. */
  async bring(
    kind: ArrivalKind,
    newcomers: readonly Newcomer[],
    { hidden = false, encounter }: { hidden?: boolean; encounter?: string } = {},
  ): Promise<string[]> {
    const map = this.table.map()?.id;
    if (!map || !newcomers.length) {
      return [];
    }
    const arrivals: ArrivalView[] = newcomers.map(({ who, x, y }) => ({
      ...{ token: newId(), who, x, y },
    }));
    const tokens = arrivals.map(({ token }) => token);
    let came = false;
    await this.table.deed(
      async () => {
        try {
          await this.encounters.bringTo(map, { kind, arrivals, hidden, encounter });
          came = true;
        } catch (problem) {
          this.table.say(explain(problem));
          came = false;
        }
        return came;
      },
      async () => {
        const gone = await Promise.all(tokens.map((token) => this.table.takeAway(token)));
        return gone.every(Boolean);
      },
    );
    return came ? tokens : [];
  }
}
