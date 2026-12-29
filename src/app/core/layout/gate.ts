import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Initial } from '../../shared/codex/initial';
import { Vine } from '../../shared/codex/vine';
import { Duel } from '../../shared/duel/duel';
import { Theme } from '../theme/theme';
import { ThemeSwitch } from './theme-switch';

/** What people see before they are inside: a painting on one side and what they have to do on the other. */
@Component({
  selector: 'app-gate',
  imports: [RouterOutlet, Duel, Initial, Vine, ThemeSwitch],
  templateUrl: './gate.html',
  styleUrl: './gate.scss',
})
export class Gate {
  protected readonly theme = inject(Theme);
}
