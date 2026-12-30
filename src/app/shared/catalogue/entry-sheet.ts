import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EntryView } from '../../core/api/models';
import { Catalogue, Named } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { FACTS, subtitleOf, wayTo } from '../../core/catalogue/words';
import { Story } from '../../core/story/story';
import { Portrait } from '../codex/portrait';
import { Challenge } from './challenge';
import { GUIDE } from './guide';
import { MonsterSheet } from './monster-sheet';
import { OptionSheet } from './option-sheet';
import { RulesText } from './rules-text';

/** A word of a line, which can have a page of its own. */
interface Part {
  text: string;
  leads?: Named;
}

/** The ones that come from the public API have it apart, and the ones of the document inside the text. */
const unless = (text: string, isSo: boolean, word: string) =>
  isSo && !/ritual|concentra/i.test(text) ? word : '';

/** Commas, but not the ones that are between brackets. */
const COMMAS = /, (?![^(]*\))/;

/** Something of the catalogue, whatever it is, with everything that is known about it. */
@Component({
  selector: 'app-entry-sheet',
  imports: [Challenge, MonsterSheet, OptionSheet, Portrait, RouterLink, RulesText],
  template: `
    @let it = entry();
    @if (it.monster; as monster) {
      <app-monster-sheet [name]="it.name" [monster]="monster" [face]="it.own?.face" />
    } @else if (isAnOption()) {
      <app-option-sheet [entry]="it" [titled]="titled()" />
    } @else {
      @if (titled()) {
        <header>
          <app-portrait [of]="{ name: it.name, emblem: emblem() }" />
          <div>
            <h2>{{ it.name }}</h2>
            <p class="kind">{{ subtitle() }}</p>
          </div>
          @if (it.spell?.level; as level) {
            <app-challenge label="Nivel" [of]="level" />
          }
        </header>
      } @else {
        <p class="kind">{{ subtitle() }}</p>
      }
      @if (lines().length) {
        <dl>
          @for (line of lines(); track line.name) {
            <div>
              <dt>{{ line.name }}</dt>
              <dd>
                @for (part of line.parts; track $index) {
                  <span class="part">
                    @if (part.leads; as leads) {
                      @if (guide) {
                        <button type="button" class="quiet" (click)="guide.open(leads.id)">
                          {{ part.text }}
                        </button>
                      } @else {
                        <a [routerLink]="wayTo(campaign, leads)">{{ part.text }}</a>
                      }
                    } @else {
                      <span>{{ part.text }}</span>
                    }
                  </span>
                }
              </dd>
            </div>
          }
        </dl>
      }
      @if (text()) {
        <app-rules-text [text]="text()" />
      }
    }
  `,
  styles: `
    @use './sheet' as *;

    :host {
      display: block;
    }

    header {
      @include head;
    }

    .kind {
      @include kind;
    }

    dl {
      @include lines;

      margin-top: 1rem;
      font-size: 1.2rem;
      line-height: 1.35;
    }

    .part + .part::before {
      content: ', ';
    }

    dd .quiet {
      display: inline;
      min-height: 0;
      margin: 0;
      padding: 0;
      font: inherit;
      font-weight: 600;
    }

    app-rules-text {
      max-width: 44rem;
      margin-top: 1rem;
      font-size: 1.22rem;
      line-height: 1.38;
    }
  `,
})
export class EntrySheet {
  readonly entry = input.required<EntryView>();
  /** Its name may already be somewhere else. */
  readonly titled = input(true);

  private readonly catalogue = inject(Catalogue);
  protected readonly campaign = inject(Story).campaign;
  protected readonly guide = inject(GUIDE, { optional: true });
  protected readonly wayTo = wayTo;
  protected readonly emblem = computed(() => emblemOf(this.entry()));
  protected readonly isAnOption = computed(() => {
    const { heroClass, subclass, species, background, feat } = this.entry();
    return !!(heroClass ?? subclass ?? species ?? background ?? feat);
  });
  protected readonly subtitle = computed(() => subtitleOf(this.entry()));
  protected readonly text = computed(() => {
    const { spell, equipment, magicItem, rule } = this.entry();
    return (spell ?? equipment ?? magicItem ?? rule)?.text ?? '';
  });
  protected readonly lines = computed(() => {
    const { spell, equipment } = this.entry();
    const all: (readonly [string, Part[]])[] = [];
    const add = (name: string, text?: string, parts: Part[] = [{ text: text ?? '' }]) => {
      if (text) {
        all.push([name, parts]);
      }
    };
    if (spell) {
      add('Lanzamiento', spell.castingTime + unless(spell.castingTime, spell.ritual, ' o ritual'));
      add('Alcance', spell.range);
      add('Componentes', spell.components);
      add(
        'Duración',
        unless(spell.duration, spell.concentration, 'Concentración, ') + spell.duration,
      );
    }
    if (equipment) {
      add('Precio', equipment.cost);
      add('Peso', equipment.weight);
      for (const [fact, name] of FACTS) {
        const text = equipment.facts[fact];
        add(name, text, text ? this.partsOf(text) : undefined);
      }
    }
    return all.map(([name, parts]) => ({ name, parts }));
  });

  /** "Ligera, sutil": each of them is a rule. */
  private partsOf(text: string): Part[] {
    return text.split(COMMAS).map((part) => ({
      text: part,
      leads: this.catalogue.named(part.replace(/ \(.*/, '')),
    }));
  }
}
