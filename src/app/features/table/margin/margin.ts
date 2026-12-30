import { Component, computed, inject, output } from '@angular/core';
import { Story } from '../../../core/story/story';
import { Icon, IconName } from '../../../shared/codex/icon';
import { Table } from '../table';
import { MarginPart, Tools } from '../tools';
import { Fighting } from './fighting';
import { LookUp, Wanted } from './look-up';
import { Script } from './script';

const PARTS: readonly { part: MarginPart; name: string; icon: IconName }[] = [
  { part: 'script', name: 'Guion', icon: 'page' },
  { part: 'sheet', name: 'Ficha', icon: 'beast' },
  { part: 'rules', name: 'Consultar', icon: 'rules' },
];

/**
 * What somebody reads next to the map. The DM has the script, the sheet of the monster that plays and the rules. The
 * players only have the rules.
 */
@Component({
  selector: 'app-margin',
  imports: [Fighting, Icon, LookUp, Script],
  template: `
    <div class="top">
      @if (table.dm()) {
        <div class="parts" role="group" aria-label="Qué hay en el margen">
          @for (each of parts; track each.part) {
            <button
              type="button"
              [attr.aria-pressed]="each.part === part()"
              (click)="tools.openMargin(each.part)"
            >
              <app-icon [name]="each.icon" /> {{ each.name }}
            </button>
          }
        </div>
      } @else {
        <h2>Consultar</h2>
      }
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
        <app-fighting />
      }
      @case ('rules') {
        <app-look-up (wanted)="wanted.emit($event)" />
      }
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

  protected readonly parts = PARTS;
  protected readonly part = computed<MarginPart>(() =>
    this.table.dm() ? (this.tools.margin() ?? 'script') : 'rules',
  );
}
