import {
  adjustQuantity,
  getQuantity,
  MAX_QUANTITY,
  removeItem,
  searchStock,
  setItemBook,
  setQuantity,
  sortByTitle,
  toCsv,
  totalUnits,
} from '../inventory';

const A = { isbn13: 'A', isbn10: 'a' };
const B = { isbn13: 'B', isbn10: 'b' };
const item = (isbn13, title, extra = {}) => ({
  isbn13,
  isbn10: null,
  quantity: 1,
  book: title ? { title, authors: [] } : null,
  updatedAt: 0,
  ...extra,
});

describe('quantités', () => {
  test("vaut 0 pour un livre absent du stock", () => {
    expect(getQuantity([], 'A')).toBe(0);
  });

  test('crée le livre puis le met à jour sans doublon', () => {
    let list = setQuantity([], A, 3, { title: 'T' }, 1);
    expect(list).toEqual([{ ...A, quantity: 3, book: { title: 'T' }, updatedAt: 1 }]);
    list = setQuantity(list, A, 5, { title: 'Autre' }, 2);
    expect(list).toEqual([{ ...A, quantity: 5, book: { title: 'T' }, updatedAt: 2 }]);
  });

  test.each([
    [-4, 0],
    [2.6, 3],
    [NaN, 0],
    [MAX_QUANTITY + 1, MAX_QUANTITY],
  ])('borne %p à %p', (input, expected) => {
    expect(getQuantity(setQuantity([], A, input), 'A')).toBe(expected);
  });

  test('ajoute et retire des exemplaires, jamais en dessous de 0', () => {
    let list = adjustQuantity([], A, 2);
    list = adjustQuantity(list, A, 1);
    expect(getQuantity(list, 'A')).toBe(3);
    expect(getQuantity(adjustQuantity(list, A, -10), 'A')).toBe(0);
  });

  test('totalUnits additionne les exemplaires', () => {
    expect(totalUnits([])).toBe(0);
    expect(totalUnits(setQuantity(setQuantity([], A, 2), B, 3))).toBe(5);
  });
});

describe('setItemBook', () => {
  const online = { title: 'En ligne' };
  const manual = { title: 'Manuel', manual: true };

  test("n'ajoute pas un livre absent du stock", () => {
    expect(setItemBook([], 'A', online)).toEqual([]);
  });

  test("n'écrase une saisie manuelle qu'avec force", () => {
    const list = setQuantity([], A, 1, manual);
    expect(setItemBook(list, 'A', online)[0].book).toBe(manual);
    expect(setItemBook(list, 'A', online, true)[0].book).toBe(online);
  });
});

test('removeItem retire le livre', () => {
  expect(removeItem([A, B], 'A')).toEqual([B]);
});

test('sortByTitle ignore accents et majuscules, sans titre à la fin, sans modifier la liste', () => {
  const list = [item('4'), item('1', 'Zola'), item('3'), item('2', 'été'), item('5', 'Fable')];
  const before = [...list];
  expect(sortByTitle(list).map((i) => i.isbn13)).toEqual(['2', '5', '1', '3', '4']);
  expect(list).toEqual(before);
});

describe('searchStock', () => {
  const list = [
    item('9782070612758', 'Le Petit Prince', {
      book: { title: 'Le Petit Prince', authors: ['Antoine de Saint-Exupéry'] },
    }),
    item('9780306406157', 'Été'),
    item('9791032305690'),
  ];
  const find = (q) => searchStock(list, q).map((i) => i.isbn13);

  test('retourne tout si la recherche est vide', () => {
    expect(searchStock(list, '  ')).toBe(list);
  });

  test.each([
    ['titre', 'PETIT', '9782070612758'],
    ['auteur sans accent', 'exupery', '9782070612758'],
    ['titre accentué', 'ete', '9780306406157'],
    ['ISBN partiel', '97910', '9791032305690'],
  ])('trouve par %s', (_label, query, expected) => {
    expect(find(query)).toEqual([expected]);
  });

  test('aucun résultat', () => {
    expect(find('introuvable')).toEqual([]);
  });
});

describe('toCsv', () => {
  const HEADER = 'ISBN-13;ISBN-10;Titre;Auteurs;Quantité;Mis à jour';

  test("stock vide : seulement l'en-tête", () => {
    expect(toCsv([])).toBe(HEADER);
  });

  test('échappe les caractères spéciaux et formate la date locale', () => {
    const updatedAt = new Date(2026, 0, 5, 9, 7).getTime();
    const list = [
      { ...A, quantity: 2, updatedAt, book: { title: 'Un "grand"; livre', authors: ['X', 'Y'] } },
      { isbn13: 'B', isbn10: null, quantity: 0, updatedAt, book: null },
    ];
    expect(toCsv(list).split('\n')).toEqual([
      HEADER,
      'A;a;"Un ""grand""; livre";X, Y;2;2026-01-05 09:07',
      'B;;;;0;2026-01-05 09:07',
    ]);
  });
});
