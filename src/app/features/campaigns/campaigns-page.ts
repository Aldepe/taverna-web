import { Component, inject, resource } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/api';
import { createCampaign, listCampaigns } from '../../core/api/functions';
import { explain } from '../../core/problems/problems';
import { Initial } from '../../shared/codex/initial';
import { Dialog } from '../../shared/dialog/dialog';
import { CampaignForm, CampaignText } from './campaign-form';

@Component({
  selector: 'app-campaigns-page',
  imports: [RouterLink, Initial, Dialog, CampaignForm],
  templateUrl: './campaigns-page.html',
  styleUrl: './campaigns-page.scss',
})
export class CampaignsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  protected readonly explain = explain;
  protected readonly campaigns = resource({ loader: () => this.api.invoke(listCampaigns) });

  protected readonly create = async (body: CampaignText): Promise<void> => {
    const { id } = await this.api.invoke(createCampaign, { body });
    await this.router.navigate(['/campanas', id]);
  };
}
