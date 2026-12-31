import { computed, inject, Injectable } from '@angular/core';
import { CoverView, CreatureView, PageKind, TieEndView } from '../api/models';
import { Characters } from '../heroes/characters';
import { Session } from '../session/session';
import { KINDS } from './kinds';
import { Story } from './story';

/** Whatever has a name in a campaign: a page of the story, or the character of somebody. */
export interface Thing {
  id: string;
  name: string;
  kind: PageKind | 'CHARACTER';
  /** What it is, in one or two words. */
  what: string;
  cover?: CoverView;
  character?: CreatureView;
  /** Where it can be read about. Nobody reads the sheet of somebody else. */
  way?: string[];
  /** Only the DM knows about it. */
  hidden: boolean;
}

export const endOf = ({ id, cover }: Thing): TieEndView =>
  cover ? { page: id } : { character: id };

/** Everything that whoever is looking knows by its name. */
@Injectable()
export class Things {
  private readonly story = inject(Story);
  private readonly characters = inject(Characters);
  private readonly session = inject(Session);

  readonly all = computed<ReadonlyMap<string, Thing>>(() => {
    const pages = this.story.covers().map((cover) => this.ofPage(cover));
    const people = [...this.characters.all().values()].map((each) => this.ofCharacter(each));
    return new Map([...people, ...pages].map((thing) => [thing.id, thing]));
  });

  /** The characters that this person plays with. For the DM, all of them. */
  readonly mine = computed(() =>
    [...this.all().values()].filter(
      ({ character }) =>
        character && (this.story.dm() || character.owner === this.session.account()?.id),
    ),
  );

  of(id: string | undefined): Thing | undefined {
    return this.all().get(id ?? '');
  }

  private ofPage(cover: CoverView): Thing {
    const { id, title, kind, backstage } = cover;
    const readers = backstage?.readers;
    return {
      ...{ id, name: title, kind, cover },
      what: KINDS[kind].one,
      way: this.story.way(id),
      hidden: !!readers && !readers.everybody && !readers.players.length,
    };
  }

  private ofCharacter(character: CreatureView): Thing {
    const { id, name, owner, hasSheet } = character;
    const isMine = this.story.dm() || owner === this.session.account()?.id;
    return {
      ...{ id, name, kind: 'CHARACTER', character },
      what: owner ? `De ${this.story.nameOf(owner)}` : 'Del grupo',
      way: hasSheet && isMine ? ['/campanas', this.story.campaign, 'personaje', id] : undefined,
      hidden: false,
    };
  }
}
