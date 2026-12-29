import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, resource, signal } from '@angular/core';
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

  protected edit(version: number) {
    return async (text: CampaignText): Promise<void> => {
      await this.api.invoke(editCampaign, { id: this.id(), body: { ...text, version } });
      this.campaign.reload();
    };
  }

  protected readonly remove = async (): Promise<void> => {
    await this.api.invoke(removePlayer, { id: this.id(), account: this.leaving()!.account });
    this.campaign.reload();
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
