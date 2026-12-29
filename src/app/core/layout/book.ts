import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Vine } from '../../shared/codex/vine';
import { Header } from './header';

/** The pages of the codex, with what is always at hand above them. */
@Component({
  selector: 'app-book',
  imports: [RouterOutlet, Header, Vine],
  templateUrl: './book.html',
  styleUrl: './book.scss',
})
export class Book {}
