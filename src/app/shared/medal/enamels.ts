import { Enamel } from '../../core/api/models';

/** What is behind the drawing of a medal. It is paint, so it does not change with the light. */
export const ENAMELS: Record<Enamel, string> = {
  BLACK: '#33303f',
  BLUE: '#1e3f90',
  BRASS: '#8f7429',
  BROWN: '#74512a',
  COPPER: '#a2552a',
  GOLD: '#a87a12',
  GREEN: '#2a663b',
  IRON: '#4a4a58',
  MOSS: '#42691f',
  OLIVE: '#5f6b1c',
  ORANGE: '#b4521a',
  PURPLE: '#5a2b74',
  RED: '#a01f18',
  SILVER: '#6c7684',
  SKY: '#2c6f9c',
  TEAL: '#1f7468',
  WHITE: '#7d93a3',
  WINE: '#7a1a4c',
};

/** How they are called, for whoever chooses one. */
export const ENAMEL_NAMES: Record<Enamel, string> = {
  BLACK: 'Negro',
  BLUE: 'Azul',
  BRASS: 'Oropel',
  BROWN: 'Pardo',
  COPPER: 'Cobre',
  GOLD: 'Oro',
  GREEN: 'Verde',
  IRON: 'Hierro',
  MOSS: 'Musgo',
  OLIVE: 'Oliva',
  ORANGE: 'Naranja',
  PURPLE: 'Morado',
  RED: 'Rojo',
  SILVER: 'Plata',
  SKY: 'Celeste',
  TEAL: 'Turquesa',
  WHITE: 'Escarcha',
  WINE: 'Vino',
};
