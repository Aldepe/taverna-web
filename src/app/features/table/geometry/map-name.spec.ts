import { guess } from './map-name';

describe('the name of the file of a map', () => {
  it('can say how many squares it has', () => {
    expect(guess('the_old-lighthouse [30x20].webp', 4200, 2800)).toEqual({
      ...{ name: 'The old lighthouse', columns: 30 },
    });
    expect(guess('Cueva 24×15 (noche).jpg', 2400, 1500)).toEqual({
      ...{ name: 'Cueva (noche)', columns: 24 },
    });
  });

  it('is not believed when the image has another shape', () => {
    expect(guess('foto 1920x1080 del bosque.png', 3000, 3000)).toEqual({
      ...{ name: 'Foto 1920x1080 del bosque', columns: 30 },
    });
  });

  it('is enough with the size of the image when it says nothing', () => {
    expect(guess('bosque.png', 4200, 2800).columns).toBe(30);
    expect(guess('bosque.png', 2800, 2100).columns).toBe(20);
    expect(guess('bosque.png', 1234, 777).columns).toBe(12);
  });
});
