import { Player } from './player';

describe('Player', () => {
  let next: ((now: number) => void) | undefined;
  let now: number;
  const giveUp = vi.fn();
  const scene = { hour: vi.fn(), resize: vi.fn(), advance: vi.fn(), render: vi.fn() };
  const ratios = () => scene.resize.mock.calls.map(([, , ratio]) => ratio as number);

  /** Lets some seconds go by in a device that needs some milliseconds for each picture. */
  const wait = (seconds: number, each: number) => {
    for (const end = now + seconds * 1000; now < end && next;) {
      now += each;
      next(now);
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    next = undefined;
    now = 5000;
    vi.stubGlobal('requestAnimationFrame', (tick: (now: number) => void) => {
      next = tick;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => (next = undefined));
    vi.stubGlobal('devicePixelRatio', 1);
  });

  afterEach(() => vi.unstubAllGlobals());

  const playing = (night = false) => {
    const player = new Player(scene, night, giveUp);
    player.resize(600, 800);
    player.play();
    return player;
  };

  it('keeps the whole size while the device can', () => {
    playing();
    wait(10, 1000 / 60);

    expect(ratios()).toEqual([1]);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('gets smaller when the device cannot keep up', () => {
    playing();
    wait(2, 33);

    expect(ratios()).toEqual([1, 0.8]);
  });

  it('gives up when even the smallest size is too slow', () => {
    playing();
    wait(5, 200);

    expect(ratios()).toEqual([1, 0.48]);
    expect(giveUp).toHaveBeenCalled();
  });

  it('does not care about a single pause of the page', () => {
    playing();
    wait(1.2, 1000 / 60);
    wait(0.4, 400);
    wait(3, 1000 / 60);

    expect(ratios()).toEqual([1]);
  });

  it('skips pictures in a very fast screen, and the duel does not go faster', () => {
    playing();
    wait(1, 1000 / 240);

    const seconds = scene.advance.mock.calls.map(([each]) => each as number);
    expect(seconds.length).toBeLessThan(90);
    expect(seconds.reduce((sum, each) => sum + each, 0)).toBeCloseTo(1, 1);
  });

  it('turns the day into night little by little', () => {
    const player = playing();
    player.setNight(true);
    wait(0.7, 1000 / 60);
    const dusk = scene.hour.mock.lastCall![0] as number;
    wait(1, 1000 / 60);

    expect(dusk).toBeGreaterThan(0.2);
    expect(dusk).toBeLessThan(0.8);
    expect(scene.hour).toHaveBeenLastCalledWith(1);
  });

  it('turns it at once when it is stopped', () => {
    const player = playing();
    player.stop();
    player.setNight(true);

    expect(next).toBeUndefined();
    expect(scene.hour).toHaveBeenLastCalledWith(1);
    expect(scene.render).toHaveBeenCalled();
  });
});
