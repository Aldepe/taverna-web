import { computed, inject, Injectable, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Api } from '../../core/api/api';
import {
  cancelInvitation,
  createInvitation,
  deleteCampaign,
  editCampaign,
  getCampaign,
  leaveCampaign,
  removePlayer,
} from '../../core/api/functions';
import { CreateInvitationRequest } from '../../core/api/models';
import { CampaignText } from './campaigns';

/** The campaign that the address says, and what can be done in it. The server decides who can do each thing. */
@Injectable()
export class OpenCampaign {
  private readonly api = inject(Api);
  private readonly address = toSignal(inject(ActivatedRoute).params, { requireSync: true });
  private readonly id = computed(() => this.address()['id'] as string);

  readonly campaign = resource({
    params: () => ({ id: this.id() }),
    loader: ({ params }) => this.api.invoke(getCampaign, params),
  });

  edit(text: CampaignText): Promise<void> {
    // The version says which text was on the page, so that nobody's changes are lost without noticing.
    const { version } = this.campaign.value()!;
    return this.api.invoke(editCampaign, { id: this.id(), body: { ...text, version } });
  }

  delete(): Promise<void> {
    return this.api.invoke(deleteCampaign, { id: this.id() });
  }

  leave(): Promise<void> {
    return this.api.invoke(leaveCampaign, { id: this.id() });
  }

  removePlayer(account: string): Promise<void> {
    return this.api.invoke(removePlayer, { id: this.id(), account });
  }

  /** There is only one invitation for each campaign, so a new one takes the place of the last. */
  async invite(limits: CreateInvitationRequest): Promise<void> {
    await this.api.invoke(createInvitation, { id: this.id(), body: limits });
    this.campaign.reload();
  }

  cancelInvitation(): Promise<void> {
    return this.api
      .invoke(cancelInvitation, { id: this.id() })
      .finally(() => this.campaign.reload());
  }
}
