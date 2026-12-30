import { DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { InvitationResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { OpenCampaign } from './open-campaign';

const THIS_PC = /^https?:\/\/(localhost|127\.|\[::1\])/;
/** The addresses that every home network uses, and that mean another thing in each of them. */
const THIS_HOUSE = /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;

const reachOf = (link: string) =>
  THIS_PC.test(link) ? 'pc' : THIS_HOUSE.test(link) ? 'house' : 'anywhere';

/** The link that the DM sends to the players. There is only one for each campaign. */
@Component({
  selector: 'app-invitation-deed',
  imports: [DatePipe, FormRoot, FormField, FormProblem],
  templateUrl: './invitation-deed.html',
  styleUrl: './invitation-deed.scss',
})
export class InvitationDeed {
  readonly invitation = input<InvitationResponse>();

  private readonly open = inject(OpenCampaign);
  private readonly link = viewChild<ElementRef<HTMLInputElement>>('link');

  protected readonly copied = signal(false);
  protected readonly problem = signal('');
  /** Some links do not take anybody here from their house, and whoever sends them should know. */
  protected readonly reach = computed(() => reachOf(this.invitation()?.link ?? ''));

  protected readonly people = Array.from({ length: 20 }, (_, index) => index + 1);
  protected readonly days = [1, 3, 7, 14, 30];
  protected readonly form = sendingForm(
    signal({ people: '5', days: '7' }),
    () => undefined,
    async ({ people, days }) => {
      await this.open.invite({ people: Number(people), days: Number(days) });
      this.copied.set(false);
    },
  );

  protected async copy(): Promise<void> {
    const input = this.link()!.nativeElement;
    input.select();
    // Browsers only offer the clipboard over HTTPS or in the same PC, and at home Taverna has neither.
    if (window.isSecureContext) {
      await navigator.clipboard.writeText(input.value);
    } else {
      document.execCommand('copy');
    }
    this.copied.set(true);
  }

  protected async cancel(): Promise<void> {
    this.problem.set('');
    try {
      await this.open.cancelInvitation();
      this.copied.set(false);
    } catch (error) {
      this.problem.set(explain(error));
    }
  }
}
