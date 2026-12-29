import { Condition } from '../../../core/api/models';

/** What is known of a state: its name, what it does, and the seal that it leaves on whoever suffers it. */
export interface About {
  name: string;
  /** Only a reminder, in our own words. The rules are in the book. */
  what: string;
  /** The colour of its wax. */
  colour: string;
  /** Lines on a square of 24. */
  drawing: string;
}

/** The ones of the rules of 2024, by the name that they have in Spanish. */
export const CONDITIONS: Readonly<Record<Condition, About>> = {
  GRAPPLED: {
    name: 'Agarrado',
    what: 'Velocidad 0. Ataca con desventaja a cualquiera que no sea quien le agarra, que puede llevárselo a rastras.',
    colour: '#8a4b1f',
    drawing:
      'M8 13V6.5a1.5 1.5 0 0 1 3 0V11V5a1.5 1.5 0 0 1 3 0v6V6.5a1.5 1.5 0 0 1 3 0V14c0 4.3-2.2 7-5.5 7-3 0-4.6-1.8-6-4.3l-2-3.6c-.6-1.2 1-2.4 2-1.4L8 14',
  },
  RESTRAINED: {
    name: 'Apresado',
    what: 'Velocidad 0. Ataca con desventaja y le atacan con ventaja. Desventaja en las salvaciones de Destreza.',
    colour: '#1f45b0',
    drawing:
      'M9 15l6-6M10.5 6.5l2.2-2.2a4 4 0 0 1 5.7 5.7l-2.2 2.2M13.5 17.5l-2.2 2.2a4 4 0 0 1-5.7-5.7l2.2-2.2',
  },
  FRIGHTENED: {
    name: 'Asustado',
    what: 'Mientras vea lo que teme, desventaja en los ataques y en las pruebas de característica. No se acerca a ello por su voluntad.',
    colour: '#5a2b74',
    drawing:
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 8.5v2M15.5 8.5v2M12 13.5a2.2 2.5 0 1 0 0 5 2.2 2.5 0 0 0 0-5z',
  },
  STUNNED: {
    name: 'Aturdido',
    what: 'Incapacitado. Falla las salvaciones de Fuerza y Destreza, y le atacan con ventaja.',
    colour: '#c47a12',
    drawing: 'M12 12a1.6 1.6 0 1 1 1.6 1.7A3.8 3.8 0 1 1 15.5 7 6.4 6.4 0 1 1 6 15.5',
  },
  EXHAUSTION: {
    name: 'Cansancio',
    what: 'Por cada nivel, −2 en sus tiradas de d20 y 1,5 m menos de velocidad. Con seis niveles, muere.',
    colour: '#7a6a3a',
    drawing: 'M6 3h12M6 21h12M7.5 3c0 5 9 6 9 9s-9 4-9 9M16.5 3c0 5-9 6-9 9s9 4 9 9M10 18.5h4',
  },
  BLINDED: {
    name: 'Cegado',
    what: 'No ve, y falla lo que dependa de la vista. Ataca con desventaja y le atacan con ventaja.',
    colour: '#2b2620',
    drawing:
      'M3 12c2.6-4.3 5.6-6.5 9-6.5s6.4 2.2 9 6.5c-2.6 4.3-5.6 6.5-9 6.5S5.6 16.3 3 12zM4.5 20.5l15-17',
  },
  PRONE: {
    name: 'Derribado',
    what: 'Se arrastra, o gasta la mitad de su velocidad en levantarse. Ataca con desventaja. A 1,5 m le atacan con ventaja, y desde más lejos con desventaja.',
    colour: '#a0522d',
    drawing: 'M12 3v11.5M7 10l5 5 5-5M4 20.5h16',
  },
  DEAFENED: {
    name: 'Ensordecido',
    what: 'No oye, y falla lo que dependa del oído.',
    colour: '#6d5a3c',
    drawing:
      'M7 10.5a5 5 0 0 1 10 0c0 3.7-4 4.3-4 7.8a2.6 2.6 0 0 1-4.7 1.5M10 10.5a2 2 0 0 1 4 0M4 20.5l16-17',
  },
  POISONED: {
    name: 'Envenenado',
    what: 'Desventaja en los ataques y en las pruebas de característica.',
    colour: '#2a7a3c',
    drawing: 'M12 3c4 5 6 8.2 6 11a6 6 0 0 1-12 0c0-2.8 2-6 6-11zM9 14.5a3 3 0 0 0 3 3',
  },
  CHARMED: {
    name: 'Hechizado',
    what: 'No puede hacer daño a quien le ha hechizado, que tiene ventaja para tratar con él.',
    colour: '#b0417c',
    drawing:
      'M12 20C5.5 15.2 3 11.9 3 8.6A4.5 4.5 0 0 1 12 7.3a4.5 4.5 0 0 1 9 1.3c0 3.3-2.5 6.6-9 11.4z',
  },
  INCAPACITATED: {
    name: 'Incapacitado',
    what: 'Sin acciones, acciones adicionales ni reacciones. No habla y pierde la concentración.',
    colour: '#66625a',
    drawing: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6 6l12 12',
  },
  UNCONSCIOUS: {
    name: 'Inconsciente',
    what: 'Derribado, incapacitado y con velocidad 0. Suelta lo que lleva. Falla las salvaciones de Fuerza y Destreza. Le atacan con ventaja, y a 1,5 m cada acierto es un crítico.',
    colour: '#132c78',
    drawing: 'M4 10h6.5L4 18.5h6.5M13 4.5h6L13 12h6',
  },
  INVISIBLE: {
    name: 'Invisible',
    what: 'Ataca con ventaja y le atacan con desventaja. No le afecta lo que necesite verle.',
    colour: '#4a7d96',
    drawing: 'M6 20.5V11a6 6 0 0 1 12 0v9.5l-3-2-3 2-3-2zM10 11h.01M14 11h.01',
  },
  PARALYZED: {
    name: 'Paralizado',
    what: 'Incapacitado y con velocidad 0. Falla las salvaciones de Fuerza y Destreza. Le atacan con ventaja, y a 1,5 m cada acierto es un crítico.',
    colour: '#b98318',
    drawing: 'M13 2.5L5 13.5h6L10 21.5l9-12h-6.5z',
  },
  PETRIFIED: {
    name: 'Petrificado',
    what: 'Es de piedra. Incapacitado y con velocidad 0. Falla las salvaciones de Fuerza y Destreza y le atacan con ventaja, pero resiste cualquier daño.',
    colour: '#77736a',
    drawing: 'M8 4h8l5 7-3 9H6l-3-9zM12.5 4L10 9.5l4.5 3L12 20',
  },
};

/** In the order of the book. */
export const ALL_CONDITIONS = Object.keys(CONDITIONS) as Condition[];

/** The only one with levels. */
export const MOST_TIRED = 6;
