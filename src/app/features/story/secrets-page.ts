import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { explain } from '../../core/problems/problems';
import { Story } from '../../core/story/story';
import { Wax } from '../../shared/codex/wax';
import { Marked } from '../../shared/writing/marked';

/** All the secrets together, for the DM to know which ones are still closed. */
@Component({
  selector: 'app-secrets-page',
  imports: [RouterLink, Marked, Wax],
  template: `
    <h1>Secretos</h1>
    @if (secrets.error(); as error) {
      <p role="alert">{{ explain(error) }}</p>
    } @else if (secrets.hasValue()) {
      @if (secrets.value().length; as all) {
        <p class="count">{{ open() }} de {{ all }} ya se saben.</p>
      }
      <ul>
        @for (secret of secrets.value(); track secret.id) {
          <li class="written" [style.--order]="$index % 12">
            <app-wax [broken]="secret.open" />
            <div>
              <h2>{{ secret.title || 'Sin título' }}</h2>
              <app-marked [text]="secret.text" [way]="story.way" />
              @if (story.known().get(secret.page); as page) {
                <p>
                  <a [routerLink]="story.way(page.id)">{{ page.title }}</a>{{
                    secret.open ? ' · Ya lo saben' : ''
                  }}
                </p>
              }
            </div>
          </li>
        } @empty {
          <li>Cuando sellas algo en una página, también sale aquí.</li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 56rem;
      margin: 0 auto;
      padding: 1.7rem max(3vw, 1.2rem) 4rem;
    }

    .count,
    li p {
      color: var(--soft);
    }

    ul {
      display: grid;
      gap: 1.6rem;
      margin: 1.4rem 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      gap: 1.2rem;

      > div {
        min-width: 0;
      }
    }

    app-wax {
      flex: none;
      width: 4rem;
    }

    h2 {
      font-size: 1.4rem;
    }
  `,
})
export class SecretsPage {
  protected readonly story = inject(Story);
  protected readonly explain = explain;
  protected readonly secrets = resource({
    params: () => (this.story.ready() ? {} : undefined),
    loader: () => this.story.secrets(),
  });
  protected readonly open = computed(
    () => this.secrets.value()?.filter((secret) => secret.open).length ?? 0,
  );
}
