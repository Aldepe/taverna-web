import { inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { createCampaign, listCampaigns } from '../../core/api/functions';

/** What somebody writes about a campaign, both when it begins and later. */
export interface CampaignText {
  name: string;
  description: string;
}

/** The campaigns of whoever is using this browser. */
@Injectable()
export class Campaigns {
  private readonly api = inject(Api);

  readonly all = resource({ loader: () => this.api.invoke(listCampaigns) });

  /** Gives back the identifier of the new one. */
  async create(text: CampaignText): Promise<string> {
    const { id } = await this.api.invoke(createCampaign, { body: text });
    return id;
  }
}
