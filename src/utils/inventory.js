// Gestion du stock (fonctions pures ; la sauvegarde est faite par usePersistedList).
//
// Un article : { isbn13, isbn10, quantity, book: {...} | null, updatedAt (ms) }

export const STOCK_KEY = 'scanapp:stock:v1';
export const MAX_QUANTITY = 99999;

const clamp = (n) => Math.min(MAX_QUANTITY, Math.max(0, Math.round(n) || 0));

export function getQuantity(list, isbn13) {
  return list.find((i) => i.isbn13 === isbn13)?.quantity ?? 0;
}

/** Fixe la quantité d'un livre (créé s'il n'est pas encore en stock). */
export function setQuantity(list, { isbn13, isbn10 }, quantity, book = null, now = Date.now()) {
  const existing = list.find((i) => i.isbn13 === isbn13);
  const item = {
    isbn13,
    isbn10: existing?.isbn10 ?? isbn10 ?? null,
    quantity: clamp(quantity),
    book: existing?.book ?? book ?? null,
    updatedAt: now,
  };
  return [item, ...list.filter((i) => i.isbn13 !== isbn13)];
}

/** Ajoute (delta > 0) ou retire (delta < 0) des exemplaires. Jamais en dessous de 0. */
export function adjustQuantity(list, isbn, delta, book = null, now = Date.now()) {
  return setQuantity(list, isbn, getQuantity(list, isbn.isbn13) + delta, book, now);
}

/**
 * Enregistre les infos du livre, seulement s'il est déjà en stock.
 * Une saisie manuelle n'est jamais écrasée par une recherche en ligne, sauf avec force = true.
 */
export function setItemBook(list, isbn13, book, force = false) {
  return list.map((i) =>
    i.isbn13 === isbn13 && (force || !i.book?.manual) ? { ...i, book } : i
  );
}

export function removeItem(list, isbn13) {
  return list.filter((i) => i.isbn13 !== isbn13);
}

export function totalUnits(list) {
  return list.reduce((sum, i) => sum + i.quantity, 0);
}

const titleOf = (i) => i.book?.title ?? '';

/** Tri alphabétique par titre (livres sans titre à la fin, par ISBN). */
export function sortByTitle(list) {
  return [...list].sort((a, b) => {
    const ta = titleOf(a);
    const tb = titleOf(b);
    if (!ta !== !tb) return ta ? -1 : 1;
    return ta.localeCompare(tb, 'fr', { sensitivity: 'base' }) || a.isbn13.localeCompare(b.isbn13);
  });
}

/** Filtre par titre, auteur ou ISBN (sans tenir compte des accents ni des majuscules). */
export function searchStock(list, query) {
  const norm = (s) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  const q = norm(query).trim();
  if (!q) return list;
  return list.filter((i) =>
    [i.isbn13, i.isbn10, i.book?.title, ...(i.book?.authors ?? [])].some((v) =>
      norm(v).includes(q)
    )
  );
}

// "AAAA-MM-JJ HH:MM" à l'heure du téléphone.
function formatLocal(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Export CSV (séparateur ";" pour Excel en français). */
export function toCsv(list) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['ISBN-13', 'ISBN-10', 'Titre', 'Auteurs', 'Quantité', 'Mis à jour'];
  const rows = sortByTitle(list).map((i) => [
    i.isbn13,
    i.isbn10,
    i.book?.title,
    (i.book?.authors ?? []).join(', '),
    i.quantity,
    formatLocal(i.updatedAt),
  ]);
  return [header, ...rows].map((r) => r.map(esc).join(';')).join('\n');
}
