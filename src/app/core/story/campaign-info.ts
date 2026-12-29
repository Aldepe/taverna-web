import { computed, inject, Injectable, resource } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Api } from '../api/api';
import { getCampaign } from '../api/functions';

/** What the campaign that is open is called, and what it is about. Without it, everything else works all the same. */
@Injectable()
export class CampaignInfo {
  private readonly api = inject(Api);
  private readonly id = inject(ActivatedRoute).snapshot.params['id'] as string;
  private readonly answer = resource({
    loader: () => this.api.invoke(getCampaign, { id: this.id }),
  });

  /** After changing it. */
  reload(): void {
    this.answer.reload();
  }

  readonly name = computed(() => (this.answer.hasValue() ? this.answer.value().name : ''));
  readonly description = computed(() =>
    this.answer.hasValue() ? this.answer.value().description : '',
  );
}
