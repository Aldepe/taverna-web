import { PulseResponse } from '../../../core/api/models';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Pulses come every five minutes, so with a longer wait between two of them Taverna was closed. */
const LONGEST_WAIT = 12 * 60_000;

/** The sizes of the drawing, in its own units. */
export const PLOT = {
  width: 820,
  height: 290,
  left: 46,
  right: 806,
  top: 12,
  bottom: 190,
  peopleTop: 214,
  peopleBottom: 258,
};

export interface Moment {
  x: number;
  at: Date;
  /** Without them, nobody asked for anything then. */
  half?: number;
  most?: number;
  here: number;
  failures: number;
}

export interface Hour {
  at: Date;
  half?: number;
  most?: number;
  here: number;
  failures: number;
}

/** The last day, ready to be drawn. */
export interface Day {
  moments: Moment[];
  /** The top of the scale, in milliseconds, and its lines. */
  steps: number[];
  mostPeople: number;
  ticks: { x: number; at: Date }[];
  half: string;
  most: string;
  wash: string;
  people: string;
  hours: Hour[];
}

const SCALES = [50, 100, 200, 400, 1_000, 2_000, 4_000, 10_000, 20_000, 60_000];

export const heightOf = (milliseconds: number, day: Pick<Day, 'steps'>): number =>
  PLOT.bottom -
  (Math.min(milliseconds, day.steps.at(-1)!) / day.steps.at(-1)!) * (PLOT.bottom - PLOT.top);

export function readDay(pulses: readonly PulseResponse[], now: Date): Day {
  const from = now.getTime() - DAY;
  const xOf = (time: number) => PLOT.left + ((time - from) / DAY) * (PLOT.right - PLOT.left);
  const moments = pulses.map(({ at, speed, here, failures }): Moment => {
    const when = new Date(at);
    return {
      x: xOf(when.getTime()),
      at: when,
      ...(speed.answers > 0 && { half: speed.half, most: speed.most }),
      here,
      failures,
    };
  });
  const highest = Math.max(0, ...moments.map(({ most = 0 }) => most));
  const top = SCALES.find((scale) => scale >= highest) ?? SCALES.at(-1)!;
  const steps = [0, 1, 2, 3, 4].map((quarter) => (top * quarter) / 4);
  const mostPeople = Math.max(1, ...moments.map(({ here }) => here));
  const runs = together(moments);
  const answered = runs.flatMap((run) => split(run, ({ most }) => most !== undefined));
  const line = (key: 'half' | 'most') =>
    answered.map((run) => pathOf(run.map((it) => [it.x, heightOf(it[key]!, { steps })]))).join('');
  return {
    moments,
    steps,
    mostPeople,
    ticks: ticksBetween(from, now.getTime()).map((at) => ({ x: xOf(at.getTime()), at })),
    half: line('half'),
    most: line('most'),
    wash: answered
      .map(
        (run) =>
          `${pathOf(run.map((it) => [it.x, heightOf(it.most!, { steps })]))}` +
          `L${round(run.at(-1)!.x)} ${PLOT.bottom}L${round(run[0].x)} ${PLOT.bottom}Z`,
      )
      .join(''),
    people: runs.map((run) => stairs(run, mostPeople)).join(''),
    hours: hoursOf(moments),
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** A point alone is a line without length, which a round end turns into a dot. */
const pathOf = (points: number[][]): string =>
  `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}${points.length === 1 ? 'h0.01' : ''}`;

function stairs(run: Moment[], most: number): string {
  const { peopleTop, peopleBottom } = PLOT;
  const y = (here: number) => round(peopleBottom - (here / most) * (peopleBottom - peopleTop));
  const steps = run.map(({ x, here }, i) => `${i ? `H${round(x)}` : ''}V${y(here)}`).join('');
  return `M${round(run[0].x)} ${peopleBottom}${steps}V${peopleBottom}Z`;
}

/** The parts of the day when it was open. */
function together(moments: Moment[]): Moment[][] {
  const runs: Moment[][] = [];
  for (const moment of moments) {
    const before = runs.at(-1)?.at(-1);
    if (before && moment.at.getTime() - before.at.getTime() <= LONGEST_WAIT) {
      runs.at(-1)!.push(moment);
    } else {
      runs.push([moment]);
    }
  }
  return runs;
}

function split(run: Moment[], keep: (moment: Moment) => boolean): Moment[][] {
  const parts: Moment[][] = [];
  let open = false;
  for (const moment of run) {
    if (!keep(moment)) {
      open = false;
    } else if (open) {
      parts.at(-1)!.push(moment);
    } else {
      parts.push([moment]);
      open = true;
    }
  }
  return parts;
}

/** Midnight, six, noon and six. */
function ticksBetween(from: number, to: number): Date[] {
  const at = new Date(from);
  at.setMinutes(0, 0, 0);
  at.setHours(Math.ceil((at.getHours() + 1) / 6) * 6);
  const ticks: Date[] = [];
  while (at.getTime() <= to) {
    ticks.push(new Date(at));
    at.setHours(at.getHours() + 6);
  }
  return ticks;
}

/** The same as a table, for whoever cannot see the drawing or wants the numbers. The newest goes first. */
function hoursOf(moments: Moment[]): Hour[] {
  const hours = new Map<number, Moment[]>();
  for (const moment of moments) {
    const hour = new Date(moment.at).setMinutes(0, 0, 0);
    hours.set(hour, [...(hours.get(hour) ?? []), moment]);
  }
  return [...hours]
    .map(([hour, inside]): Hour => {
      const answered = inside.filter(({ most }) => most !== undefined);
      return {
        at: new Date(hour),
        ...(answered.length && {
          half: answered.reduce((sum, { half }) => sum + half!, 0) / answered.length,
          most: Math.max(...answered.map(({ most }) => most!)),
        }),
        here: Math.max(...inside.map(({ here }) => here)),
        failures: inside.reduce((sum, { failures }) => sum + failures, 0),
      };
    })
    .reverse();
}

/** The one that is nearest to a place of the drawing. */
export const momentAt = (moments: readonly Moment[], x: number): Moment | undefined =>
  moments.reduce<Moment | undefined>(
    (best, it) => (!best || Math.abs(it.x - x) < Math.abs(best.x - x) ? it : best),
    undefined,
  );
