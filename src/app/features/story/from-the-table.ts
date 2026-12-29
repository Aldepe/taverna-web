import { inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { addTokenImage, listMaps, listTokenImages } from '../../core/api/functions';
import { Story } from '../../core/story/story';

/** What the DM has at the table that a page can use: the maps, and the faces of the tokens. */
@Injectable()
export class FromTheTable {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly params = () => (this.story.dm() ? { campaign: this.story.campaign } : undefined);

  readonly maps = resource({
    params: this.params,
    loader: ({ params }) => this.api.invoke(listMaps, params),
  });
  readonly faces = resource({
    params: this.params,
    loader: ({ params }) => this.api.invoke(listTokenImages, params),
  });

  /** It is also there when that person gets to the map. Gives back its identifier. */
  async addFace(name: string, image: Blob): Promise<string> {
    const { campaign } = this.story;
    const { id } = await this.api.invoke(addTokenImage, { campaign, name, body: { image } });
    this.faces.reload();
    return id;
  }
}
