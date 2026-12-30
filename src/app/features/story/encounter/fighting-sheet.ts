import { Component, computed, effect, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CoverView, EntryRowView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { PATHS } from '../../../core/catalogue/words';
import { Story } from '../../../core/story/story';
import { Finder } from '../../../shared/catalogue/finder';
import { Dialog } from '../../../shared/dialog/dialog';
import { Notice } from '../notice';

/** With which numbers somebody of the story fights, if they ever do. The players never know which monster it is. */
@Component({
  selector: 'app-fighting-sheet',
  imports: [Dialog, Finder, RouterLink],
  template: `
    <h2>Si pelea</h2>
    @if (cover().entry; as monster) {
      <p>
        Con la ficha de
        <a [routerLink]="['/campanas', story.campaign, path, monster]">{{ name() || '…' }}</a>
      </p>
    }
    <div>
      <button type="button" class="quiet" (click)="choice.open()">
        {{ cover().entry ? 'Cambiarla' : 'Darle la ficha de un monstruo' }}
      </button>
      @if (cover().entry) {
        <button type="button" class="quiet" (click)="choose()">Quitársela</button>
      }
    </div>

    <app-dialog #choice title="¿Con qué ficha pelea?">
      <ng-template>
        <app-finder shelf="MONSTERS" [chosen]="cover().entry" (picked)="choose($event)" />
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: block;
    }

    h2 {
      color: var(--red);
      font: 700 1.1rem/1.3 var(--text-font);
    }

    div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
    }

    .quiet {
      min-height: 2.2rem;
      font-size: 1.08rem;
      text-align: left;
    }

    app-finder {
      height: min(34rem, 68dvh);
    }
  `,
})
export class FightingSheet {
  readonly cover = input.required<CoverView>();

  private readonly catalogue = inject(Catalogue);
  private readonly notice = inject(Notice);
  protected readonly story = inject(Story);
  private readonly choice = viewChild.required<Dialog>('choice');
  protected readonly path = PATHS.MONSTER;
  protected readonly name = computed(() => this.catalogue.entry(this.cover().entry ?? '')?.name);

  constructor() {
    effect(() => this.catalogue.bring(this.cover().entry));
  }

  protected choose(monster?: EntryRowView): void {
    this.choice().close();
    void this.notice.try(this.story.chooseSheet(this.cover().id, monster?.id));
  }
}
