import { Component, computed, effect, inject, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { explain } from '../../../core/problems/problems';
import { Story } from '../../../core/story/story';
import { scenesInOrder } from '../../../core/story/story-state';
import { Icon } from '../../../shared/codex/icon';
import { Menu } from '../../../shared/menu';
import { Maps } from '../maps';
import { Table } from '../table';
import { Tools } from '../tools';
import { ScriptPiece } from './script-piece';

/**
 * What the DM reads while playing. Going from one scene to another is private: the players only see what the buttons
 * say that is shown.
 */
@Component({
  selector: 'app-script',
  imports: [RouterLink, Icon, Menu, ScriptPiece],
  templateUrl: './script.html',
  styleUrl: './script.scss',
})
export class Script {
  protected readonly story = inject(Story);
  private readonly table = inject(Table);
  private readonly maps = inject(Maps);
  protected readonly tools = inject(Tools);

  protected readonly session = computed(() =>
    this.story.known().get(this.story.stage().session ?? ''),
  );
  private readonly all = computed(() => scenesInOrder(this.story.covers()));
  /** The ones that the DM wanted to play today, if there is a session. */
  private readonly plan = computed(() => {
    const pieces = this.story.page(this.session()?.id ?? '')?.page.pieces ?? [];
    return pieces.flatMap(({ link, done }) => {
      const cover = this.story.known().get(link ?? '');
      return cover?.kind === 'SCENE' ? [{ cover, done }] : [];
    });
  });
  /** With the scene on the screen, or else with the next one. After that, wherever the DM goes. */
  protected readonly at = linkedSignal<string | undefined, string | undefined>({
    source: () => this.story.stage().scene,
    computation: (scene, before) => {
      const next = this.plan().find(({ done }) => !done)?.cover ?? this.all()[0];
      return scene ?? before?.value ?? next?.id;
    },
  });
  protected readonly scene = computed(() => this.story.known().get(this.at() ?? ''));
  /** The way that the arrows follow. A scene that was not in the plan goes on with the story. */
  protected readonly way = computed(() => {
    const plan = this.plan().map(({ cover }) => cover);
    return plan.some(({ id }) => id === this.at()) ? plan : this.all();
  });
  protected readonly place = computed(() => this.way().findIndex(({ id }) => id === this.at()));
  protected readonly pieces = computed(() => this.story.page(this.at() ?? '')?.page.pieces ?? []);
  protected readonly isOnScreen = computed(
    () => !!this.at() && this.story.stage().scene === this.at(),
  );
  protected readonly map = computed(() =>
    this.maps.all.value()?.find(({ id }) => id === this.scene()?.backstage?.map),
  );
  /** Where they go from the scene: to its map or, without one, to whatever is on the table. */
  protected readonly destination = computed(
    () =>
      this.map()?.name ??
      this.maps.all.value()?.find(({ id }) => id === this.table.onTable())?.name ??
      'La mesa está vacía',
  );
  /** For the list to jump to any scene: today's and all of them, by chapters. */
  protected readonly groups = computed(() => {
    const today = this.plan().map(({ cover }) => cover);
    const byChapter = new Map<string, { name: string; scenes: typeof today }>();
    for (const scene of this.all()) {
      const chapter = this.story.known().get(scene.parent ?? '');
      const key = chapter?.id ?? '';
      const group = byChapter.get(key) ?? { name: chapter?.title ?? 'Sin capítulo', scenes: [] };
      group.scenes.push(scene);
      byChapter.set(key, group);
    }
    return [...(today.length ? [{ name: 'Para hoy', scenes: today }] : []), ...byChapter.values()];
  });

  constructor() {
    const [scene, session] = [computed(() => this.scene()?.id), computed(() => this.session()?.id)];
    effect(() => this.story.bring(scene()));
    effect(() => this.story.bring(session()));
  }

  protected step(step: 1 | -1): void {
    const next = this.way()[this.place() + step];
    if (next) {
      this.at.set(next.id);
    }
  }

  protected present(): void {
    void this.try(this.story.present(this.at()));
  }

  /** The map of the scene takes its place. Without one, whatever was on the table is there again. */
  protected toTheMap(): void {
    const map = this.map();
    void this.try(
      map ? this.maps.show(map.id).then(() => this.table.open()) : this.story.present(),
    );
  }

  protected endSession(): void {
    void this.try(this.story.play());
  }

  private async try(work: Promise<unknown>): Promise<void> {
    try {
      await work;
    } catch (problem) {
      this.table.say(explain(problem));
    }
  }
}
