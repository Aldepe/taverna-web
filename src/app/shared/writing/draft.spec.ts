import { Draft } from './draft';

describe('what somebody is writing', () => {
  const saved: [string, number][] = [];
  let answer: 'done' | 'clash' | 'failed' = 'done';
  let hold: Promise<void> | undefined;
  const draft = () =>
    new Draft<string>(async (text, version) => {
      saved.push([text, version]);
      await hold;
      return answer;
    });

  beforeEach(() => {
    vi.useFakeTimers();
    saved.length = 0;
    answer = 'done';
    hold = undefined;
  });
  afterEach(() => vi.useRealTimers());

  it('is saved once, after a pause', async () => {
    const text = draft();
    text.rest(3);
    text.write('H');
    text.write('Hol');
    await vi.advanceTimersByTimeAsync(500);
    text.write('Hola');
    await vi.advanceTimersByTimeAsync(500);
    expect(saved).toEqual([]);

    await vi.advanceTimersByTimeAsync(300);

    expect(saved).toEqual([['Hola', 3]]);
    expect(text.isDirty).toBe(false);
  });

  it('goes over the version that the last one left', async () => {
    const text = draft();
    let go: () => void = () => undefined;
    hold = new Promise((done) => (go = done));
    text.write('uno');
    void text.flush();
    text.write('dos');
    void text.flush();
    // It says that there is a new version before the answer arrives, and that is not a reason to begin again.
    text.rest(1);
    expect(saved).toEqual([['uno', 0]]);

    go();
    await vi.advanceTimersByTimeAsync(0);

    expect(saved).toEqual([
      ['uno', 0],
      ['dos', 1],
    ]);
  });

  it('asks what to do when somebody else was quicker', async () => {
    const text = draft();
    answer = 'clash';
    text.write('mío');
    await text.flush();
    expect(text.clash()).toBe(true);
    text.write('mío y más');
    await vi.advanceTimersByTimeAsync(2000);
    expect(saved).toHaveLength(1);

    answer = 'done';
    text.keepMine(5);
    await vi.advanceTimersByTimeAsync(0);

    expect(saved[1]).toEqual(['mío y más', 5]);
    expect(text.clash()).toBe(false);
  });

  it('can be left for what the other person has written', async () => {
    const text = draft();
    answer = 'clash';
    text.write('mío');
    await text.flush();

    text.keepTheirs(5);

    expect(text.isDirty).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(saved).toHaveLength(1);
  });
});
