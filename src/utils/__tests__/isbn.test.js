import { isbn10To13, isbn13To10, isValidIsbn10, isValidIsbn13, parseIsbn } from '../isbn';

describe('isValidIsbn13', () => {
  test.each(['9780306406157', '9782070612758', '9791032305690'])('accepte %s', (code) => {
    expect(isValidIsbn13(code)).toBe(true);
  });

  test.each([
    ['clé de contrôle fausse', '9780306406158'],
    ['EAN-13 valide mais pas un livre', '4006381333931'],
    ['trop court', '978030640615'],
    ['vide', ''],
  ])('refuse : %s', (_label, code) => {
    expect(isValidIsbn13(code)).toBe(false);
  });
});

describe('isValidIsbn10', () => {
  test.each(['0306406152', '080442957X'])('accepte %s', (code) => {
    expect(isValidIsbn10(code)).toBe(true);
  });

  test.each(['0306406153', '0804429570', '08044X9570'])('refuse %s', (code) => {
    expect(isValidIsbn10(code)).toBe(false);
  });
});

describe('conversions', () => {
  test.each([
    ['9780306406157', '0306406152'],
    ['9780804429573', '080442957X'],
  ])('%s <-> %s', (isbn13, isbn10) => {
    expect(isbn13To10(isbn13)).toBe(isbn10);
    expect(isbn10To13(isbn10)).toBe(isbn13);
  });

  test("un ISBN en 979 n'a pas d'équivalent ISBN-10", () => {
    expect(isbn13To10('9791032305690')).toBeNull();
  });
});

describe('parseIsbn', () => {
  const expected = { isbn13: '9780306406157', isbn10: '0306406152' };

  test.each(['9780306406157', '978-0-306-40615-7', ' 0-306-40615-2 '])('lit "%s"', (raw) => {
    expect(parseIsbn(raw)).toEqual(expected);
  });

  test('accepte un x minuscule', () => {
    expect(parseIsbn('0-8044-2957-x')).toEqual({ isbn13: '9780804429573', isbn10: '080442957X' });
  });

  test('isbn10 vaut null en 979', () => {
    expect(parseIsbn('9791032305690')).toEqual({ isbn13: '9791032305690', isbn10: null });
  });

  test.each([null, undefined, '', 'bonjour', '4006381333931'])('retourne null pour %p', (raw) => {
    expect(parseIsbn(raw)).toBeNull();
  });
});
