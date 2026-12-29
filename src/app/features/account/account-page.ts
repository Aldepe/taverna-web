import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '../../core/session/session';
import { Shield } from '../../shared/codex/shield';
import { DeleteAccount } from './delete-account';
import { NameForm } from './name-form';
import { OpenSessions } from './open-sessions';
import { OwnAccount } from './own-account';
import { PasswordForm } from './password-form';

@Component({
  selector: 'app-account-page',
  imports: [Shield, NameForm, PasswordForm, OpenSessions, DeleteAccount],
  templateUrl: './account-page.html',
  styleUrl: './account-page.scss',
  providers: [OwnAccount],
})
export class AccountPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly account = this.session.account;

  protected async leave(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/entrar');
  }
}
