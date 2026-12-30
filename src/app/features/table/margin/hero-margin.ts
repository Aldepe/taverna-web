import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KnownSpellView } from '../../../core/api/models';
import { Characters } from '../../../core/heroes/characters';
import { OwnHero } from '../../../core/heroes/heroes';
import { classesOf } from '../../../core/heroes/words';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { HeroAbilities } from '../../../shared/hero/hero-abilities';
import { HeroAttacks } from '../../../shared/hero/hero-attacks';
import { HeroCompanions } from '../../../shared/hero/hero-companions';
import { HeroFacts } from '../../../shared/hero/hero-facts';
import { HeroFeatures } from '../../../shared/hero/hero-features';
import { HeroForm } from '../../../shared/hero/hero-form';
import { HeroResources } from '../../../shared/hero/hero-resources';
import { HeroSpells } from '../../../shared/hero/hero-spells';
import { HeroStates } from '../../../shared/hero/hero-states';
import { Inspiration } from '../../../shared/hero/inspiration';
import { NumberCard } from '../../../shared/hero/number-card';
import { SpellCard } from '../../../shared/hero/spell-card';
import { Touching } from '../../../shared/hero/touching';
import { Table } from '../table';
import { Aiming } from './aiming';
import { TurnParts } from './turn-parts';

/** The sheet of a character next to the map, with what somebody needs in the middle of a fight. */
@Component({
  selector: 'app-hero-margin',
  imports: [
    ...[Aiming, Dialog, HeroAbilities, HeroAttacks, HeroFacts, HeroFeatures, HeroResources],
    ...[HeroCompanions, HeroForm, HeroSpells, HeroStates, Inspiration, NumberCard],
    ...[Portrait, RouterLink, SpellCard, TurnParts],
  ],
  template: `
    @let it = hero();
    @if (creature(); as creature) {
      <section [attr.aria-label]="'Ficha de ' + creature.name" tabindex="0">
        <header>
          <app-portrait [of]="creature" />
          <div>
            <h2>{{ creature.name }}</h2>
            <p>{{ classesOf(it.classes) }}</p>
            <app-hero-states [creature]="creature" />
          </div>
          <app-inspiration [hero]="it" />
        </header>
        <app-hero-facts [hero]="it" [creature]="creature" [small]="true" />
        <app-turn-parts [hero]="it" />
        <app-hero-form [hero]="it" />
        <app-aiming [of]="it.id" />
        <app-hero-attacks [hero]="it" />
        <app-hero-spells [hero]="it" (opened)="read($event)" />
        <app-hero-resources [hero]="it" />
        <app-hero-companions [hero]="it" [canBring]="false" />
        <app-hero-abilities [hero]="it" [small]="true" />
        <app-hero-features [hero]="it" />
        <a [routerLink]="['/campanas', table.campaign, 'personaje', it.id]">Ver su hoja entera</a>
      </section>

      <app-dialog
        #numbers
        [title]="touching.touched()?.what ?? ''"
        (closed)="touching.touched.set(undefined)"
      >
        <ng-template>
          @if (touching.touched(); as touched) {
            <app-number-card [hero]="it" [it]="touched" (done)="numbers.close()" />
          }
        </ng-template>
      </app-dialog>
      <app-dialog #spells [title]="spell()?.name ?? ''">
        <ng-template>
          @if (spell(); as spell) {
            <app-spell-card [hero]="it" [spell]="spell" (done)="spells.close()" />
          }
        </ng-template>
      </app-dialog>
    }
  `,
  styles: `
    :host {
      display: grid;
      min-height: 0;
    }

    section {
      display: grid;
      align-content: start;
      gap: 0.8rem;
      padding: 0.8rem 1.1rem 1.4rem;
      overflow: auto;
      scrollbar-color: var(--gold) transparent;
      scrollbar-width: thin;

      &:focus-visible {
        outline-offset: -3px;
      }
    }

    header {
      display: flex;
      align-items: center;
      gap: 0.8rem;

      app-portrait {
        flex: none;
        width: 3.6rem;
        border-width: 3px;
      }

      div {
        flex: 1;
        min-width: 0;
      }

      h2 {
        font-size: 1.55rem;
        line-height: 1.05;
        overflow-wrap: anywhere;
      }

      p {
        color: var(--soft);
        font-style: italic;
        line-height: 1.15;
      }

      app-hero-states {
        display: block;
        margin-top: 0.3rem;
      }
    }

    a {
      font-weight: 600;
    }
  `,
  providers: [Touching],
})
export class HeroMargin {
  readonly hero = input.required<OwnHero>();

  protected readonly table = inject(Table);
  protected readonly touching = inject(Touching);
  private readonly characters = inject(Characters);
  private readonly numbers = viewChild<Dialog>('numbers');
  private readonly spells = viewChild<Dialog>('spells');

  protected readonly classesOf = classesOf;
  protected readonly creature = computed(() => this.characters.of(this.hero().id));
  protected readonly spell = signal<KnownSpellView | undefined>(undefined);

  constructor() {
    effect(() => {
      if (this.touching.touched()) {
        this.numbers()?.open();
      }
    });
  }

  protected read(spell: KnownSpellView): void {
    this.spell.set(spell);
    this.spells()?.open();
  }
}
