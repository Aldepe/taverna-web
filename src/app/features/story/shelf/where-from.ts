import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EntryView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { wayTo } from '../../../core/catalogue/words';
import { Story } from '../../../core/story/story';

/** Which document an entry comes from, and how it is called in English. */
@Component({
  selector: 'app-where-from',
  imports: [RouterLink],
  template: `
    @let it = entry();
    <p>
      @if (it.published; as published) {
        @switch (published.source) {
          @case ('OPEN5E') {
            De <span lang="en">{{ published.version }}</span>, un libro abierto que está en inglés{{
              published.ruleset === '2014' ? ', con las reglas de 2014' : ''
            }}.
          }
          @case ('PUBLIC_API') {
            De la API pública de D&amp;D ({{ published.version }}), que lo tiene en inglés.
          }
          @default {
            SRD {{ published.version }}{{ published.page ? ', página ' + published.page : ''
            }}{{ published.source === 'SRD_2014' ? ', con las reglas de 2014' : '' }}.
          }
        }
        @if (it.english && it.english !== it.name) {
          En inglés, <span lang="en">{{ it.english }}</span>.
        }
        <a [routerLink]="['/campanas', story.campaign, 'fuentes']">Licencia y fuentes</a>
      } @else {
        Lo has escrito tú, y está en todas las campañas que diriges.
        @if (origin(); as origin) {
          Viene de <a [routerLink]="wayTo(story.campaign, origin)">{{ origin.name }}</a>.
        }
      }
    </p>
  `,
  styles: `
    p {
      margin-top: 1.6rem;
      padding-top: 0.6rem;
      border-top: 1px solid color-mix(in srgb, var(--gold) 60%, transparent);
      color: var(--soft);
      font-size: 1.02rem;
    }
  `,
})
export class WhereFrom {
  readonly entry = input.required<EntryView>();

  private readonly catalogue = inject(Catalogue);
  protected readonly story = inject(Story);
  protected readonly wayTo = wayTo;
  /** The one that it was a variant of, if it is still there. */
  protected readonly origin = computed(() => this.catalogue.entry(this.entry().own?.basedOn ?? ''));

  constructor() {
    effect(() => this.catalogue.bring(this.entry().own?.basedOn));
  }
}
