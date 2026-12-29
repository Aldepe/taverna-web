import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { Api } from '../../core/api/api';
import { cancelInvitation, createInvitation } from '../../core/api/functions';
import { InvitationResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { howLong } from './how-long';

/** The link that the DM sends to the players. There is only one for each campaign. */
@Component({
  selector: 'app-invitation-deed',
  imports: [FormRoot, FormField, FormProblem],
  templateUrl: './invitation-deed.html',
  styleUrl: './invitation-deed.scss',
})
export class InvitationDeed {
  readonly campaign = input.required<string>();
  readonly invitation = input<InvitationResponse>();
  readonly changed = output();

  private readonly api = inject(Api);
  private readonly link = viewChild<ElementRef<HTMLInputElement>>('link');

  protected readonly copied = signal(false);
  protected readonly problem = signal('');
  protected readonly timeLeft = computed(() => howLong(this.invitation()?.expiresAt));
  /** Such a link opens the PC of whoever taps on it, and not this one. */
  protected readonly onlyHere = computed(() =>
    /^https?:\/\/(localhost|127\.|\[::1\])/.test(this.invitation()?.link ?? ''),
  );

  protected readonly people = Array.from({ length: 20 }, (_, index) => index + 1);
  protected readonly days = [1, 3, 7, 14, 30];
  protected readonly form = sendingForm(
    signal({ people: '5', days: '7' }),
    () => undefined,
    async ({ people, days }) => {
      const body = { people: Number(people), days: Number(days) };
      await this.api.invoke(createInvitation, { id: this.campaign(), body });
      this.copied.set(false);
      this.changed.emit();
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
      await this.api.invoke(cancelInvitation, { id: this.campaign() });
      this.copied.set(false);
    } catch (error) {
      this.problem.set(explain(error));
    }
    this.changed.emit();
  }
}
