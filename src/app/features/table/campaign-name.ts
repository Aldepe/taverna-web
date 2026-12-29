import { computed, inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { getCampaign } from '../../core/api/functions';
import { Table } from './table';

/** What the campaign of this table is called. */
@Injectable()
export class CampaignName {
  private readonly api = inject(Api);
  private readonly campaign = inject(Table).campaign;
  private readonly answer = resource({
    loader: () => this.api.invoke(getCampaign, { id: this.campaign }),
  });

  /** Without it, the table works all the same. */
  readonly value = computed(() => (this.answer.hasValue() ? this.answer.value().name : ''));
}
