import { Component, computed, effect, inject, input, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ChangeEnemyRequest, CoverView, EnemyView } from '../../../core/api/models';
import { SHELVES } from '../../../core/catalogue/shelves';
import { PATHS, thousands } from '../../../core/catalogue/words';
import { Encounters, MOST } from '../../../core/encounters/encounters';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { Weight } from '../../../shared/encounters/weight';
import { Figure } from '../../../shared/forms/figure';
import { Line } from '../../../shared/forms/line';
import { Steps } from '../../../shared/forms/steps';
import { Notice } from '../notice';
import { LinkPicker } from '../page/link-picker';
import { PlaceEnemies } from './place-enemies';

const WHEN = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short' });

/** What is in the page of an encounter: who they are, for whom, and where they wait. */
@Component({
  selector: 'app-encounter-desk',
  imports: [
    ...[Dialog, Figure, Icon, Line, LinkPicker, PlaceEnemies, Portrait, RouterLink, Steps, Weight],
  ],
  templateUrl: './encounter-desk.html',
  styleUrl: './encounter-desk.scss',
})
export class EncounterDesk {
  readonly cover = input.required<CoverView>();

  protected readonly story = inject(Story);
  private readonly encounters = inject(Encounters);
  private readonly notice = inject(Notice);
  private readonly router = inject(Router);
  private readonly people = viewChild.required<Dialog>('people');

  protected readonly most = MOST;
  protected readonly thousands = thousands;
  protected readonly encounter = computed(() => this.encounters.of(this.cover().id));
  protected readonly map = computed(() => this.cover().backstage?.map);
  protected readonly begun = computed(() => {
    const { begunAt } = this.encounter() ?? {};
    return begunAt && WHEN.format(new Date(begunAt));
  });
  /** The ones of the story who are already in it. */
  protected readonly invited = computed(() =>
    (this.encounter()?.enemies ?? []).flatMap(({ person }) => person ?? []),
  );

  constructor() {
    effect(() => this.encounters.bring(this.cover().id));
  }

  /** The bestiary has this one at the bottom, and whatever is chosen there falls in it. */
  protected look(): void {
    this.encounters.prepare(this.cover().id);
    void this.router.navigate(['/campanas', this.story.campaign, SHELVES.MONSTERS.path]);
  }

  protected wayTo({ monster }: EnemyView): string[] {
    return ['/campanas', this.story.campaign, PATHS.MONSTER, monster];
  }

  protected async invite(person: string): Promise<void> {
    this.people().close();
    await this.notice.try(this.encounters.add(this.cover().id, 'PERSON', person));
  }

  protected edit(enemy: EnemyView, change: Partial<ChangeEnemyRequest>): void {
    void this.notice.try(this.encounters.edit(this.cover().id, enemy, change));
  }

  protected count(enemy: EnemyView, count: number): void {
    if (count) {
      this.edit(enemy, { count });
    } else {
      this.remove(enemy);
    }
  }

  protected remove({ id }: EnemyView): void {
    void this.notice.try(this.encounters.remove(this.cover().id, id));
  }

  /** The line asks for a function, and it always has to be the same one for the same enemy. */
  protected namer({ id }: EnemyView): (name: string) => void {
    let namer = this.namers.get(id);
    if (!namer) {
      namer = (name) => {
        const enemy = this.encounter()?.enemies.find((each) => each.id === id);
        if (enemy) {
          this.edit(enemy, { name });
        }
      };
      this.namers.set(id, namer);
    }
    return namer;
  }
  private readonly namers = new Map<string, (name: string) => void>();

  protected party(characters: number, level: number): void {
    void this.notice.try(this.encounters.setParty(this.cover().id, characters, level));
  }

  protected setLair(inLair: boolean): void {
    void this.notice.try(this.encounters.setLair(this.cover().id, inLair));
  }
}
