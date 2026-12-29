import { inject, Injectable } from '@angular/core';
import { Api } from '../../core/api/api';
import { acceptInvitation, previewInvitation } from '../../core/api/functions';
import { OfferResponse } from '../../core/api/models';

/** What can be done with an invitation that somebody else has sent. */
@Injectable({ providedIn: 'root' })
export class Invitations {
  private readonly api = inject(Api);

  read(invitation: string): Promise<OfferResponse> {
    return this.api.invoke(previewInvitation, { body: { invitation } });
  }

  /** Gives back the identifier of the campaign. */
  async accept(invitation: string): Promise<string> {
    const { campaign } = await this.api.invoke(acceptInvitation, { body: { invitation } });
    return campaign;
  }
}
