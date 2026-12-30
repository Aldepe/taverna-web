import { inject, Injectable, signal } from '@angular/core';
import { Api } from '../../core/api/api';
import { coverMap, cutMap, takeFogAway } from '../../core/api/functions';
import { reasonOf } from '../../core/problems/problems';
import { address } from '../../shared/images/address';
import { cutInPieces, readImage } from '../../shared/images/prepare-image';
import { Table } from './table';

/** Puts fog on the map that is open, and takes it away. Only the DM does it. */
@Injectable()
export class Covering {
  private readonly api = inject(Api);
  private readonly table = inject(Table);

  /** Which part of the image has already been cut, from 0 to 1, while that is being done. */
  readonly cutting = signal<number | undefined>(undefined);

  /** The first time on each map, its image has to be cut in pieces before. */
  async cover(eyes: boolean, dark: boolean): Promise<void> {
    const { id: map, image } = this.table.map()!;
    const params = { campaign: this.table.campaign, map };
    const cover = () => this.api.invoke(coverMap, { ...params, body: { eyes, dark } });
    try {
      await cover();
    } catch (problem) {
      if (reasonOf(problem) !== 'NOT_IN_PIECES') {
        throw problem;
      }
      this.cutting.set(0);
      try {
        const { pieces, sizes } = await this.cut(image);
        await this.api.invoke(cutMap, { ...params, sizes, body: { pieces } });
      } finally {
        this.cutting.set(undefined);
      }
      await cover();
    }
  }

  takeAway(): Promise<void> {
    const { campaign } = this.table;
    return this.api.invoke(takeFogAway, { campaign, map: this.table.map()!.id });
  }

  private async cut(image: string) {
    const response = await fetch(address(image));
    const bitmap = await readImage(await response.blob());
    try {
      return await cutInPieces(bitmap, (part) => this.cutting.set(part));
    } finally {
      bitmap.close();
    }
  }
}
