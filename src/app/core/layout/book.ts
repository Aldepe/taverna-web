import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Shield } from '../../shared/codex/shield';
import { Vine } from '../../shared/codex/vine';
import { Session } from '../session/session';
import { ThemeSwitch } from './theme-switch';

/** The pages of the codex, with what is always at hand above them. */
@Component({
  selector: 'app-book',
  imports: [RouterOutlet, RouterLink, Shield, Vine, ThemeSwitch],
  templateUrl: './book.html',
  styleUrl: './book.scss',
})
export class Book {
  protected readonly account = inject(Session).account;
}
