// Historique des livres scannés (fonctions pures ; la sauvegarde est faite par usePersistedList).
//
// Une entrée : { isbn13, isbn10, scannedAt (ms), book: { title, authors, coverUrl, ... } | null }

export const HISTORY_KEY = 'scanapp:history:v1';
export const MAX_ENTRIES = 500;

/**
 * Ajoute (ou remonte en tête) un livre. Un même ISBN n'apparaît qu'une fois.
 * book : infos déjà connues (ex. par le stock), utilisées si l'historique n'en a pas.
 */
export function addEntry(list, { isbn13, isbn10 }, book = null, now = Date.now()) {
  const existing = list.find((e) => e.isbn13 === isbn13);
  const entry = { isbn13, isbn10, scannedAt: now, book: existing?.book ?? book };
  return [entry, ...list.filter((e) => e.isbn13 !== isbn13)].slice(0, MAX_ENTRIES);
}

/**
 * Enregistre les infos du livre. Une saisie manuelle n'est jamais écrasée
 * par une recherche en ligne, sauf avec force = true.
 */
export function setEntryBook(list, isbn13, book, force = false) {
  return list.map((e) =>
    e.isbn13 === isbn13 && (force || !e.book?.manual) ? { ...e, book } : e
  );
}

export function removeEntry(list, isbn13) {
  return list.filter((e) => e.isbn13 !== isbn13);
}
