// Recherche des informations d'un livre à partir de son ISBN.
// 1. Open Library (gratuit, sans clé)
// 2. Google Books en secours (gratuit, sans clé) : meilleure couverture des livres français.

const TIMEOUT_MS = 8000;

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    // Une erreur du serveur (quota, panne) ne veut pas dire que le livre est introuvable.
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const toHttps = (url) => (url ? url.replace(/^http:\/\//, 'https://') : null);

async function fromOpenLibrary(isbn) {
  const key = `ISBN:${isbn}`;
  const data = await getJson(
    `https://openlibrary.org/api/books?bibkeys=${key}&format=json&jscmd=data`
  );
  const book = data?.[key];
  if (!book?.title) return null;

  return {
    title: book.title,
    subtitle: book.subtitle ?? null,
    authors: (book.authors ?? []).map((a) => a.name).filter(Boolean),
    publisher: book.publishers?.[0]?.name ?? null,
    publishedDate: book.publish_date ?? null,
    coverUrl: toHttps(book.cover?.large ?? book.cover?.medium ?? null),
    source: 'Open Library',
  };
}

async function fromGoogleBooks(isbn) {
  const data = await getJson(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`
  );
  const info = data?.items?.[0]?.volumeInfo;
  if (!info?.title) return null;

  const cover = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
  return {
    title: info.title,
    subtitle: info.subtitle ?? null,
    authors: info.authors ?? [],
    publisher: info.publisher ?? null,
    publishedDate: info.publishedDate ?? null,
    coverUrl: toHttps(cover ?? null),
    source: 'Google Books',
  };
}

/**
 * Retourne { title, subtitle, authors[], publisher, publishedDate, coverUrl, source }
 * ou null si le livre est introuvable. Lève une erreur si rien n'a été trouvé et
 * qu'au moins une source n'a pas pu répondre (réseau ou erreur du serveur).
 */
export async function fetchBookInfo(isbn13) {
  let networkError = null;
  let found = null;

  for (const source of [fromOpenLibrary, fromGoogleBooks]) {
    try {
      const book = await source(isbn13);
      if (book) {
        if (!found) found = book;
        else if (!found.coverUrl && book.coverUrl) found.coverUrl = book.coverUrl;
        // Si on a tout (y compris la couverture), inutile d'interroger la suite.
        if (found.coverUrl) return found;
      }
    } catch (e) {
      networkError = e;
    }
  }

  if (found) {
    // Dernier recours pour la couverture : l'API d'images d'Open Library.
    found.coverUrl ??= `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`;
    return found;
  }
  if (networkError) throw networkError;
  return null;
}
