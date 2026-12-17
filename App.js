import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { parseIsbn } from './isbn';
import { fetchBookInfo } from './books';
import {
  addEntry,
  loadHistory,
  removeEntry,
  saveHistory,
  setEntryBook,
} from './history';
import HistoryScreen from './HistoryScreen';
import ManualEntryModal from './ManualEntryModal';

export default function App() {
  return (
    <SafeAreaProvider>
      <ScannerApp />
    </SafeAreaProvider>
  );
}

function ScannerApp() {
  // Marges du notch / barre d'état (haut) et de la barre de navigation (bas).
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState(null); // { isbn13, isbn10 }
  const [hint, setHint] = useState(null);
  const [torch, setTorch] = useState(false);
  // { status: 'loading' | 'found' | 'notfound' | 'error', book? }
  const [lookup, setLookup] = useState(null);

  // onBarcodeScanned se déclenche plusieurs fois par seconde :
  // ce verrou évite de traiter plusieurs fois le même livre.
  const locked = useRef(false);
  const lastRejected = useRef(null);
  // Ignore la réponse d'une recherche devenue obsolète (nouveau scan entre-temps).
  const requestId = useRef(0);

  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const historyLoaded = useRef(false);

  // Chargement de l'historique au démarrage
  useEffect(() => {
    loadHistory().then((stored) => {
      historyLoaded.current = true;
      // Garde un éventuel scan fait pendant le chargement.
      setHistory((current) => [
        ...current,
        ...stored.filter((s) => !current.some((c) => c.isbn13 === s.isbn13)),
      ]);
    });
  }, []);

  // Sauvegarde à chaque modification
  useEffect(() => {
    if (historyLoaded.current) saveHistory(history);
  }, [history]);

  const loadBook = async (isbn13) => {
    const id = ++requestId.current;
    setLookup({ status: 'loading' });
    try {
      const book = await fetchBookInfo(isbn13);
      // Le livre est enregistré dans l'historique même si l'écran a changé.
      if (book) setHistory((h) => setEntryBook(h, isbn13, book));
      if (id !== requestId.current) return;
      setLookup(book ? { status: 'found', book } : { status: 'notfound' });
    } catch {
      if (id !== requestId.current) return;
      setLookup({ status: 'error' });
    }
  };

  // Affiche un ISBN valide (scanné ou saisi) : fiche, historique, recherche du livre.
  const showIsbn = (isbn) => {
    locked.current = true;
    setHint(null);
    setResult(isbn);
    setHistory((h) => addEntry(h, isbn));
    loadBook(isbn.isbn13);
  };

  const submitManual = (isbn) => {
    setShowManual(false);
    showIsbn(isbn);
  };

  const handleScan = ({ data }) => {
    if (locked.current) return;

    const isbn = parseIsbn(data);
    if (isbn) {
      showIsbn(isbn);
      return;
    }

    if (lastRejected.current !== data) {
      lastRejected.current = data;
      setHint(`Code ${data} : ce n'est pas un ISBN de livre`);
    }
  };

  const scanAgain = () => {
    requestId.current++;
    setLookup(null);
    setResult(null);
    setHint(null);
    lastRejected.current = null;
    locked.current = false;
  };

  // Ouvre un livre de l'historique dans la carte de résultat.
  const openFromHistory = (entry) => {
    requestId.current++;
    locked.current = true;
    setHint(null);
    setResult({ isbn13: entry.isbn13, isbn10: entry.isbn10 });
    setShowHistory(false);
    if (entry.book) {
      setLookup({ status: 'found', book: entry.book });
    } else {
      loadBook(entry.isbn13); // pas trouvé ou hors ligne au moment du scan
    }
  };

  if (showHistory) {
    return (
      <>
        <StatusBar style="dark" />
        <HistoryScreen
          history={history}
          onClose={() => setShowHistory(false)}
          onOpen={openFromHistory}
          onDelete={(isbn13) => setHistory((h) => removeEntry(h, isbn13))}
          onClear={() => setHistory([])}
        />
      </>
    );
  }

  // Permissions pas encore chargées
  if (!permission) {
    return <View style={styles.center} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <Text style={styles.title}>Accès à la caméra</Text>
        <Text style={styles.text}>
          L'application a besoin de la caméra pour lire le code-barres des livres.
        </Text>
        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Autoriser la caméra</Text>
        </Pressable>
        {!!history.length && (
          <Pressable style={styles.secondary} onPress={() => setShowHistory(true)}>
            <Text style={styles.secondaryText}>Voir l'historique ({history.length})</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['ean13'] }}
        onBarcodeScanned={result || showManual ? undefined : handleScan}
      />

      {/* Cadre de visée (masqué quand la fiche du livre est affichée) */}
      {!result && (
        <View
          style={[
            styles.overlay,
            { paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}
          pointerEvents="none"
        >
          <Text style={styles.overlayText}>
            Visez le code-barres au dos du livre
          </Text>
          <View style={styles.frame} />
          {hint && <Text style={styles.hint}>{hint}</Text>}
        </View>
      )}

      {/* Barre du haut, sous le notch / la barre d'état */}
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <Pressable style={styles.pill} onPress={() => setShowHistory(true)} hitSlop={8}>
          <Text style={styles.pillText}>Historique ({history.length})</Text>
        </Pressable>
        <Pressable style={styles.pill} onPress={() => setTorch((t) => !t)} hitSlop={8}>
          <Text style={styles.pillText}>{torch ? 'Lampe ON' : 'Lampe OFF'}</Text>
        </Pressable>
      </View>

      {/* Saisie manuelle, en bas de l'écran caméra */}
      {!result && (
        <View style={[styles.bottomBar, { bottom: insets.bottom + 24 }]}>
          <Pressable style={styles.manualBtn} onPress={() => setShowManual(true)}>
            <Text style={styles.manualBtnText}>Saisir un ISBN manuellement</Text>
          </Pressable>
        </View>
      )}

      <ManualEntryModal
        visible={showManual}
        onClose={() => setShowManual(false)}
        onSubmit={submitManual}
      />

      {result && (
        <View style={[styles.card, { bottom: insets.bottom + 16 }]}>
          <BookDetails lookup={lookup} onRetry={() => loadBook(result.isbn13)} />

          <View style={styles.isbnRow}>
            <View>
              <Text style={styles.cardLabel}>ISBN-13</Text>
              <Text style={styles.isbn} selectable>
                {result.isbn13}
              </Text>
            </View>
            <View>
              <Text style={styles.cardLabel}>ISBN-10</Text>
              <Text style={styles.isbn} selectable>
                {result.isbn10 ?? '—'}
              </Text>
            </View>
          </View>

          <Pressable style={styles.button} onPress={scanAgain}>
            <Text style={styles.buttonText}>Scanner un autre livre</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function BookDetails({ lookup, onRetry }) {
  const [coverFailed, setCoverFailed] = useState(false);

  if (!lookup || lookup.status === 'loading') {
    return (
      <View style={styles.status}>
        <ActivityIndicator />
        <Text style={styles.statusText}>Recherche du livre…</Text>
      </View>
    );
  }

  if (lookup.status === 'error') {
    return (
      <View style={styles.status}>
        <Text style={styles.statusText}>Pas de connexion pour chercher le livre.</Text>
        <Pressable onPress={onRetry}>
          <Text style={styles.link}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  if (lookup.status === 'notfound') {
    return (
      <View style={styles.status}>
        <Text style={styles.statusText}>Livre introuvable dans les bases en ligne.</Text>
      </View>
    );
  }

  const { book } = lookup;
  const details = [book.publisher, book.publishedDate].filter(Boolean).join(' · ');

  return (
    <View style={styles.book}>
      {book.coverUrl && !coverFailed ? (
        <Image
          source={{ uri: book.coverUrl }}
          style={styles.cover}
          resizeMode="cover"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <View style={[styles.cover, styles.coverPlaceholder]}>
          <Text style={styles.coverPlaceholderText}>Pas de couverture</Text>
        </View>
      )}
      <View style={styles.bookText}>
        <Text style={styles.bookTitle} numberOfLines={3}>
          {book.title}
        </Text>
        {book.subtitle && (
          <Text style={styles.bookSubtitle} numberOfLines={2}>
            {book.subtitle}
          </Text>
        )}
        <Text style={styles.bookAuthors} numberOfLines={2}>
          {book.authors.length ? book.authors.join(', ') : 'Auteur inconnu'}
        </Text>
        {!!details && <Text style={styles.bookDetails}>{details}</Text>}
        <Text style={styles.bookSource}>Source : {book.source}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  statusText: { color: '#444', fontSize: 15 },
  link: { color: '#2563eb', fontSize: 15, fontWeight: '600' },
  book: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  cover: { width: 80, height: 120, borderRadius: 6, backgroundColor: '#e5e7eb' },
  coverPlaceholder: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  coverPlaceholderText: { color: '#888', fontSize: 11, textAlign: 'center' },
  bookText: { flex: 1 },
  bookTitle: { fontSize: 18, fontWeight: '700', color: '#111' },
  bookSubtitle: { fontSize: 14, color: '#444', marginTop: 2 },
  bookAuthors: { fontSize: 15, color: '#333', marginTop: 6 },
  bookDetails: { fontSize: 13, color: '#666', marginTop: 4 },
  bookSource: { fontSize: 11, color: '#999', marginTop: 6 },
  isbnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  container: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    backgroundColor: '#111',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: { color: '#fff', fontSize: 22, fontWeight: '700', marginBottom: 12 },
  text: { color: '#ccc', fontSize: 16, textAlign: 'center', marginBottom: 24 },
  overlay: {
    // absoluteFillObject n'existe plus dans React Native 0.88 : valeurs explicites.
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayText: {
    color: '#fff',
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  frame: {
    width: '80%',
    maxWidth: 320,
    aspectRatio: 2,
    borderWidth: 3,
    borderColor: '#4ade80',
    borderRadius: 12,
  },
  hint: {
    color: '#fde68a',
    marginTop: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pill: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  pillText: { color: '#fff', fontWeight: '600' },
  bottomBar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  manualBtn: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 28,
  },
  manualBtnText: { color: '#111', fontSize: 16, fontWeight: '600' },
  secondary: { marginTop: 16, padding: 10 },
  secondaryText: { color: '#93c5fd', fontSize: 16, fontWeight: '600' },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  cardLabel: { color: '#666', fontSize: 13, marginTop: 4 },
  isbn: { fontSize: 17, fontWeight: '600', letterSpacing: 0.5 },
  button: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
