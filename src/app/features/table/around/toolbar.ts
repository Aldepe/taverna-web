import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Initial } from '../../../shared/codex/initial';
import { CampaignInfo } from '../../../core/story/campaign-info';
import { Table } from '../table';
import { Panel, Tool, Tools } from '../tools';
import { Icon } from '../../../shared/codex/icon';

/** What a person can do with the map, with the key that each thing has. */
export const TOOLS: readonly { tool: Tool; name: string; key: string }[] = [
  { tool: 'move', name: 'Mover', key: 'V' },
  { tool: 'draw', name: 'Dibujar', key: 'D' },
  { tool: 'measure', name: 'Medir', key: 'M' },
  { tool: 'point', name: 'Señalar', key: 'S' },
  { tool: 'erase', name: 'Borrar', key: 'B' },
];

/** The DM opens the fog with this key. */
export const FOG_KEY = 'N';

/** What only the DM has. */
const PANELS: readonly { panel: Panel & ('combat' | 'bag' | 'maps' | 'grid'); name: string }[] = [
  { panel: 'combat', name: 'Combate' },
  { panel: 'bag', name: 'Fichas' },
  { panel: 'maps', name: 'Mapas' },
  { panel: 'grid', name: 'Cuadrícula' },
];

@Component({
  selector: 'app-toolbar',
  imports: [RouterLink, Icon, Initial],
  template: `
    @if (tools.tilted()) {
      <a class="home" [routerLink]="['/campanas', table.campaign]" data-name="Volver a la campaña">
        <app-initial [of]="campaign.name()" [seed]="table.campaign" />
        <span class="spoken">Volver a la campaña</span>
      </a>
    }
    <div role="group" aria-label="Herramientas">
      @for (each of all; track each.tool) {
        <button
          type="button"
          [attr.aria-label]="each.name"
          [attr.aria-keyshortcuts]="each.key"
          [attr.aria-pressed]="tools.tool() === each.tool && !tools.marking()"
          [attr.aria-disabled]="each.tool === 'draw' && !table.canDraw() ? true : null"
          [attr.data-name]="each.name + ' (' + each.key + ')'"
          (click)="tools.use(each.tool)"
        >
          <app-icon [name]="each.tool" />
        </button>
      }
    </div>
    @if (table.dm()) {
      <div role="group" aria-label="Para el DM">
        <button
          type="button"
          aria-label="Margen"
          aria-keyshortcuts="G"
          data-name="Margen: guion, ficha, tiradas y reglas (G)"
          [attr.aria-expanded]="!!tools.margin()"
          (click)="tools.toggleMargin()"
        >
          <app-icon name="page" />
        </button>
        <button
          type="button"
          aria-label="Niebla"
          aria-keyshortcuts="N"
          data-name="Niebla (N)"
          [attr.aria-pressed]="tools.panel() === 'fog'"
          (click)="tools.use('fog')"
        >
          <app-icon name="fog" />
        </button>
        @for (each of panels; track each.panel) {
          <button
            type="button"
            [attr.aria-label]="each.name"
            [attr.aria-expanded]="tools.panel() === each.panel"
            [attr.data-name]="each.name"
            (click)="tools.toggle(each.panel)"
          >
            <app-icon [name]="each.panel" />
          </button>
        }
      </div>
    } @else {
      <div role="group" aria-label="El margen">
        <button
          type="button"
          aria-label="Margen"
          aria-keyshortcuts="G"
          data-name="Margen: ficha, tiradas y reglas (G)"
          [attr.aria-expanded]="!!tools.margin()"
          (click)="tools.toggleMargin()"
        >
          <app-icon name="page" />
        </button>
      </div>
    }
    <div role="group" aria-label="Deshacer y rehacer">
      <button
        type="button"
        aria-label="Deshacer"
        aria-keyshortcuts="Control+Z"
        data-name="Deshacer (Ctrl + Z)"
        [disabled]="!table.canUndo()"
        (click)="table.undo()"
      >
        <app-icon name="undo" />
      </button>
      <button
        type="button"
        aria-label="Rehacer"
        aria-keyshortcuts="Control+Y"
        data-name="Rehacer (Ctrl + Y)"
        [disabled]="!table.canRedo()"
        (click)="table.redo()"
      >
        <app-icon name="redo" />
      </button>
    </div>
  `,
  styleUrl: './toolbar.scss',
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class Toolbar {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly campaign = inject(CampaignInfo);
  protected readonly all = TOOLS;
  protected readonly panels = PANELS;
}
