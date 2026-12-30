import { Vector3 } from 'three';
import { asDice, Die, facing, SIDES, sidesOf, sideTowards, solid } from './solids';
import { rigged, Room, simulate } from './throwing';

const UP = new Vector3(0, 1, 0);
const room: Room = { width: 30, depth: 20, from: [-13, 3], strength: 34 };

describe('the dice', () => {
  it.each(SIDES)('of %i sides has each number once', (sides) => {
    const numbers = sidesOf(solid(sides)).map(({ number }) => number);

    expect(numbers.sort((one, other) => one - other)).toEqual(
      Array.from({ length: sides }, (_, i) => i + 1),
    );
  });

  it.each([6, 8, 12, 20] as const)(
    'of %i sides adds up the same on opposite faces, like the real ones',
    (sides) => {
      const { faces } = solid(sides);

      faces.forEach((face) => {
        const opposite = faces.find(({ normal }) => normal.dot(face.normal) < -0.999)!;
        expect(face.number + opposite.number).toBe(sides + 1);
      });
    },
  );

  it.each(SIDES)('of %i sides always ends with the number of the server', (sides) => {
    for (let seed = 1; seed <= 12; seed++) {
      const dice: Die[] = [1 + (seed % sides), sides].map((value) => ({ sides, value }));
      const { ends } = simulate(dice, room, seed * 101);
      const rig = rigged(dice, ends);

      const seen = dice.map(
        (_, i) => sideTowards(sidesOf(solid(sides)), ends[i].clone().multiply(rig[i]), UP).number,
      );

      expect(seen).toEqual(dice.map(({ value }) => value));
    }
  });

  it('stop soon, and roll the same way with the same seed', () => {
    const dice: Die[] = [{ sides: 20, value: 7 }];
    const [one, other] = [simulate(dice, room, 5), simulate(dice, room, 5)];

    expect(one.seconds).toBeLessThan(3.2);
    expect(one.frames).toEqual(other.frames);
  });

  it('look at whoever reads them', () => {
    const eyes = new Vector3(0, 1, 0);
    const die: Die = { sides: 12, value: 9 };
    const turn = facing(die, eyes, new Vector3(0, 0, -1));

    expect(sideTowards(sidesOf(solid(12)), turn, eyes).number).toBe(9);
  });

  it('are two of ten when they have a hundred sides', () => {
    expect(asDice([{ sides: 100, value: 47 }])).toEqual([
      { sides: 10, value: 4, tens: true, dropped: undefined },
      { sides: 10, value: 7, dropped: undefined },
    ]);
    expect(asDice([{ sides: 100, value: 100 }]).map(({ value }) => value)).toEqual([10, 10]);
    expect(asDice([{ sides: 100, value: 5 }]).map(({ value }) => value)).toEqual([10, 5]);
  });

  it('that do not exist are only a number', () => {
    expect(asDice([{ sides: 7, value: 3 }])).toEqual([]);
  });
});
