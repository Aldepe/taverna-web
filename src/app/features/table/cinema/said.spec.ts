import { ComponentFixture, TestBed } from '@angular/core/testing';
import '../../../../testing/missing';
import { Said } from './said';

const say = async (text: string, title = ''): Promise<ComponentFixture<Said>> => {
  const fixture = TestBed.createComponent(Said);
  fixture.componentRef.setInput('text', text);
  fixture.componentRef.setInput('title', title);
  await fixture.whenStable();
  return fixture;
};
const wordsOf = ({ nativeElement }: ComponentFixture<Said>) =>
  [...(nativeElement as HTMLElement).querySelectorAll('.word')].map((word) => word.textContent);

describe('a text that is said', () => {
  it('comes out word by word, and is heard all at once', async () => {
    const said = await say(
      'La puerta está **abierta**.\n\n- Huele a [sal](page:11111111-0000-4000-8000-000000000001)',
      'Al entrar',
    );

    expect(wordsOf(said).join('|')).toBe('Al|entrar|La|puerta|está|abierta.|Huele|a|sal');
    const heard = (said.nativeElement as HTMLElement).querySelector('.spoken')!;
    expect(heard.textContent).toBe('Al entrar. La puerta está abierta. Huele a sal.');
  });

  it('is quicker if it is long, so that nobody has to wait for minutes', async () => {
    const pace = async (words: number) => {
      const said = await say('una '.repeat(words));
      const { style } = said.nativeElement as HTMLElement;
      return parseFloat(style.getPropertyValue('--pace'));
    };

    expect(await pace(10)).toBe(55);
    TestBed.resetTestingModule();
    expect((await pace(900)) * 900).toBeCloseTo(55 * 90);
  });
});
