import { fetchBookInfo } from '../books';

const ISBN = '9780306406157';
const realFetch = global.fetch;
const json = (body) => ({ ok: true, status: 200, json: async () => body });
const openLibrary = (book) => json({ [`ISBN:${ISBN}`]: book });
const google = (volumeInfo) => json({ items: [{ volumeInfo }] });

// Aucune requête réelle : chaque test fournit les réponses des deux sources.
function mockSources({ ol, gb }) {
  global.fetch = jest.fn(async (url) => {
    const res = url.startsWith('https://openlibrary.org/') ? ol : gb;
    if (res instanceof Error) throw res;
    return res;
  });
}

afterEach(() => {
  global.fetch = realFetch;
});

test("s'arrête à Open Library si la couverture est trouvée, en https", async () => {
  mockSources({
    ol: openLibrary({
      title: 'T',
      authors: [{ name: 'X' }, {}],
      cover: { large: 'http://covers/l.jpg' },
    }),
  });
  await expect(fetchBookInfo(ISBN)).resolves.toMatchObject({
    title: 'T',
    authors: ['X'],
    coverUrl: 'https://covers/l.jpg',
    source: 'Open Library',
  });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('complète la couverture avec Google Books', async () => {
  mockSources({
    ol: openLibrary({ title: 'T' }),
    gb: google({ title: 'Autre', imageLinks: { thumbnail: 'http://g/t.jpg' } }),
  });
  await expect(fetchBookInfo(ISBN)).resolves.toMatchObject({
    title: 'T',
    coverUrl: 'https://g/t.jpg',
    source: 'Open Library',
  });
});

test('utilise Google Books si Open Library est en panne', async () => {
  mockSources({ ol: { ok: false, status: 503 }, gb: google({ title: 'G' }) });
  const book = await fetchBookInfo(ISBN);
  expect(book).toMatchObject({ title: 'G', source: 'Google Books' });
  expect(book.coverUrl).toContain(`covers.openlibrary.org/b/isbn/${ISBN}`);
});

test('retourne null si aucune source ne connaît le livre', async () => {
  mockSources({ ol: json({}), gb: json({ totalItems: 0 }) });
  await expect(fetchBookInfo(ISBN)).resolves.toBeNull();
});

test("lève une erreur si rien n'est trouvé et qu'une source est en panne", async () => {
  mockSources({ ol: new Error('hors ligne'), gb: json({}) });
  await expect(fetchBookInfo(ISBN)).rejects.toThrow('hors ligne');
});
