// Historique des livres scannés, conservé sur le téléphone (AsyncStorage).
//
// Une entrée : { isbn13, isbn10, scannedAt (ms), book: { title, authors, coverUrl, ... } | null }

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'scanapp:history:v1';
export const MAX_ENTRIES = 500;

// ---- Fonctions pures (sans stockage) ----

/** Ajoute (ou remonte en tête) un livre. Un même ISBN n'apparaît qu'une fois. */
export function addEntry(list, { isbn13, isbn10 }, now = Date.now()) {
  const existing = list.find((e) => e.isbn13 === isbn13);
  const entry = { isbn13, isbn10, scannedAt: now, book: existing?.book ?? null };
  return [entry, ...list.filter((e) => e.isbn13 !== isbn13)].slice(0, MAX_ENTRIES);
}

/** Enregistre les infos du livre trouvées en ligne. */
export function setEntryBook(list, isbn13, book) {
  return list.map((e) => (e.isbn13 === isbn13 ? { ...e, book } : e));
}

export function removeEntry(list, isbn13) {
  return list.filter((e) => e.isbn13 !== isbn13);
}

// ---- Stockage ----

export async function loadHistory() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveHistory(list) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Stockage plein ou indisponible : l'historique reste en mémoire.
  }
}
