import { inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { addMap, deleteMap, editMap, listMaps, showMap } from '../../core/api/functions';
import { GridView, MapSummaryResponse } from '../../core/api/models';
import { PreparedMap } from '../../shared/images/prepare-image';
import { Table } from './table';

/** The maps of the campaign, which only the DM sees. */
@Injectable()
export class Maps {
  private readonly api = inject(Api);
  private readonly table = inject(Table);
  private readonly campaign = this.table.campaign;

  readonly all = resource({
    params: () => (this.table.dm() ? { campaign: this.campaign } : undefined),
    loader: ({ params }): Promise<MapSummaryResponse[]> => this.api.invoke(listMaps, params),
  });

  /** Leaves it open for the DM. The players do not know about it yet. */
  async add(name: string, grid: GridView, { image, small }: PreparedMap): Promise<void> {
    const { campaign } = this;
    const body = { map: { name, grid }, image, small };
    const { id } = await this.api.invoke(addMap, { campaign, body });
    this.all.reload();
    await this.table.open(id);
  }

  /** The version says which one was on the screen, so that nobody's changes are lost without noticing. */
  async edit(name: string, grid: GridView): Promise<void> {
    const { id, version } = this.table.map()!;
    const body = { name, grid, version };
    await this.api.invoke(editMap, { campaign: this.campaign, map: id, body });
    this.all.reload();
  }

  async delete(map: string): Promise<void> {
    await this.api.invoke(deleteMap, { campaign: this.campaign, map });
    this.all.reload();
    if (this.table.map()?.id === map) {
      await this.table.open();
    }
  }

  /** Everybody goes to it. Without one, the table stays empty. */
  show(map?: string): Promise<void> {
    return this.api.invoke(showMap, { campaign: this.campaign, body: { map } });
  }
}
