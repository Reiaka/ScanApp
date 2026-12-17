import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Liste d'objets (avec un champ isbn13) conservée sur le téléphone.
 * S'utilise comme useState : const [list, setList] = usePersistedList('clé').
 */
export function usePersistedList(key) {
  const [list, setList] = useState([]);
  // Tant que la lecture n'a pas réussi, on n'écrit rien (évite d'écraser les données).
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;

    AsyncStorage.getItem(key)
      .then((raw) => {
        let stored = [];
        try {
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) stored = parsed;
        } catch {
          // Données illisibles : on repart d'une liste vide.
        }
        if (cancelled) return;
        loaded.current = true;
        // Garde ce qui a été modifié pendant le chargement.
        setList((current) => [
          ...current,
          ...stored.filter((s) => !current.some((c) => c.isbn13 === s.isbn13)),
        ]);
      })
      .catch(() => {
        // Stockage indisponible : la liste reste en mémoire pour cette session.
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    if (loaded.current) {
      AsyncStorage.setItem(key, JSON.stringify(list)).catch(() => {});
    }
  }, [key, list]);

  return [list, setList];
}
