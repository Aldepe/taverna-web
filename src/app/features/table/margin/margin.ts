import { Component, computed, inject, output } from '@angular/core';
import { HeroRequestView } from '../../../core/api/models';
import { Story } from '../../../core/story/story';
import { Icon, IconName } from '../../../shared/codex/icon';
import { RollsLog } from '../../../shared/dice/rolls-log';
import { DiceTray } from '../../../shared/dice/tray';
import { Table } from '../table';
import { MarginPart, Tools } from '../tools';
import { Blow } from '../combat/combat';
import { Fighting } from './fighting';
import { LookUp, Wanted } from './look-up';
import { MySheet } from './my-sheet';
import { Script } from './script';

const PARTS: readonly { part: MarginPart; name: string; icon: IconName }[] = [
  { part: 'script', name: 'Guion', icon: 'page' },
  { part: 'sheet', name: 'Ficha', icon: 'person' },
  { part: 'rolls', name: 'Tiradas', icon: 'dice' },
  { part: 'rules', name: 'Consultar', icon: 'rules' },
];

/**
 * What somebody has next to the map. The DM has the script and the sheet of whoever plays, and a player has their own.
 * Everybody has what has been rolled and the rules.
 */
@Component({
  selector: 'app-margin',
  imports: [DiceTray, Fighting, Icon, LookUp, MySheet, RollsLog, Script],
  template: `
    <div class="top">
      <div class="parts" role="group" aria-label="Qué hay en el margen">
        @for (each of parts(); track each.part) {
          <button
            type="button"
            [attr.aria-pressed]="each.part === part()"
            (click)="tools.openMargin(each.part)"
          >
            <app-icon [name]="each.icon" /> {{ each.name }}
          </button>
        }
      </div>
      <!-- While there is a scene, the script is the only way that the DM has to go on. -->
      @if (!table.dm() || !story.stage().scene) {
        <button
          type="button"
          class="quiet close"
          aria-label="Cerrar el margen"
          title="Cerrar el margen (G)"
          (click)="tools.closeMargin()"
        >
          <app-icon name="close" />
        </button>
      }
    </div>
    @switch (part()) {
      @case ('script') {
        <app-script (summoned)="summoned.emit($event)" (ambushed)="ambushed.emit($event)" />
      }
      @case ('sheet') {
        @if (table.dm()) {
          <app-fighting (saves)="saves.emit($event)" />
        } @else {
          <app-my-sheet />
        }
      }
      @case ('rolls') {
        <app-rolls-log tabindex="0" [canApply]="true" (applied)="applied.emit($event)" />
      }
      @case ('rules') {
        <app-look-up (wanted)="wanted.emit($event)" />
      }
    }
    @if (part() === 'sheet' || part() === 'rolls') {
      <app-dice-tray />
    }
  `,
  styleUrl: './margin.scss',
  host: { role: 'complementary', 'aria-label': 'El margen' },
})
export class Margin {
  protected readonly story = inject(Story);
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  /** The DM wants a monster of the bestiary on the map. */
  readonly wanted = output<Wanted>();
  /** Somebody of the story, or an encounter, has to come to the map. */
  readonly summoned = output<string>();
  readonly ambushed = output<string>();

  /** Some of them have to resist something, before anybody knows how much it is going to hurt. */
  readonly saves = output<Blow>();
  /** What several have tried to resist can be given to them now. */
  readonly applied = output<HeroRequestView>();

  protected readonly parts = computed(() =>
    PARTS.filter(({ part }) => part !== 'script' || this.table.dm()),
  );
  protected readonly part = computed<MarginPart>(() => {
    const part = this.tools.margin() ?? (this.table.dm() ? 'script' : 'sheet');
    return part === 'script' && !this.table.dm() ? 'sheet' : part;
  });
}
