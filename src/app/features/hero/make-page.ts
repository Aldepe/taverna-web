import { Component, computed, ElementRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Heroes } from '../../core/heroes/heroes';
import { explain } from '../../core/problems/problems';
import { Story } from '../../core/story/story';
import { Decision } from '../../shared/hero/decision/decision';
import { Trying } from '../../shared/hero/trying';
import { Forming } from './forming';
import { KitStep } from './kit-step';
import { Making, Part, Step } from './making';
import { MedalStep } from './medal-step';
import { NameStep } from './name-step';
import { ScoresStep } from './scores-step';

const NAMES: Record<Step, string> = {
  class: 'Clase',
  species: 'Especie',
  background: 'Trasfondo',
  scores: 'Características',
  choices: 'Elecciones',
  spells: 'Conjuros',
  things: 'Equipo',
  name: 'Nombre',
};

/** Making a character: one question at a time, and their sheet growing next to it. */
@Component({
  selector: 'app-make-page',
  imports: [Decision, Forming, KitStep, MedalStep, NameStep, ScoresStep],
  templateUrl: './make-page.html',
  styleUrl: './make-page.scss',
  providers: [Making],
})
export class MakePage {
  protected readonly making = inject(Making);
  protected readonly heroes = inject(Heroes);
  private readonly story = inject(Story);
  private readonly trying = inject(Trying);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly explain = explain;
  protected readonly isFinishing = signal(false);
  protected readonly steps = computed(() => {
    const steps = this.making.steps();
    const now = steps.indexOf(this.making.step());
    return steps.map((step, i) => ({
      ...{ step, number: i + 1, name: NAMES[step], isNow: i === now },
      answer: this.answerOf(step),
      isDone: this.isDone(step),
    }));
  });
  /** Which of the three first questions it is. */
  protected readonly part = computed(() => this.making.step() as Part);
  protected readonly isLast = computed(() => this.making.step() === 'name');

  private answerOf(step: Step): string {
    switch (step) {
      case 'class':
        return this.making.heroClass()?.name ?? '';
      case 'species':
        return this.making.species()?.name ?? '';
      case 'background':
        return this.making.background()?.name ?? '';
      case 'choices':
      case 'spells': {
        const all = step === 'spells' ? this.making.spells() : this.making.choices();
        const left = all.filter(({ picked, amount }) => picked.length < amount).length;
        return left ? `Quedan ${left}` : '';
      }
      default:
        return '';
    }
  }

  private isDone(step: Step): boolean {
    const { species, background, levels, things } = this.making.build();
    switch (step) {
      case 'class':
        return !!levels.length;
      case 'species':
        return !!species;
      case 'background':
        return !!background;
      case 'scores':
        return !!levels.length && this.making.raises().every((it) => it.picked.length >= it.amount);
      case 'choices':
      case 'spells': {
        const all = step === 'spells' ? this.making.spells() : this.making.choices();
        return !!all.length && all.every(({ picked, amount }) => picked.length >= amount);
      }
      case 'things':
        return !!things.length;
      case 'name':
        return !!this.making.name().trim();
    }
  }

  protected go(step: Step): void {
    this.making.go(step);
    this.host.querySelector('.question')?.scrollTo({ top: 0 });
  }

  protected next(): void {
    this.making.next();
    this.host.querySelector('.question')?.scrollTo({ top: 0 });
  }

  protected async finish(): Promise<void> {
    this.isFinishing.set(true);
    let id = '';
    if (await this.trying.to(this.making.finish().then((it) => (id = it)))) {
      await this.router.navigate(['/campanas', this.story.campaign, 'personaje', id]);
    }
    this.isFinishing.set(false);
  }

  protected forget(): void {
    this.making.forget();
  }
}
