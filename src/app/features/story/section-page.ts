import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CoverView, PageKind } from '../../core/api/models';
import { KINDS, statusName } from '../../core/story/kinds';
import { Story } from '../../core/story/story';
import { Icon } from '../../shared/codex/icon';
import { Emblem } from '../../shared/story/emblem';
import { longDay } from './days';
import { Notice } from './notice';

/** What to say when there is none. The first one is for the DM. */
const NOTHING: Partial<Record<PageKind, [string, string]>> = {
  PERSON: [
    'Quién vive en tu mundo, qué quiere y qué esconde.',
    'Aquí saldrá la gente que vayáis conociendo.',
  ],
  PLACE: ['Los sitios por los que pasarán.', 'Aquí saldrán los sitios que vayáis conociendo.'],
  FACTION: [
    'Quién manda, quién conspira y quién pertenece a quién.',
    'Aquí saldrán las facciones que vayáis conociendo.',
  ],
  QUEST: ['Lo que les van a pedir, con sus objetivos.', 'Todavía no tenéis nada pendiente.'],
  ITEM: ['Llaves, reliquias y otras cosas con historia.', 'Aquí saldrá lo que vayáis encontrando.'],
  DOCUMENT: [
    'Cartas, diarios y carteles para poner en sus manos.',
    'Aquí saldrá lo que hayáis leído.',
  ],
  LORE: [
    'Leyendas, dioses y lo que pasó hace cien años.',
    'Aquí saldrá lo que vayáis aprendiendo del mundo.',
  ],
  ENCOUNTER: [
    'Contra quién van a pelear, cuántos son y dónde esperan. Solo los ves tú.',
    'Tu DM no enseña sus encuentros.',
  ],
  CREATURE: [
    'Los monstruos que les enseñes desde el bestiario quedarán aquí, con su dibujo y su nombre.',
    'Aquí saldrán las criaturas que vayáis encontrando.',
  ],
  SESSION: [
    'Cada tarde de juego: qué escenas quieres jugar y qué te falta por preparar.',
    'Aquí saldrán vuestras tardes de juego.',
  ],
};

/** All the pages of a kind: the people, the places, the quests... */
@Component({
  selector: 'app-section-page',
  imports: [RouterLink, Emblem, Icon],
  template: `
    <div class="top">
      <h1>{{ about().many }}</h1>
      @if (story.dm()) {
        @if (kind() === 'CREATURE') {
          <a class="button" [routerLink]="['/campanas', story.campaign, 'bestiario']">Bestiario</a>
        } @else {
          <button type="button" (click)="add()">{{ about().another }}</button>
        }
      }
    </div>
    @if (tags().length) {
      <div class="tags" role="group" aria-label="Ver solo los de una etiqueta">
        @for (tag of tags(); track tag) {
          <button
            type="button"
            class="quiet"
            [attr.aria-pressed]="tag === chosen()"
            (click)="chosen.set(tag === chosen() ? undefined : tag)"
          >
            {{ tag }}
          </button>
        }
      </div>
    }
    <ul [class]="kind()">
      @for (cover of covers(); track cover.id) {
        <li class="written" [style.--order]="$index % 12">
          <a [routerLink]="story.way(cover.id)">
            <app-emblem [of]="cover" />
            <div>
              <h2>{{ cover.title }}</h2>
              <p>
                @if (cover.heldOn; as day) {
                  <span>{{ longDay(day) }}</span>
                }
                @if (cover.id === story.stage().session) {
                  <span class="live">Se está jugando</span>
                } @else if (cover.status && (story.dm() || kind() === 'QUEST')) {
                  <span>{{ statusName(cover) }}</span>
                }
                @if (cover.steps) {
                  <span>{{ cover.done }} de {{ cover.steps }}</span>
                }
                @if (inside(cover); as where) {
                  <span>{{ where.title }}</span>
                }
                @if (isShown(cover)) {
                  <span class="shown"><app-icon name="eye" /> Lo conocen</span>
                }
                @if (cover.aside) {
                  <span class="shown"><app-icon name="eye" /> No lo sabéis todos</span>
                }
              </p>
            </div>
          </a>
        </li>
      } @empty {
        <li class="nothing">{{ nothing() }}</li>
      }
    </ul>
  `,
  styleUrl: './section-page.scss',
})
export class SectionPage {
  /** From the route. */
  readonly kind = input.required<PageKind>();

  protected readonly story = inject(Story);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);

  protected readonly longDay = longDay;
  protected readonly statusName = statusName;
  protected readonly about = computed(() => KINDS[this.kind()]);
  protected readonly nothing = computed(() => NOTHING[this.kind()]?.[this.story.dm() ? 0 : 1]);
  private readonly all = computed(() =>
    this.story.covers().filter(({ kind }) => kind === this.kind()),
  );
  protected readonly tags = computed(() =>
    [...new Set(this.all().flatMap(({ backstage }) => backstage?.tags ?? []))].sort((one, other) =>
      one.localeCompare(other, 'es'),
    ),
  );
  /** If nobody has it any more, there is nothing chosen. */
  protected readonly chosen = linkedSignal<readonly string[], string | undefined>({
    source: this.tags,
    computation: (tags, before) => tags.find((tag) => tag === before?.value),
  });
  protected readonly covers = computed(() => {
    const tag = this.chosen();
    const covers = this.all().filter((cover) => !tag || cover.backstage?.tags.includes(tag));
    return this.kind() === 'SESSION'
      ? covers.reverse()
      : covers.sort((one, other) => one.title.localeCompare(other.title, 'es', { numeric: true }));
  });

  protected inside({ parent }: CoverView): CoverView | undefined {
    return this.story.known().get(parent ?? '');
  }

  protected isShown({ backstage }: CoverView): boolean {
    return !!backstage && (backstage.readers.everybody || !!backstage.readers.players.length);
  }

  protected async add(): Promise<void> {
    const { fresh } = this.about();
    const title = this.kind() === 'SESSION' ? `Sesión ${this.all().length + 1}` : fresh;
    const adding = this.story.add(this.kind(), title);
    if (await this.notice.try(adding)) {
      const way = ['/campanas', this.story.campaign, 'pagina', await adding];
      await this.router.navigate(way, { state: { isNew: true } });
    }
  }
}
