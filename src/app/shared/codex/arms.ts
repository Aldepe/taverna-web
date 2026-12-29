import { pick } from './pick';

const COLOURS = ['#a01f18', '#1b3a93', '#2a663b', '#5a2b74', '#1f1a14'];
const METALS = ['#e8bb4c', '#fff8e2'];

/** How the metal divides the shield, which is 88 wide and 108 high. The names are the ones of heraldry. */
const DIVISIONS = {
  pale: 'M4 0H44V108H4Z',
  bend: 'M0 74L72 -8H104L0 108Z',
  chevron: 'M44 34L92 82V108L44 62L-4 108V82Z',
  fess: 'M0 30H88V64H0Z',
  quarterly: 'M0 0H44V50H0ZM44 50H88V108H44Z',
  saltire: 'M-6 6L10 -8L44 34L78 -8L94 6L58 50L94 94L78 108L44 66L10 108L-6 94L30 50Z',
  cross: 'M34 0H54V36H88V58H54V108H34V58H0V36H34Z',
  pile: 'M0 0H88L44 104Z',
};

const SHAPES = Object.values(DIVISIONS);

export interface Arms {
  colour: string;
  metal: string;
  shape: string;
}

/** The coat of arms of somebody. It comes out of their identifier, so everybody sees the same one. */
export const armsOf = (seed: string): Arms => ({
  colour: COLOURS[pick(`colour ${seed}`, COLOURS.length)],
  metal: METALS[pick(`metal ${seed}`, METALS.length)],
  shape: SHAPES[pick(`shape ${seed}`, SHAPES.length)],
});
