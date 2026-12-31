import { Component, inject } from '@angular/core';
import { Icon, IconName } from '../../../shared/codex/icon';
import { Tool, World } from '../world';

const TOOLS: readonly { tool: Tool; name: string; icon: IconName; key: string }[] = [
  { tool: 'look', name: 'Mirar', icon: 'move', key: 'V' },
  { tool: 'pin', name: 'Lugares', icon: 'pin', key: 'L' },
  { tool: 'route', name: 'Rutas', icon: 'route', key: 'R' },
  { tool: 'lands', name: 'Niebla', icon: 'fog', key: 'N' },
];

/** What the DM can do with the map, with the key that each thing has. */
@Component({
  selector: 'app-world-tools',
  imports: [Icon],
  template: `
    <div role="group" aria-label="Herramientas">
      @for (each of tools; track each.tool) {
        <button
          type="button"
          [attr.aria-label]="each.name"
          [attr.aria-keyshortcuts]="each.key"
          [attr.aria-pressed]="world.tool() === each.tool && !world.panel()"
          [attr.data-name]="each.name + ' (' + each.key + ')'"
          (click)="world.use(each.tool)"
        >
          <app-icon [name]="each.icon" />
        </button>
      }
    </div>
    <div role="group" aria-label="Los mapas">
      <button
        type="button"
        aria-label="Este mapa"
        data-name="Este mapa"
        [attr.aria-expanded]="world.panel() === 'map'"
        (click)="world.toggle('map')"
      >
        <app-icon name="maps" />
      </button>
      <button
        type="button"
        aria-label="Otro mapa"
        data-name="Subir otro mapa"
        [attr.aria-expanded]="world.panel() === 'new'"
        (click)="world.toggle('new')"
      >
        <app-icon name="nearer" />
      </button>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 3;
      bottom: 1rem;
      left: 50%;
      display: flex;
      gap: 0.5rem;
      padding: 0.35rem 0.5rem;
      border: 3px solid var(--gold);
      border-radius: 4px;
      outline: 1.5px solid var(--outline);
      background: linear-gradient(#24499ff2, #132c78f2);
      box-shadow: 0 6px 18px #000a;
      transform: translateX(-50%);
      animation: arrive 0.5s 0.15s backwards;
    }

    div {
      display: flex;
      gap: 3px;
    }

    div + div {
      padding-left: 0.5rem;
      border-left: 1.5px solid #e8bb4c88;
    }

    button {
      position: relative;
      width: 2.9rem;
      min-height: 2.75rem;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 5px;
      outline: 0;
      color: #f6dc9a;
      background: none;

      &::after {
        display: none;
      }

      &:hover {
        color: #fff8e2;
      }

      &:focus-visible {
        outline: 3px solid #ffe9a8;
      }

      &[aria-pressed='true'],
      &[aria-expanded='true'] {
        color: #1f1a14;
        background: linear-gradient(135deg, #f9e39a, #dba634 45%, #f4d377 60%, #c08a26);
      }

      &::before {
        content: attr(data-name);
        position: absolute;
        bottom: calc(100% + 0.7rem);
        left: 50%;
        padding: 0 0.6rem 0.1rem;
        border-radius: 3px;
        color: #fff8e2;
        background: #1f1a14;
        font: 600 1.1rem/1.5 var(--text-font);
        text-shadow: none;
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
        transform: translateX(-50%);
        transition: opacity 0.15s;
      }

      &:focus-visible::before {
        opacity: 1;
      }

      @media (hover: hover) {
        &:hover::before {
          opacity: 1;
        }
      }
    }

    app-icon {
      width: 1.6rem;
    }
  `,
})
export class WorldTools {
  protected readonly world = inject(World);
  protected readonly tools = TOOLS;
}

/** The tool of a key, if it has one. */
export const toolOf = (key: string): Tool | undefined =>
  TOOLS.find((each) => each.key === key.toUpperCase())?.tool;
