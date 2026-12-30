import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { signed } from '../../core/catalogue/words';
import { Characters } from '../../core/heroes/characters';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import {
  ABILITY_NAMES,
  classesOf,
  defencesOf,
  metres,
  movesOf,
  sensesOf,
  SKILL_NAMES,
} from '../../core/heroes/words';
import { Story } from '../../core/story/story';
import { Icon } from '../../shared/codex/icon';
import { Portrait } from '../../shared/codex/portrait';
import { RollsLog } from '../../shared/dice/rolls-log';
import { DiceTray } from '../../shared/dice/tray';
import { CONDITIONS } from '../../shared/health/conditions';
import { healthOf, partOf } from '../../shared/health/health';
import { Life } from '../../shared/health/life';
import { Seal } from '../../shared/health/seal';
import { Inspiration } from '../../shared/hero/inspiration';
import { Trying } from '../../shared/hero/trying';
import { GiftForm } from './gift-form';

const HIGHEST = 20;

/**
 * The group. The DM has the numbers of everybody at a glance, lets them go up a level and shares out what they find.
 * For the others it is who goes with them, and as much as the table says about their health.
 */
@Component({
  selector: 'app-party-page',
  imports: [...[DiceTray, GiftForm, Icon, Inspiration, Life, Portrait, RollsLog, RouterLink, Seal]],
  templateUrl: './party-page.html',
  styleUrl: './party-page.scss',
})
export class PartyPage {
  protected readonly story = inject(Story);
  protected readonly heroes = inject(Heroes);
  private readonly characters = inject(Characters);
  private readonly trying = inject(Trying);

  protected readonly signed = signed;
  protected readonly metres = metres;
  protected readonly names = ABILITY_NAMES;
  protected readonly conditions = CONDITIONS;
  protected readonly health = healthOf;
  protected readonly part = partOf;
  protected readonly highest = HIGHEST;

  /** With whoever plays with each of them, by their names. */
  protected readonly all = computed(() =>
    this.heroes
      .all()
      .flatMap((hero) => {
        const creature = this.characters.of(hero.id);
        if (!creature) {
          return [];
        }
        const whole = this.heroes.whole(hero.id);
        return [
          {
            ...{ id: hero.id, creature, whole, classes: classesOf(hero.classes) },
            player: creature.owner ? this.story.nameOf(creature.owner) : '',
            about: whole ? aboutOf(whole) : [],
          },
        ];
      })
      .sort((one, other) => one.creature.name.localeCompare(other.creature.name, 'es')),
  );

  /** Everybody at once. Each one chooses theirs in their own sheet. */
  protected grant(level: number): void {
    void this.trying.to(this.heroes.grant(level));
  }

  protected grantTo(hero: string, level: number): void {
    void this.trying.to(this.heroes.grant(level, hero));
  }
}

/** What a DM asks about all the time and does not want to ask aloud. */
function aboutOf({ whole: { numbers, play } }: OwnHero): string[] {
  const good = numbers.skills
    .filter(({ check }) => check.grade === 'PROFICIENT' || check.grade === 'EXPERT')
    .map(({ skill, check }) => `${SKILL_NAMES[skill]} ${signed(check.bonus.total)}`);
  const { languages } = numbers.training;
  return [
    good.join(', '),
    [...sensesOf(numbers), ...movesOf(numbers), ...defencesOf(numbers)].join(' · '),
    languages.length ? `Habla ${languages.join(', ').toLowerCase()}` : '',
    play.concentration ? `Se concentra en ${play.concentration.name}` : '',
  ].filter(Boolean);
}
