import { DatePipe } from '@angular/common';
import { Component, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { MemberResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { CampaignInfo } from '../../core/story/campaign-info';
import { Shield } from '../../shared/codex/shield';
import { Confirmation } from '../../shared/dialog/confirmation';
import { Dialog } from '../../shared/dialog/dialog';
import { CampaignForm } from './campaign-form';
import { CampaignText } from './campaigns';
import { InvitationDeed } from './invitation-deed';
import { OpenCampaign } from './open-campaign';
import { SaveCampaign } from './save-campaign';

/** Who is in a campaign and how to get in, and the campaign itself: its name, leaving it and deleting it. */
@Component({
  selector: 'app-campaign-page',
  imports: [DatePipe, Shield, Dialog, CampaignForm, Confirmation, InvitationDeed, SaveCampaign],
  templateUrl: './campaign-page.html',
  styleUrl: './campaign-page.scss',
  providers: [OpenCampaign],
})
export class CampaignPage {
  private readonly open = inject(OpenCampaign);
  private readonly info = inject(CampaignInfo);
  private readonly router = inject(Router);
  private readonly edition = viewChild<Dialog>('edition');
  private readonly removal = viewChild<Dialog>('removal');

  protected readonly explain = explain;
  protected readonly campaign = this.open.campaign;
  /** The player that the DM is about to take out. */
  protected readonly leaving = signal<MemberResponse | undefined>(undefined);

  /** The index has the name too. */
  protected reload(): void {
    this.campaign.reload();
    this.info.reload();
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
