import { Area, meshOver } from '../../shared/geometry/area';
import { closed, openFor, opened, readFog, seenBy } from './fog';

describe('Fog', () => {
  const image = { width: 400, height: 200 };
  const mesh = meshOver(image);
  const left = Area.where(mesh, (x) => x < 100);
  const middle = Area.where(mesh, (x) => x > 100 && x < 200);
  const right = Area.where(mesh, (x) => x > 300);

  const fog = readFog(image, {
    cell: 4,
    clear: left.with(middle).toText(),
    dim: right.toText(),
    backstage: {
      open: left.toText(),
      asides: [{ player: 'lucia', area: right.toText() }],
      eyes: true,
      dark: false,
    },
  });

  it('shows the DM what each player sees', () => {
    expect(seenBy(fog).clear.has(350, 10)).toBe(false);
    expect(seenBy(fog, 'jon').clear.has(350, 10)).toBe(false);
    expect(seenBy(fog, 'lucia').clear.has(350, 10)).toBe(true);
    expect(seenBy(fog, 'lucia').dim.has(350, 10)).toBe(false);
  });

  it('opens a part for everybody', () => {
    const after = opened(fog, right);

    expect(after.clear.has(350, 10)).toBe(true);
    expect(after.dim.isEmpty).toBe(true);
    expect(openFor(after).has(350, 10)).toBe(true);
  });

  it('opens a part only for somebody', () => {
    const after = opened(fog, middle, 'jon');

    expect(openFor(after, 'jon').toText()).toBe(middle.toText());
    expect(openFor(after)).toBe(openFor(fog));
    expect(after.clear).toBe(fog.clear);
  });

  it('covers what was open by hand, but not what the characters are seeing', () => {
    const after = closed(fog, Area.all(mesh));

    expect(after.clear.has(50, 10)).toBe(false);
    expect(after.clear.has(150, 10)).toBe(true);
    expect(after.dim.isEmpty).toBe(true);
    expect(openFor(after, 'lucia').isEmpty).toBe(true);
  });

  it('does not let a player change anything', () => {
    const { backstage, ...theirs } = fog;

    expect(backstage).toBeDefined();
    expect(opened(theirs, right)).toBe(theirs);
    expect(closed(theirs, left)).toBe(theirs);
  });
});
