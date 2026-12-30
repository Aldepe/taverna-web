import { Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { EntryRowView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { NOBODY } from '../../../core/catalogue/monsters';
import { OWN_SHELVES, Shelf, SHELVES } from '../../../core/catalogue/shelves';
import { wayTo } from '../../../core/catalogue/words';
import { Story } from '../../../core/story/story';
import { Carried } from '../../../shared/carry/carried';
import { Spot } from '../../../shared/carry/carrying';
import { Finder } from '../../../shared/catalogue/finder';
import { Icon } from '../../../shared/codex/icon';
import { Tray } from '../encounter/tray';
import { Notice } from '../notice';

/**
 * A part of the catalogue: the list on one side and the sheet of the one that is open on the other. In the bestiary
 * there is also the encounter that is being prepared, at the bottom.
 */
@Component({
  selector: 'app-shelf-page',
  imports: [Carried, Finder, Icon, RouterLink, RouterOutlet, Tray],
  template: `
    @if (isAllowed()) {
      <h1 class="spoken">{{ about().name }}</h1>
      <app-finder
        [shelf]="shelf()"
        [chosen]="entry()"
        [loose]="hasTray()"
        (picked)="open($event)"
        (letGo)="leave($event.row, $event.at)"
      >
        @if (hasTray()) {
          <button type="button" class="quiet write" [disabled]="busy()" (click)="write()">
            + Escribir uno
          </button>
        } @else if (canWrite()) {
          <a class="write" [routerLink]="['/campanas', story.campaign, about().path, 'escribir']">
            + Escribir o pegar algo tuyo
          </a>
        }
      </app-finder>
      <section class="sheet" [attr.aria-label]="entry() ? 'Lo que has elegido' : null">
        <a class="back" [routerLink]="['/campanas', story.campaign, about().path]">
          <app-icon name="previous" /> Volver a la lista
        </a>
        <router-outlet (activate)="isOpen.set(true)" (deactivate)="isOpen.set(false)" />
        @if (!isOpen()) {
          <p class="nothing">{{ nothing() }}</p>
        }
      </section>
      @if (hasTray()) {
        <app-tray />
      }
      <app-carried />
    } @else {
      <div class="closed">
        <h1>El bestiario es de tu DM</h1>
        <p>Los monstruos que te vaya enseñando estarán en tu diario, con su dibujo y su nombre.</p>
        <a [routerLink]="['/campanas', story.campaign, 'criaturas']">Ver los que ya conoces</a>
      </div>
    }
  `,
  styleUrl: './shelf-page.scss',
  host: { '[class.chosen]': 'isOpen()' },
})
export class ShelfPage {
  /** From the route. */
  readonly shelf = input.required<Shelf>();

  protected readonly story = inject(Story);
  private readonly catalogue = inject(Catalogue);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly tray = viewChild(Tray);

  protected readonly isOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly about = computed(() => SHELVES[this.shelf()]);
  protected readonly isAllowed = computed(() => this.shelf() !== 'MONSTERS' || this.story.dm());
  protected readonly hasTray = computed(() => this.shelf() === 'MONSTERS' && this.story.dm());
  protected readonly canWrite = computed(
    () => this.story.dm() && OWN_SHELVES.includes(this.shelf()),
  );
  /** The one in the address, which belongs to the sheet. */
  protected readonly entry = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(undefined),
      map(() => this.route.snapshot.firstChild?.params['entry'] as string | undefined),
    ),
  );
  protected readonly nothing = computed(() =>
    this.hasTray()
      ? 'Elige un monstruo para ver su ficha. También puedes arrastrarlo abajo, al encuentro.'
      : 'Elige algo de la lista para leerlo entero.',
  );

  protected open(row: EntryRowView): void {
    // Going through the list with the arrows is not going to other pages.
    const replaceUrl = !!this.entry();
    void this.router.navigate(wayTo(this.story.campaign, row), { replaceUrl });
  }

  /** One of their own, from nothing. */
  protected async write(): Promise<void> {
    this.busy.set(true);
    const writing = this.catalogue.write('Monstruo nuevo', NOBODY);
    if (await this.notice.try(writing)) {
      const entry = { id: await writing, kind: 'MONSTER' as const };
      await this.router.navigate(wayTo(this.story.campaign, entry));
    }
    this.busy.set(false);
  }

  protected leave({ id, name }: EntryRowView, at: Spot): void {
    if (this.tray()?.has(at)) {
      void this.tray()!.add(id, name);
    }
  }
}
