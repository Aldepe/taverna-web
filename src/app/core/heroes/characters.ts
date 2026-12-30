import { inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Api } from '../api/api';
import {
  deleteCharacter,
  listCharacters,
  putCharacterState,
  strikeCharacter,
  takeCharacterStateAway,
  undoCharacterBlow,
} from '../api/functions';
import { BlowKind, Condition, CreatureView } from '../api/models';
import { isAboutACharacter, Live, LiveMessage } from '../live/live';
import { newId } from '../new-id';

/**
 * The creatures that somebody plays with. They are of the campaign and not of a map, so they are here also when they are
 * on none. Each person gets what they can know about each of them.
 */
@Injectable()
export class Characters {
  private readonly api = inject(Api);
  private readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;

  private readonly known = signal<ReadonlyMap<string, CreatureView>>(new Map());
  readonly all = this.known.asReadonly();

  /** The last change that came with the list. The ones that arrive later are always newer. */
  private stamp = 0;
  /** What arrives while the list is on its way. */
  private heard?: LiveMessage[];
  private loads = 0;

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => this.hear(message));
    live.inside.subscribe(() => void this.load());
  }

  of(id: string): CreatureView | undefined {
    return this.known().get(id);
  }

  /** Whatever happens, the last thing that is known stays, and the next time that it is inside it asks again. */
  private async load(): Promise<void> {
    const load = ++this.loads;
    const heard: LiveMessage[] = (this.heard = this.heard ?? []);
    try {
      const { campaign } = this;
      const { stamp, characters } = await this.api.invoke(listCharacters, { campaign });
      if (load === this.loads) {
        this.stamp = stamp;
        this.known.set(new Map(characters.map((each) => [each.id, each])));
      }
    } catch {
      // The table and the story already say that the server does not answer.
    }
    if (load === this.loads) {
      this.heard = undefined;
      heard.forEach((message) => this.hear(message));
    }
  }

  private hear(message: LiveMessage): void {
    if (!isAboutACharacter(message)) {
      return;
    }
    if (this.heard) {
      this.heard.push(message);
    } else if (message.stamp > this.stamp) {
      this.known.update((all) => {
        const now = new Map(all);
        if (message.type === 'CHARACTER') {
          now.set(message.character.id, message.character);
        } else {
          now.delete(message.character);
        }
        return now;
      });
    }
  }

  /** Gives back the identifier of the blow, to undo it. */
  async strike(character: string, kind: BlowKind, amount: number): Promise<string> {
    const id = newId();
    const body = { id, kind, amount };
    await this.api.invoke(strikeCharacter, { campaign: this.campaign, character, body });
    return id;
  }

  undo(character: string, blow: string): Promise<void> {
    return this.api.invoke(undoCharacterBlow, { campaign: this.campaign, character, blow });
  }

  putState(character: string, condition: Condition, level = 1): Promise<void> {
    const { campaign } = this;
    return this.api.invoke(putCharacterState, { campaign, character, condition, body: { level } });
  }

  takeStateAway(character: string, condition: Condition): Promise<void> {
    const { campaign } = this;
    return this.api.invoke(takeCharacterStateAway, { campaign, character, condition });
  }

  /** With its tokens on every map. */
  delete(character: string): Promise<void> {
    return this.api.invoke(deleteCharacter, { campaign: this.campaign, character });
  }
}
