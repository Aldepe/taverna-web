import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Duel } from './duel';

describe('Duel', () => {
  let fixture: ComponentFixture<Duel>;
  const picture = () => (fixture.nativeElement as HTMLElement).querySelector('img')!.src;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Duel);
    fixture.componentRef.setInput('night', false);
    await fixture.whenStable();
  });

  it('is a picture where there is no graphics card, with nothing to start', () => {
    const page = fixture.nativeElement as HTMLElement;

    expect(picture()).toBeTruthy();
    expect(page.querySelector('button')).toBeNull();
    expect(page.querySelector('canvas')!.classList).not.toContain('seen');
  });

  it('has another picture for the night', async () => {
    const day = picture();
    fixture.componentRef.setInput('night', true);
    await fixture.whenStable();

    expect(picture()).not.toBe(day);
  });
});
