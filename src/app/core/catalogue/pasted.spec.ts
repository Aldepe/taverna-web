import {
  backgroundIn,
  featIn,
  magicItemIn,
  speciesIn,
  spellIn,
  subclassIn,
  withKeys,
} from './pasted';

const levels = (text: string) =>
  subclassIn(text).sheet.features.map(({ level, name }) => [level, name]);

describe('a subclass that somebody pastes', () => {
  it('is cut by the levels that the book says, although the column cuts the lines', () => {
    const { name, sheet } = subclassIn(`JURAMENTO DE LA MAREA
Quienes juran ante la marea suben y bajan con ella, y nunca se que-
dan quietos. Su palabra vuelve siempre a la orilla.

Nivel 3: Castigo de la marea
Cuando aciertas a una criatura con un arma, puedes gastar un uso de
Canalizar divinidad para empujarla 3 m. Esto no funciona en seco.
La criatura no puede volver a acercarse a ti en su siguiente turno.

Nivel 7: Aura de espuma
Tú y tus aliados a 3 m o menos de ti podéis respirar bajo el agua.

Nivel 15: Pleamar
Nadas tan rápido como andas.`);

    expect(name).toBe('Juramento de la marea');
    expect(sheet.text).toBe(
      'Quienes juran ante la marea suben y bajan con ella, y nunca se quedan quietos. Su palabra vuelve siempre a la orilla.',
    );
    expect(sheet.features.map(({ level, name }) => [level, name])).toEqual([
      [3, 'Castigo de la marea'],
      [7, 'Aura de espuma'],
      [15, 'Pleamar'],
    ]);
    expect(sheet.features[0].text).toBe(
      'Cuando aciertas a una criatura con un arma, puedes gastar un uso de Canalizar divinidad para empujarla 3 m. Esto no funciona en seco. La criatura no puede volver a acercarse a ti en su siguiente turno.',
    );
    expect(sheet.features[0].key).toBe('castigo-de-la-marea');
  });

  it('can say the level under the name, or in the text', () => {
    expect(
      levels(`Path of the Tide

Salt in the Blood
3rd-level Path of the Tide feature
You can hold your breath for an hour.

Undertow
At 6th level, you can pull a creature towards you.

Wreckage
Starting at 10th level, you break what you touch.`),
    ).toEqual([
      [3, 'Salt in the Blood'],
      [6, 'Undertow'],
      [10, 'Wreckage'],
    ]);
    expect(
      levels(`Senda de la marea

Sangre salada
Rasgo de nivel 3 de la Senda de la marea
Aguantas la respiración una hora.

Resaca
A partir del nivel 6, atraes a una criatura.`),
    ).toEqual([
      [3, 'Sangre salada'],
      [6, 'Resaca'],
    ]);
  });

  it('understands what is copied from a page, where each paragraph is a line', () => {
    const { sheet } = subclassIn(`## Colegio de las olas

Los bardos de este colegio aprenden a cantar mirando el mar, y casi nunca los oye nadie. Es lo que quieren, porque lo que cantan no es para la gente.

### Canción de mar (nivel 3)

Puedes elegir:

- Que la marea suba.
- Que la marea baje.

### Otra canción (nivel 6)

Lo mismo, dos veces.`);

    expect(sheet.features).toHaveLength(2);
    expect(sheet.features[0]).toMatchObject({
      ...{ level: 3, name: 'Canción de mar' },
      text: 'Puedes elegir:\n\n- Que la marea suba.\n- Que la marea baje.',
    });
  });

  it('keeps the small names that are inside of a feature', () => {
    const { sheet } = subclassIn(`Nivel 3: Formas del agua
Puedes tomar una de estas formas:

Niebla. Eres invisible en la lluvia.

Hielo. Nadie puede empujarte.`);

    expect(sheet.features[0].text).toBe(
      'Puedes tomar una de estas formas:\n\n**Niebla.** Eres invisible en la lluvia.\n\n**Hielo.** Nadie puede empujarte.',
    );
  });

  it('is only a text when there is nothing else in it', () => {
    expect(subclassIn('').sheet).toEqual({ text: '', features: [] });
    expect(subclassIn('Solo una frase, sin rasgos.').sheet).toEqual({
      ...{ text: 'Solo una frase, sin rasgos.', features: [] },
    });
  });
});

it('two features with the same name have different keys', () => {
  expect(
    withKeys([{ name: 'Marea' }, { name: 'Marea' }, { name: '¡!' }]).map(({ key }) => key),
  ).toEqual(['marea', 'marea-2', 'rasgo']);
});

