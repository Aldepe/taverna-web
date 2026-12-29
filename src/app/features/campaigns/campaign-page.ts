import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/api';
import {
  deleteCampaign,
  editCampaign,
  getCampaign,
  leaveCampaign,
  removePlayer,
} from '../../core/api/functions';
import { MemberResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { Initial } from '../../shared/codex/initial';
import { Shield } from '../../shared/codex/shield';
import { Dialog } from '../../shared/dialog/dialog';
import { CampaignForm, CampaignText } from './campaign-form';
import { Confirmation } from './confirmation';
import { InvitationDeed } from './invitation-deed';

@Component({
  selector: 'app-campaign-page',
  imports: [
    DatePipe,
    RouterLink,
    Initial,
    Shield,
    Dialog,
    CampaignForm,
    Confirmation,
    InvitationDeed,
  ],
  templateUrl: './campaign-page.html',
  styleUrl: './campaign-page.scss',
})
export class CampaignPage {
  /** Comes from the address. */
  readonly id = input.required<string>();

  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly edition = viewChild<Dialog>('edition');
  private readonly removal = viewChild<Dialog>('removal');

  protected readonly explain = explain;
  protected readonly campaign = resource({
    params: () => ({ id: this.id() }),
    loader: ({ params }) => this.api.invoke(getCampaign, params),
  });
  /** The player that the DM is about to take out. */
  protected readonly leaving = signal<MemberResponse | undefined>(undefined);

  constructor() {
    const title = inject(Title);
    effect(() => {
      if (this.campaign.hasValue()) {
        title.setTitle(`${this.campaign.value().name} · Taverna`);
      }
    });
  }

  protected readonly edit = async (text: CampaignText): Promise<void> => {
    // The version says which text was on the page, so that nobody's changes are lost without noticing.
    const { id, version } = this.campaign.value()!;
    await this.api.invoke(editCampaign, { id, body: { ...text, version } });
    this.edition()!.close();
  };

  protected readonly remove = async (): Promise<void> => {
    await this.api.invoke(removePlayer, { id: this.id(), account: this.leaving()!.account });
    this.removal()!.close();
  };

  protected readonly leave = async (): Promise<void> => {
    await this.api.invoke(leaveCampaign, { id: this.id() });
    await this.router.navigateByUrl('/campanas');
  };

  protected readonly delete = async (): Promise<void> => {
    await this.api.invoke(deleteCampaign, { id: this.id() });
    await this.router.navigateByUrl('/campanas');
  };
}
