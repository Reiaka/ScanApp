import { addEntry, MAX_ENTRIES, removeEntry, setEntryBook } from '../history';

const A = { isbn13: 'A', isbn10: 'a' };
const B = { isbn13: 'B', isbn10: 'b' };

describe('addEntry', () => {
  test('ajoute le livre en tête', () => {
    const list = addEntry(addEntry([], A, null, 1), B, null, 2);
    expect(list.map((e) => e.isbn13)).toEqual(['B', 'A']);
  });

  test('remonte un livre déjà scanné, sans doublon, en gardant ses infos', () => {
    let list = addEntry([], A, { title: 'Connu' }, 1);
    list = addEntry(list, B, null, 2);
    list = addEntry(list, A, { title: 'Autre' }, 3);
    expect(list.map((e) => e.isbn13)).toEqual(['A', 'B']);
    expect(list[0]).toEqual({ ...A, scannedAt: 3, book: { title: 'Connu' } });
  });

  test("utilise les infos fournies si l'historique n'en a pas", () => {
    const list = addEntry(addEntry([], A, null, 1), A, { title: 'Stock' }, 2);
    expect(list[0].book).toEqual({ title: 'Stock' });
  });

  test('retire le plus ancien au-delà de la limite', () => {
    const full = Array.from({ length: MAX_ENTRIES }, (_, i) => ({ isbn13: `n${i}` }));
    const list = addEntry(full, A);
    expect(list).toHaveLength(MAX_ENTRIES);
    expect(list[0].isbn13).toBe('A');
    expect(list.at(-1).isbn13).toBe(`n${MAX_ENTRIES - 2}`);
  });
});

describe('setEntryBook', () => {
  const online = { title: 'En ligne' };
  const manual = { title: 'Manuel', manual: true };

  test('met à jour seulement le livre visé', () => {
    const list = [{ ...A, book: null }, { ...B, book: null }];
    expect(setEntryBook(list, 'A', online).map((e) => e.book)).toEqual([online, null]);
  });

  test("n'écrase une saisie manuelle qu'avec force", () => {
    const list = [{ ...A, book: manual }];
    expect(setEntryBook(list, 'A', online)[0].book).toBe(manual);
    expect(setEntryBook(list, 'A', online, true)[0].book).toBe(online);
  });
});

test('removeEntry retire le livre', () => {
  expect(removeEntry([A, B], 'A')).toEqual([B]);
});
