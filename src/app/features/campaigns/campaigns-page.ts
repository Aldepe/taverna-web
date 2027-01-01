import { Component, inject, resource, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { explain } from '../../core/problems/problems';
import { Initial } from '../../shared/codex/initial';
import { Dialog } from '../../shared/dialog/dialog';
import { BringCampaign } from './bring-campaign';
import { CampaignForm } from './campaign-form';
import { Campaigns, CampaignText } from './campaigns';
import { Trash } from './trash';
import { TrashList } from './trash-list';

@Component({
  selector: 'app-campaigns-page',
  imports: [RouterLink, Initial, Dialog, CampaignForm, BringCampaign, TrashList],
  templateUrl: './campaigns-page.html',
  styleUrl: './campaigns-page.scss',
  providers: [Campaigns],
  host: { '(document:dragenter)': 'mayBeAFile($event)' },
})
export class CampaignsPage {
  private readonly mine = inject(Campaigns);
  private readonly router = inject(Router);

  protected readonly explain = explain;
  protected readonly campaigns = this.mine.all;
  private readonly trash = inject(Trash);
  protected readonly deleted = resource({ loader: () => this.trash.campaigns() });
  private readonly bringing = viewChild.required<BringCampaign>('bringing');

  /** Somebody comes with a file from outside of the browser, and there has to be a place to drop it. */
  protected mayBeAFile({ dataTransfer }: DragEvent): void {
    if (dataTransfer?.types.includes('Files')) {
      this.bringing().open();
    }
  }

  protected lookAgain(): void {
    this.campaigns.reload();
    this.deleted.reload();
  }

  protected readonly create = async (text: CampaignText): Promise<void> => {
    await this.router.navigate(['/campanas', await this.mine.create(text)]);
  };
}
