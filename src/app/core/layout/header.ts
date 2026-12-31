import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Shield } from '../../shared/codex/shield';
import { Session } from '../session/session';
import { CareSeal } from '../status/seal';
import { ThemeSwitch } from './theme-switch';

/** What is always at hand above the pages. In the middle there is room for something else. */
@Component({
  selector: 'app-header',
  imports: [RouterLink, Shield, ThemeSwitch, CareSeal],
  template: `
    <header>
      <a class="logo" routerLink="/">Taverna</a>
      <ng-content />
      <div class="tools">
        <app-care-seal />
        <app-theme-switch />
        @if (account(); as me) {
          <a class="me" routerLink="/cuenta">
            <app-shield [name]="me.name" [seed]="me.id" />
            <span class="spoken">Tu cuenta: </span><span class="name">{{ me.name }}</span>
          </a>
        }
      </div>
    </header>
  `,
  styleUrl: './header.scss',
})
export class Header {
  protected readonly account = inject(Session).account;
}
