import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Story } from '../../../core/story/story';
import { PageDesk } from './page-desk';
import { PageReader } from './page-reader';

/** A page of the campaign: to write in it for the DM, and to read it for the players. */
@Component({
  selector: 'app-open-page',
  imports: [RouterLink, PageDesk, PageReader],
  template: `
    <!-- Each page is another one, also when it takes the place of the one before. -->
    @for (it of cover(); track it.id) {
      @if (story.dm()) {
        <app-page-desk [cover]="it" [answer]="story.page(it.id)" />
      } @else {
        <app-page-reader [cover]="it" [answer]="story.page(it.id)" />
      }
    } @empty {
      <div class="gone">
        <h1>Esta página ya no está</h1>
        <p>La han borrado, o tu DM ha dejado de mostrarla.</p>
        <a [routerLink]="['/campanas', story.campaign]">Volver a la campaña</a>
      </div>
    }
  `,
  styles: `
    .gone {
      display: grid;
      gap: 0.7rem;
      padding: 2rem max(3vw, 1.4rem);
    }
  `,
})
export class OpenPage {
  /** From the address. */
  readonly page = input.required<string>();

  protected readonly story = inject(Story);
  private readonly found = computed(() => this.story.known().get(this.page()));
  /** Only one, or none if they do not know it. */
  protected readonly cover = computed(() => [this.found() ?? []].flat());

  constructor() {
    const title = inject(Title);
    effect(() => this.story.open(this.page()));
    effect(() => {
      const cover = this.found();
      if (cover) {
        title.setTitle(`${cover.title} · Taverna`);
      }
    });
  }
}
