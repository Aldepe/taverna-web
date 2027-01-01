import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ArrivedFileResponse } from '../../core/api/models';
import { explain } from '../../core/problems/problems';
import { Session } from '../../core/session/session';
import { Shield } from '../../shared/codex/shield';
import { Tome } from '../../shared/codex/tome';
import { MovingCampaigns } from './moving';
import { countsOf, Pace } from './pace';

/** A campaign that comes in a file. The seal breaks, and it says what is inside before anybody brings it. */
@Component({
  selector: 'app-bring-campaign',
  imports: [DatePipe, DecimalPipe, Shield, Tome],
  templateUrl: './bring-campaign.html',
  styleUrl: './stage.scss',
})
export class BringCampaign {
  private readonly moving = inject(MovingCampaigns);
  private readonly router = inject(Router);
  private readonly me = inject(Session).account;
  protected readonly pace = new Pace();

  /** What the book is like, or nothing while there is no file yet. */
  protected readonly how = signal('');
  protected readonly name = signal('');
  /** How much of the file has gone, from 0 to 1. */
  protected readonly sent = signal(0);
  protected readonly arrived = signal<ArrivedFileResponse | undefined>(undefined);
  protected readonly isBringing = signal(false);
  protected readonly isNear = signal(false);
  protected readonly problem = signal('');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly counts = computed(() => {
    const it = this.arrived()?.contents;
    return it ? countsOf(it) : [];
  });
  protected readonly dm = computed(() => this.arrived()?.people.find(({ dm }) => dm)?.name ?? '');
  protected readonly isMine = computed(() => this.dm() === this.me()?.name);
  protected readonly players = computed(
    () => this.arrived()?.people.filter(({ dm, name }) => !dm && name !== this.me()?.name) ?? [],
  );

  open(): void {
    if (!this.dialog().nativeElement.open) {
      this.forget();
      this.dialog().nativeElement.showModal();
    }
  }

  protected forget(): void {
    this.pace.stop();
    this.how.set('');
    this.problem.set('');
    this.arrived.set(undefined);
  }

  protected choose(event: Event): void {
    const field = event.target as HTMLInputElement;
    void this.read(field.files?.[0]);
    // Choosing the same one again has to work too.
    field.value = '';
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.isNear.set(false);
    void this.read(event.dataTransfer?.files[0]);
  }

  private async read(file?: File): Promise<void> {
    if (!file) {
      return;
    }
    this.forget();
    const wait = this.pace.start();
    this.name.set(file.name.replace(/( \d{4}-\d\d-\d\d)?( \(\d+\))?\.taverna$/i, ''));
    this.sent.set(0);
    this.how.set('shut tied sealed');
    try {
      const sending = this.moving.send(file, (part) => this.sent.set(part));
      sending.catch(() => undefined);
      await wait(900);
      const arrived = await sending;
      this.name.set(arrived.name);
      this.how.set('shut tied sealed broken');
      await wait(750);
      this.how.set('shut tied sealed broken loose');
      await wait(550);
      this.how.set('open');
      await wait(600);
      this.arrived.set(arrived);
    } catch (error) {
      if (!Pace.isOver(error)) {
        this.how.set('');
        this.problem.set(explain(error));
      }
    }
  }

  protected async bring(): Promise<void> {
    this.isBringing.set(true);
    this.problem.set('');
    try {
      const campaign = await this.moving.bring(this.arrived()!);
      this.dialog().nativeElement.close();
      await this.router.navigate(['/campanas', campaign]);
    } catch (error) {
      this.problem.set(explain(error));
    } finally {
      this.isBringing.set(false);
    }
  }
}
