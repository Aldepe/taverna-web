import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/api';
import { acceptInvitation, previewInvitation } from '../../core/api/functions';
import { explain } from '../../core/problems/problems';
import { Arrival, arrival } from '../../core/session/arrival';
import { Session } from '../../core/session/session';
import { RequestLink } from '../../shared/access/request-link';

/** Where the link of an invitation leads. Its secret comes after the #. */
@Component({
  selector: 'app-join-page',
  imports: [RouterLink, RequestLink],
  host: { class: 'flow' },
  templateUrl: './join-page.html',
})
export class JoinPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  private readonly arrival = arrival();

  protected readonly explain = explain;
  protected readonly me = this.session.account;
  protected readonly invitation = toSignal(inject(ActivatedRoute).fragment);
  protected readonly comingFrom = computed<Arrival>(() => ({
    returnTo: `/unirse#${this.invitation()}`,
  }));
  protected readonly joining = signal(false);
  protected readonly problem = signal('');

  protected readonly offer = resource({
    params: () => this.invitation() ?? undefined,
    loader: async ({ params: invitation }) => {
      const { account } = await this.session.known();
      const offer = await this.api.invoke(previewInvitation, { body: { invitation } });
      // Whoever signs in to join has already decided, so there is no need to ask again.
      if (offer.alreadyIn || (account && this.arrival.justSignedIn)) {
        await this.join();
      }
      return offer;
    },
  });

  protected async join(): Promise<void> {
    this.joining.set(true);
    this.problem.set('');
    try {
      const body = { invitation: this.invitation()! };
      const { campaign } = await this.api.invoke(acceptInvitation, { body });
      await this.router.navigate(['/campanas', campaign], { replaceUrl: true });
    } catch (error) {
      this.problem.set(explain(error));
    } finally {
      this.joining.set(false);
    }
  }

  protected async changePerson(): Promise<void> {
    await this.session.signOut();
    await this.session.known();
  }
}
