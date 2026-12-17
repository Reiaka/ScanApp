import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Liste d'objets (avec un champ isbn13) conservée sur le téléphone.
 * S'utilise comme useState : const [list, setList, ready] = usePersistedList('clé').
 *
 * Ne pas modifier la liste tant que ready est faux : la modification serait calculée
 * sur une liste vide, puis remplacée par les données lues.
 */
export function usePersistedList(key) {
  const [list, setList] = useState([]);
  // Tant que la lecture n'a pas réussi, on n'écrit rien (évite d'écraser les données).
  const loaded = useRef(false);
  // Lecture terminée, réussie ou non.
  const [ready, setReady] = useState(false);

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
        setList(stored);
        setReady(true);
      })
      .catch(() => {
        // Stockage indisponible : la liste reste en mémoire pour cette session.
        if (!cancelled) setReady(true);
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

  return [list, setList, ready];
}
