import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { MemberResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { Initial } from '../../shared/codex/initial';
import { Shield } from '../../shared/codex/shield';
import { Dialog } from '../../shared/dialog/dialog';
import { CampaignForm } from './campaign-form';
import { CampaignText } from './campaigns';
import { Confirmation } from '../../shared/dialog/confirmation';
import { InvitationDeed } from './invitation-deed';
import { OpenCampaign } from './open-campaign';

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
  providers: [OpenCampaign],
})
export class CampaignPage {
  private readonly open = inject(OpenCampaign);
  private readonly router = inject(Router);
  private readonly edition = viewChild<Dialog>('edition');
  private readonly removal = viewChild<Dialog>('removal');

  protected readonly explain = explain;
  protected readonly campaign = this.open.campaign;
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
    await this.open.edit(text);
    this.edition()!.close();
  };

  protected readonly remove = async (): Promise<void> => {
    await this.open.removePlayer(this.leaving()!.account);
    this.removal()!.close();
  };

  protected readonly leave = async (): Promise<void> => {
    await this.open.leave();
    await this.router.navigateByUrl('/campanas');
  };

  protected readonly delete = async (): Promise<void> => {
    await this.open.delete();
    await this.router.navigateByUrl('/campanas');
  };
}