it('a species has its size, its speed and its traits', () => {
  const { name, sheet } = speciesIn(`Gente del faro
Tipo de criatura: Humanoide
Tamaño: Mediano o Pequeño, tú eliges
Velocidad: 7,5 m

Ojos de lámpara. Tienes visión en la oscuridad hasta 18 m.

Pies mojados. Nadas tan rápido como andas. No te cansas al hacerlo.`);

  expect(name).toBe('Gente del faro');
  expect(sheet).toMatchObject({
    ...{ creatureType: 'Humanoide', speed: 7.5, sizes: ['MEDIUM', 'SMALL'] },
    features: [
      { name: 'Ojos de lámpara', level: 1, text: 'Tienes visión en la oscuridad hasta 18 m.' },
      { name: 'Pies mojados', text: 'Nadas tan rápido como andas. No te cansas al hacerlo.' },
    ],
  });
  expect(speciesIn('Tide Folk\nSize: Small\nSpeed: 30 feet').sheet).toMatchObject({
    ...{ speed: 9, sizes: ['SMALL'] },
  });
});

it('a background has its abilities, its skills and its feat', () => {
  const { name, feat, sheet } = backgroundIn(`Farero
Puntuaciones de característica: Constitución, Sabiduría, Carisma
Dote: Alerta (consulta el capítulo 5)
Competencias en habilidades: Percepción y Supervivencia
Competencia con herramientas: Herramientas de carpintero
Equipo: Elige A o B: (A) una lámpara y 20 po; o (B) 50 po

Pasaste años mirando el mar, y el mar te miró a ti.`);

  expect({ name, feat }).toEqual({ name: 'Farero', feat: 'Alerta' });
  expect(sheet).toMatchObject({
    abilities: ['CONSTITUTION', 'WISDOM', 'CHARISMA'],
    skills: ['PERCEPTION', 'SURVIVAL'],
    tools: 'Herramientas de carpintero',
    equipment: 'Elige A o B: (A) una lámpara y 20 po; o (B) 50 po',
    features: [{ name: 'Quién era', text: 'Pasaste años mirando el mar, y el mar te miró a ti.' }],
  });
});

it('a feat has its kind and what it asks for', () => {
  const { name, sheet } = featIn(`Lobo de mar
Dote general (requisito: nivel 4 o más, Constitución 13 o más)

Obtienes los siguientes beneficios:

Pie firme. No te caes en la cubierta de un barco.

Repetible. Puedes elegirla más de una vez.`);

  expect(name).toBe('Lobo de mar');
  expect(sheet).toEqual({
    ...{ category: 'GENERAL', requirements: 'nivel 4 o más, Constitución 13 o más' },
    repeatable: true,
    text: 'Obtienes los siguientes beneficios:\n\n**Pie firme.** No te caes en la cubierta de un barco.\n\n**Repetible.** Puedes elegirla más de una vez.',
  });
});

describe('a spell', () => {
  it('has all of its facts in Spanish', () => {
    const { name, sheet } = spellIn(`Llamar a la marea
Conjuración de nivel 3 (druida, hechicero)
Tiempo de lanzamiento: Acción o ritual
Alcance: 45 m
Componentes: V, S, M (una concha)
Duración: Concentración, hasta 1 minuto

El agua sube 1 m en un radio de 6 m.

Con un espacio de conjuro de nivel superior. El radio aumenta 1,5 m por nivel.`);

    expect(name).toBe('Llamar a la marea');
    expect(sheet).toEqual({
      ...{ level: 3, school: 'CONJURATION', classes: ['DRUID', 'SORCERER'] },
      ...{ castingTime: 'Acción o ritual', range: '45 m', components: 'V, S, M (una concha)' },
      ...{ duration: 'Concentración, hasta 1 minuto', concentration: true, ritual: true },
      text: 'El agua sube 1 m en un radio de 6 m.\n\n**Con un espacio de conjuro de nivel superior.** El radio aumenta 1,5 m por nivel.',
    });
  });

  it('is understood as the English books of both editions write it', () => {
    expect(
      spellIn(`Call the Tide
3rd-level conjuration (ritual)
Casting Time: 1 action
Range: 150 feet
Components: V, S
Duration: Instantaneous
The water rises.`).sheet,
    ).toMatchObject({
      ...{ level: 3, school: 'CONJURATION', ritual: true, castingTime: '1 action' },
      ...{ range: '150 feet', duration: 'Instantaneous', concentration: false },
      text: 'The water rises.',
    });
    expect(
      spellIn(`Spray
Evocation Cantrip (Druid, Wizard)
Casting Time: Action

It splashes.`).sheet,
    ).toMatchObject({ level: 0, school: 'EVOCATION', classes: ['DRUID', 'WIZARD'] });
  });
});

it('a magic item has its rarity and whether it needs attunement', () => {
  expect(
    magicItemIn(`Tridente de la resaca
Arma (tridente), muy rara (requiere sintonización con un druida)

Ganas +1 en las tiradas de ataque.`),
  ).toEqual({
    name: 'Tridente de la resaca',
    sheet: {
      ...{ category: 'WEAPON', only: 'tridente', rarity: 'VERY_RARE' },
      attunement: 'requiere sintonización con un druida',
      text: 'Ganas +1 en las tiradas de ataque.',
    },
  });
});
