import { inject, Injectable } from '@angular/core';
import { Api } from '../../core/api/api';
import {
  bringBack,
  deleteForGood,
  listDeletedCampaigns,
  listTrash,
} from '../../core/api/functions';
import { DiscardedResponse } from '../../core/api/models';

const DAY = 24 * 3_600_000;

/** What has been deleted and can still come back. */
@Injectable({ providedIn: 'root' })
export class Trash {
  private readonly api = inject(Api);

  in(campaign: string): Promise<DiscardedResponse[]> {
    return this.api.invoke(listTrash, { campaign });
  }

  campaigns(): Promise<DiscardedResponse[]> {
    return this.api.invoke(listDeletedCampaigns);
  }

  bringBack({ id }: DiscardedResponse): Promise<void> {
    return this.api.invoke(bringBack, { thing: id });
  }

  deleteForGood({ id }: DiscardedResponse): Promise<void> {
    return this.api.invoke(deleteForGood, { thing: id });
  }
}

/** "Se irá en 12 días". */
export function timeLeft(until: string, now = Date.now()): string {
  const days = Math.ceil((Date.parse(until) - now) / DAY);
  return days <= 1 ? 'Se irá hoy' : `Se irá en ${days} días`;
}
