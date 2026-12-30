import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EnemyView } from '../../../core/api/models';
import { PATHS } from '../../../core/catalogue/words';
import { difficultyOf } from '../../../core/encounters/difficulty';
import { Encounters, MOST } from '../../../core/encounters/encounters';
import { Story } from '../../../core/story/story';
import { Carrying, isInside, Spot } from '../../../shared/carry/carrying';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { Weight } from '../../../shared/encounters/weight';
import { Steps } from '../../../shared/forms/steps';
import { Notice } from '../notice';
import { EncounterPicker } from './encounter-picker';

/** The encounter that the DM is preparing, under the bestiary. The monsters fall in it. */
@Component({
  selector: 'app-tray',
  imports: [Dialog, EncounterPicker, Icon, Portrait, RouterLink, Steps, Weight],
  templateUrl: './tray.html',
  styleUrl: './tray.scss',
  host: {
    '[class.near]': 'near()',
    '[class.empty]': '!cover()',
    '[class.folded]': '!!cover() && folded()',
  },
})
export class Tray {
  protected readonly story = inject(Story);
  private readonly encounters = inject(Encounters);
  private readonly carrying = inject(Carrying);
  private readonly notice = inject(Notice);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly choice = viewChild.required<Dialog>('choice');

  protected readonly most = MOST;
  protected readonly cover = computed(() =>
    this.story.known().get(this.encounters.current() ?? ''),
  );
  protected readonly encounter = computed(() => this.encounters.of(this.cover()?.id));
  /** In a phone, the sheet needs the room more than this. */
  protected readonly folded = signal(
    typeof matchMedia === 'function' && matchMedia('(max-width: 47.5rem)').matches,
  );
  protected readonly brief = computed(() => {
    const { characters = 1, level = 1, enemies = [] } = this.encounter() ?? {};
    const many = enemies.reduce((all, { count }) => all + count, 0);
    const { name } = difficultyOf(characters, level, enemies);
    return many ? `${many === 1 ? '1 enemigo' : `${many} enemigos`} · ${name}` : name;
  });
  /** Something is over it, about to fall. */
  protected readonly near = computed(() => this.carrying.isOver(this.host));
  /** What was brought and has no encounter to be in yet. */
  private waiting?: { monster: string; name: string };

  constructor() {
    effect(() => this.encounters.bring(this.cover()?.id));
  }

  has(at: Spot): boolean {
    return isInside(this.host, at);
  }

  async add(monster: string, name: string): Promise<void> {
    const cover = this.cover();
    if (!cover) {
      this.waiting = { monster, name };
      this.choice().open();
      return;
    }
    if (await this.notice.try(this.encounters.add(cover.id, 'MONSTER', monster))) {
      this.notice.say(`${name} está en «${cover.title}».`);
    }
  }

  protected choose(encounter: string): void {
    const { waiting } = this;
    this.choice().close();
    this.encounters.prepare(encounter);
    if (waiting) {
      void this.notice.try(this.encounters.add(encounter, 'MONSTER', waiting.monster));
    }
    this.waiting = undefined;
  }

  protected forget(): void {
    this.waiting = undefined;
  }

  protected wayTo({ monster }: EnemyView): string[] {
    return ['/campanas', this.story.campaign, PATHS.MONSTER, monster];
  }

  protected count(enemy: EnemyView, count: number): void {
    const { id } = this.cover()!;
    void this.notice.try(
      count ? this.encounters.edit(id, enemy, { count }) : this.encounters.remove(id, enemy.id),
    );
  }

  protected party(characters: number, level: number): void {
    void this.notice.try(this.encounters.setParty(this.cover()!.id, characters, level));
  }
}
