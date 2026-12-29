import { inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { addTokenImage, deleteTokenImage, listTokenImages } from '../../core/api/functions';
import { TokenImageResponse } from '../../core/api/models';
import { Table } from './table';

/** The images that the DM has for the tokens. Each one can be used as many times as needed. */
@Injectable()
export class TokenImages {
  private readonly api = inject(Api);
  private readonly table = inject(Table);
  private readonly campaign = this.table.campaign;

  readonly all = resource({
    params: () => (this.table.dm() ? { campaign: this.campaign } : undefined),
    loader: ({ params }): Promise<TokenImageResponse[]> => this.api.invoke(listTokenImages, params),
  });

  async add(name: string, image: Blob): Promise<void> {
    await this.api.invoke(addTokenImage, { campaign: this.campaign, name, body: { image } });
    this.all.reload();
  }

  async delete(image: string): Promise<void> {
    await this.api.invoke(deleteTokenImage, { campaign: this.campaign, image });
    this.all.reload();
  }
}
