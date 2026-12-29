import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Initial } from '../../shared/codex/initial';
import { Vine } from '../../shared/codex/vine';
import { ThemeSwitch } from './theme-switch';

/** What people see before they are inside: a painting on one side and what they have to do on the other. */
@Component({
  selector: 'app-gate',
  imports: [RouterOutlet, Initial, Vine, ThemeSwitch],
  templateUrl: './gate.html',
  styleUrl: './gate.scss',
})
export class Gate {}
