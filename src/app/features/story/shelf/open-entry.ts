import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { shelfOf, SHELVES } from '../../../core/catalogue/shelves';
import { wayTo } from '../../../core/catalogue/words';
import { Encounters } from '../../../core/encounters/encounters';
import { Story } from '../../../core/story/story';
import { EntrySheet } from '../../../shared/catalogue/entry-sheet';
import { ShowEntry } from '../../../shared/catalogue/show-entry';
import { Icon } from '../../../shared/codex/icon';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { EncounterPicker } from '../encounter/encounter-picker';
import { Notice } from '../notice';
import { MonsterDesk } from './monster-desk';
import { OwnDesk } from './own-desk';
import { WhereFrom } from './where-from';

/** The longest name that somebody can give to one of their own. */
const LONGEST = 36;
const VARIANT = ' (variante)';

const variantOf = (name: string) => name.slice(0, LONGEST - VARIANT.length).trimEnd() + VARIANT;

/** The sheet that is open next to the list, with what can be done with it. */
@Component({
  selector: 'app-open-entry',
  imports: [
    ...[Confirmation, Dialog, EncounterPicker, EntrySheet, Icon, MonsterDesk, OwnDesk],
    ...[ShowEntry, WhereFrom],
  ],
  template: `
    @for (it of found(); track it.id) {
      <article>
        @if (it.own && it.monster) {
          <app-monster-desk [entry]="it" />
        } @else if (it.own && isEditing()) {
          <app-own-desk
            [entry]="it"
            (saved)="isEditing.set(false)"
            (cancelled)="isEditing.set(false)"
          />
        } @else {
          <app-entry-sheet [entry]="it" />
        }
        @if (story.dm() && !isEditing()) {
          <footer>
            @if (it.monster) {
              <button type="button" (click)="add(it.id, it.name)">Añadir al encuentro</button>
            }
            <app-show-entry [entry]="it" (shown)="tell(it.name, $event)" />
            @if (it.monster) {
              <button type="button" class="quiet" [disabled]="busy()" (click)="vary()">
                <app-icon name="copy" /> Hacer una variante
              </button>
            }
            @if (it.own && !it.monster) {
              <button type="button" class="quiet" (click)="isEditing.set(true)">
                <app-icon name="draw" /> Cambiarlo
              </button>
            }
            @if (it.own) {
              <button type="button" class="quiet danger" (click)="removal.open()">
                <app-icon name="close" /> Borrarlo…
              </button>
            }
          </footer>
        }
        <app-where-from [entry]="it" />
      </article>
    } @empty {
      <p class="nothing">
        {{ isLost() ? 'Esto ya no está en el catálogo.' : 'Buscándolo…' }}
      </p>
    }

    <app-dialog #choice title="¿En qué encuentro?">
      <ng-template>
        <app-encounter-picker (picked)="addTo($event)" />
      </ng-template>
    </app-dialog>

    <app-dialog #removal title="¿Borrarlo?">
      <ng-template>
        <app-confirmation action="Borrarlo" [confirm]="delete" (cancelled)="removal.close()">
          @if (found()[0]?.monster) {
            <strong>{{ found()[0]?.name }}</strong> desaparece del bestiario de todas tus campañas y
            de los encuentros donde estuviera. Los que ya están en un mapa se quedan, sin su ficha.
            Se queda 30 días en la papelera.
          } @else {
            <strong>{{ found()[0]?.name }}</strong> desaparece del catálogo de todas tus campañas.
            Se queda 30 días en la papelera. Si algún personaje lo está usando, Taverna no deja
            borrarlo.
          }
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    article {
      max-width: 66rem;
      margin: 0 auto;
      animation: turn 0.4s both cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem 1.1rem;
      margin-top: 1.4rem;

      .quiet {
        gap: 0.4rem;

        app-icon {
          width: 1.2rem;
        }
      }

      .danger {
        color: var(--red);
      }
    }

    .nothing {
      padding: 2rem 0;
      color: var(--soft);
      animation: turn 0.4s 0.4s backwards;
    }

    @keyframes turn {
      from {
        opacity: 0;
        transform: translateX(0.9rem);
      }
    }
  `,
})
export class OpenEntry {
  /** From the address. */
  readonly entry = input.required<string>();

  protected readonly story = inject(Story);
  private readonly catalogue = inject(Catalogue);
  private readonly encounters = inject(Encounters);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  private readonly choice = viewChild.required<Dialog>('choice');

  protected readonly busy = signal(false);
  /** One of their own that is not a monster is only a page until they want to change it. */
  protected readonly isEditing = linkedSignal({ source: this.entry, computation: () => false });
  /** Only one, or none until it arrives. */
  protected readonly found = computed(() => [this.catalogue.entry(this.entry()) ?? []].flat());
  protected readonly isLost = computed(() => this.catalogue.isLost(this.entry()));

  constructor() {
    const title = inject(Title);
    effect(() => this.catalogue.bring(this.entry()));
    effect(() => {
      const [it] = this.found();
      if (it) {
        title.setTitle(`${it.name} · Taverna`);
      }
    });
  }

  protected add(monster: string, name: string): void {
    const current = this.encounters.current();
    if (current) {
      void this.put(current, monster, name);
    } else {
      this.choice().open();
    }
  }

  protected addTo(encounter: string): void {
    this.choice().close();
    const [it] = this.found();
    this.encounters.prepare(encounter);
    void this.put(encounter, it.id, it.name);
  }

  private async put(encounter: string, monster: string, name: string): Promise<void> {
    if (await this.notice.try(this.encounters.add(encounter, 'MONSTER', monster))) {
      const where = this.story.known().get(encounter)?.title;
      this.notice.say(`${name} está en «${where}».`);
    }
  }

  protected async tell(name: string, showing: Promise<void>): Promise<void> {
    if (await this.notice.try(showing)) {
      this.notice.say(`Ya ven «${name}».`);
    }
  }

  /** The one that it comes from stays as it is. */
  protected async vary(): Promise<void> {
    const [{ id, name, monster }] = this.found();
    this.busy.set(true);
    const writing = this.catalogue.write(variantOf(name), monster!, id);
    if (await this.notice.try(writing)) {
      const entry = { id: await writing, kind: 'MONSTER' as const };
      await this.router.navigate(wayTo(this.story.campaign, entry));
    }
    this.busy.set(false);
  }

  protected readonly delete = async (): Promise<void> => {
    const [{ id, kind, monster }] = this.found();
    await (monster ? this.catalogue.delete(id) : this.catalogue.remove(id));
    await this.router.navigate(['/campanas', this.story.campaign, SHELVES[shelfOf(kind)].path]);
  };
}
