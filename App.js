import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { parseIsbn } from './src/utils/isbn';
import { fetchBookInfo } from './src/services/books';
import { usePersistedList } from './src/services/storage';
import { HISTORY_KEY, addEntry, removeEntry, setEntryBook } from './src/utils/history';
import {
  STOCK_KEY,
  adjustQuantity,
  getQuantity,
  removeItem,
  setItemBook,
  setQuantity,
  totalUnits,
} from './src/utils/inventory';
import HistoryScreen from './src/screens/HistoryScreen';
import StockScreen from './src/screens/StockScreen';
import ManualEntryModal from './src/components/ManualEntryModal';
import QuantityStepper from './src/components/QuantityStepper';
import BookEditModal from './src/components/BookEditModal';
import { coverUri, deleteCoverPhoto } from './src/services/covers';

// Modes de scan
//  - view : affiche la fiche du livre (quantité modifiable sur la fiche)
//  - in   : chaque livre scanné ajoute 1 au stock (réception)
//  - out  : chaque livre scanné retire 1 du stock (expédition / vente)
const MODES = [
  { key: 'view', label: 'Fiche', color: '#4ade80', help: 'Visez le code-barres au dos du livre' },
  { key: 'in', label: 'Entrée +1', color: '#60a5fa', help: 'Entrée : chaque livre scanné ajoute 1 au stock' },
  { key: 'out', label: 'Sortie −1', color: '#fb923c', help: 'Sortie : chaque livre scanné retire 1 du stock' },
];

// En mode Entrée/Sortie, un même livre doit quitter le champ de la caméra
// au moins ce temps-là avant d'être compté à nouveau.
const SAME_BOOK_GAP_MS = 1200;

const haptic = (type) => Haptics.notificationAsync(type).catch(() => {});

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
  const [mode, setMode] = useState('view');
  const [toast, setToast] = useState(null); // { text, kind: 'in' | 'out' | 'warn' }
  const [screen, setScreen] = useState('scan'); // 'scan' | 'history' | 'stock'
  const [showManual, setShowManual] = useState(false);
  const [editing, setEditing] = useState(false);

  const [history, setHistory, historyReady] = usePersistedList(HISTORY_KEY);
  const [stock, setStock, stockReady] = usePersistedList(STOCK_KEY);

  // onBarcodeScanned se déclenche plusieurs fois par seconde :
  // ce verrou évite de traiter plusieurs fois le même livre en mode Fiche.
  const locked = useRef(false);
  const lastRejected = useRef(null);
  const lastSeen = useRef({ isbn13: null, at: 0 });
  // Ignore la réponse d'une recherche devenue obsolète (nouveau scan entre-temps).
  const requestId = useRef(0);
  const fetching = useRef(new Set());
  const toastTimer = useRef(null);

  // Copies toujours à jour, lisibles depuis les callbacks de la caméra.
  const stockRef = useRef(stock);
  stockRef.current = stock; // eslint-disable-line react-hooks/refs
  const historyRef = useRef(history);
  historyRef.current = history; // eslint-disable-line react-hooks/refs

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Supprime les photos de couverture qui ne sont plus utilisées ni par l'historique,
  // ni par le stock, ni par la fiche affichée.
  const usedCovers = useRef(new Set());
  useEffect(() => {
    const books = [...history.map((e) => e.book), ...stock.map((i) => i.book), lookup?.book];
    const used = new Set(books.map((b) => b?.coverFile).filter(Boolean));
    usedCovers.current.forEach((file) => {
      if (!used.has(file)) deleteCoverPhoto(file);
    });
    usedCovers.current = used;
  }, [history, stock, lookup]);

  const currentMode = MODES.find((m) => m.key === mode);

  const knownBook = (isbn13) =>
    stockRef.current.find((i) => i.isbn13 === isbn13)?.book ??
    historyRef.current.find((e) => e.isbn13 === isbn13)?.book ??
    null;

  // force = true : remplace aussi une saisie manuelle.
  const storeBook = (isbn13, book, force = false) => {
    setHistory((h) => setEntryBook(h, isbn13, book, force));
    setStock((s) => setItemBook(s, isbn13, book, force));
  };

  // Enregistre les infos saisies à la main pour le livre affiché.
  const saveManualBook = (book) => {
    const isbn = result;
    setHistory((h) =>
      setEntryBook(
        h.some((e) => e.isbn13 === isbn.isbn13) ? h : addEntry(h, isbn),
        isbn.isbn13,
        book,
        true
      )
    );
    setStock((s) => setItemBook(s, isbn.isbn13, book, true));
    requestId.current++;
    setLookup({ status: 'found', book });
    setEditing(false);
  };

  // Remplace la saisie manuelle par les infos en ligne, seulement si la recherche aboutit.
  const resetToOnline = async () => {
    const { isbn13 } = result;
    const manualBook = lookup.book;
    const id = ++requestId.current;
    setEditing(false);
    setLookup({ status: 'loading' });
    try {
      const online = await fetchBookInfo(isbn13);
      // Fiche quittée entre-temps : on garde la saisie (elle a pu être modifiée depuis).
      if (id !== requestId.current) return;
      storeBook(isbn13, online, true);
      setLookup(online ? { status: 'found', book: online } : { status: 'notfound' });
    } catch {
      if (id !== requestId.current) return;
      setLookup({ status: 'found', book: manualBook });
      showToast('Recherche impossible : saisie manuelle conservée', 'warn');
    }
  };

  // Recherche affichée sur la fiche
  const loadBook = async (isbn13) => {
    const id = ++requestId.current;
    setLookup({ status: 'loading' });
    try {
      const book = await fetchBookInfo(isbn13);
      // Le livre est enregistré même si l'écran a changé entre-temps.
      if (book) storeBook(isbn13, book);
      if (id !== requestId.current) return;
      setLookup(book ? { status: 'found', book } : { status: 'notfound' });
    } catch {
      if (id !== requestId.current) return;
      setLookup({ status: 'error' });
    }
  };

  // Recherche silencieuse (modes Entrée / Sortie), une seule fois par livre.
  const fetchInBackground = async (isbn13) => {
    if (knownBook(isbn13) || fetching.current.has(isbn13)) return;
    fetching.current.add(isbn13);
    try {
      const book = await fetchBookInfo(isbn13);
      if (book) storeBook(isbn13, book);
    } catch {
      // Hors ligne : la fiche réessaiera plus tard.
    } finally {
      fetching.current.delete(isbn13);
    }
  };

  const showToast = (text, kind) => {
    clearTimeout(toastTimer.current);
    setToast({ text, kind });
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  };

  // Mode Fiche : affiche le livre.
  const showCard = (isbn) => {
    locked.current = true;
    setHint(null);
    setResult(isbn);
    const book = knownBook(isbn.isbn13);
    setHistory((h) => addEntry(h, isbn, book));
    if (book) {
      requestId.current++;
      setLookup({ status: 'found', book });
    } else {
      loadBook(isbn.isbn13);
    }
  };

  // Modes Entrée / Sortie : ajuste le stock sans ouvrir la fiche.
  const moveStock = (isbn, delta) => {
    const book = knownBook(isbn.isbn13);
    const name = book?.title ?? `ISBN ${isbn.isbn13}`;
    const before = getQuantity(stockRef.current, isbn.isbn13);
    setHistory((h) => addEntry(h, isbn, book));

    if (delta < 0 && before === 0) {
      haptic(Haptics.NotificationFeedbackType.Warning);
      showToast(`${name} : stock déjà à 0`, 'warn');
      return;
    }

    setStock((s) => adjustQuantity(s, isbn, delta, book));
    haptic(Haptics.NotificationFeedbackType.Success);
    showToast(
      `${delta > 0 ? '+1' : '−1'}  ${name}  →  ${before + delta} en stock`,
      delta > 0 ? 'in' : 'out'
    );
    fetchInBackground(isbn.isbn13);
  };

  const handleIsbn = (isbn) => {
    if (mode === 'view') showCard(isbn);
    else moveStock(isbn, mode === 'in' ? 1 : -1);
  };

  const handleScan = ({ data }) => {
    if (locked.current) return;

    const isbn = parseIsbn(data);
    if (!isbn) {
      if (lastRejected.current !== data) {
        lastRejected.current = data;
        setHint(`Code ${data} : ce n'est pas un ISBN de livre`);
      }
      return;
    }

    if (mode !== 'view') {
      // Tant que le livre reste devant la caméra, il n'est compté qu'une fois.
      const now = Date.now();
      const prev = lastSeen.current;
      lastSeen.current = { isbn13: isbn.isbn13, at: now };
      if (prev.isbn13 === isbn.isbn13 && now - prev.at < SAME_BOOK_GAP_MS) return;
    }

    setHint(null);
    handleIsbn(isbn);
  };

  const submitManual = (isbn) => {
    setShowManual(false);
    handleIsbn(isbn);
  };

  const changeMode = (key) => {
    setMode(key);
    setHint(null);
    lastSeen.current = { isbn13: null, at: 0 };
  };

  const scanAgain = () => {
    requestId.current++;
    setLookup(null);
    setResult(null);
    setHint(null);
    lastRejected.current = null;
    lastSeen.current = { isbn13: null, at: 0 };
    locked.current = false;
  };

  // Ouvre un livre de l'historique ou du stock dans la fiche.
  const openItem = (item) => {
    requestId.current++;
    locked.current = true;
    setHint(null);
    setResult({ isbn13: item.isbn13, isbn10: item.isbn10 });
    setScreen('scan');
    const book = item.book ?? knownBook(item.isbn13);
    if (book) {
      setLookup({ status: 'found', book });
    } else {
      loadBook(item.isbn13); // pas trouvé ou hors ligne au moment du scan
    }
  };

  const changeQuantity = (isbn, quantity, book) =>
    setStock((s) => setQuantity(s, isbn, quantity, book));

  // Rien n'est modifiable avant la lecture des données enregistrées (sinon on les écraserait).
  if (!historyReady || !stockReady) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (screen === 'history') {
    return (
      <>
        <StatusBar style="dark" />
        <HistoryScreen
          history={history}
          onClose={() => setScreen('scan')}
          onOpen={openItem}
          onDelete={(isbn13) => setHistory((h) => removeEntry(h, isbn13))}
          onClear={() => setHistory([])}
        />
      </>
    );
  }

  if (screen === 'stock') {
    return (
      <>
        <StatusBar style="dark" />
        <StockScreen
          stock={stock}
          onClose={() => setScreen('scan')}
          onOpen={openItem}
          onChangeQuantity={(item, q) => changeQuantity(item, q, item.book)}
          onDelete={(isbn13) => setStock((s) => removeItem(s, isbn13))}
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
        <Pressable style={styles.secondary} onPress={() => setScreen('stock')}>
          <Text style={styles.secondaryText}>Voir le stock ({totalUnits(stock)})</Text>
        </Pressable>
        {!!history.length && (
          <Pressable style={styles.secondary} onPress={() => setScreen('history')}>
            <Text style={styles.secondaryText}>Voir l'historique ({history.length})</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const book = lookup?.status === 'found' ? lookup.book : null;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Caméra coupée pendant l'édition (l'appareil photo peut servir pour la couverture) */}
      {!editing && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['ean13'] }}
          onBarcodeScanned={result || showManual ? undefined : handleScan}
        />
      )}

      {/* Cadre de visée (masqué quand la fiche du livre est affichée) */}
      {!result && (
        <View
          style={[
            styles.overlay,
            { paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}
          pointerEvents="none"
        >
          <Text style={styles.overlayText}>{currentMode.help}</Text>
          <View style={[styles.frame, { borderColor: currentMode.color }]} />
          {hint && <Text style={styles.hint}>{hint}</Text>}
        </View>
      )}

      {/* Barre du haut, sous le notch / la barre d'état */}
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <Pressable style={styles.pill} onPress={() => setScreen('history')} hitSlop={8}>
          <Text style={styles.pillText}>Historique</Text>
        </Pressable>
        <Pressable style={styles.pill} onPress={() => setScreen('stock')} hitSlop={8}>
          <Text style={styles.pillText}>Stock ({totalUnits(stock)})</Text>
        </Pressable>
        <Pressable
          style={[styles.pill, torch && styles.pillOn]}
          onPress={() => setTorch((t) => !t)}
          hitSlop={8}
        >
          <Text style={[styles.pillText, torch && styles.pillTextOn]}>Lampe</Text>
        </Pressable>
      </View>

      {/* Confirmation des mouvements de stock */}
      {toast && (
        <View style={[styles.toastWrap, { top: insets.top + 60 }]} pointerEvents="none">
          <Text style={[styles.toast, styles[`toast_${toast.kind}`]]} numberOfLines={2}>
            {toast.text}
          </Text>
        </View>
      )}

      {/* Modes + saisie manuelle, en bas de l'écran caméra */}
      {!result && (
        <View style={[styles.bottomBar, { bottom: insets.bottom + 20 }]}>
          <View style={styles.modes}>
            {MODES.map((m) => (
              <Pressable
                key={m.key}
                style={[styles.mode, mode === m.key && { backgroundColor: m.color }]}
                onPress={() => changeMode(m.key)}
              >
                <Text style={[styles.modeText, mode === m.key && styles.modeTextOn]}>
                  {m.label}
                </Text>
              </Pressable>
            ))}
          </View>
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
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.cardLayer}
          pointerEvents="box-none"
        >
          <View style={[styles.card, { marginBottom: insets.bottom + 16 }]}>
            <BookDetails
              lookup={lookup}
              onRetry={() => loadBook(result.isbn13)}
              onEdit={() => setEditing(true)}
            />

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

            <View style={styles.stockRow}>
              <Text style={styles.stockLabel}>En stock</Text>
              <QuantityStepper
                value={getQuantity(stock, result.isbn13)}
                onChange={(q) => changeQuantity(result, q, book ?? knownBook(result.isbn13))}
              />
            </View>

            <Pressable style={styles.button} onPress={scanAgain}>
              <Text style={styles.buttonText}>Scanner un autre livre</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      {result && (
        <BookEditModal
          visible={editing}
          isbn13={result.isbn13}
          book={book}
          onClose={() => setEditing(false)}
          onSave={saveManualBook}
          onReset={resetToOnline}
        />
      )}
    </View>
  );
}

function BookDetails({ lookup, onRetry, onEdit }) {
  const uri = lookup?.status === 'found' ? coverUri(lookup.book) : null;
  const [coverFailed, setCoverFailed] = useState(false);
  useEffect(() => setCoverFailed(false), [uri]); // eslint-disable-line react-hooks/set-state-in-effect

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
        <Pressable onPress={onEdit}>
          <Text style={styles.link}>Saisir les infos</Text>
        </Pressable>
      </View>
    );
  }

  if (lookup.status === 'notfound') {
    return (
      <View style={styles.status}>
        <Text style={styles.statusText}>Livre introuvable dans les bases en ligne.</Text>
        <Pressable onPress={onEdit}>
          <Text style={styles.link}>Saisir les infos du livre</Text>
        </Pressable>
      </View>
    );
  }

  const { book } = lookup;
  const details = [book.publisher, book.publishedDate].filter(Boolean).join(' · ');

  return (
    <View style={styles.book}>
      {uri && !coverFailed ? (
        <Image
          source={{ uri }}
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
        <View style={styles.sourceRow}>
          <Text style={styles.bookSource}>Source : {book.source}</Text>
          <Pressable onPress={onEdit} hitSlop={10}>
            <Text style={styles.editLink}>Modifier</Text>
          </Pressable>
        </View>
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
  bookSource: { fontSize: 11, color: '#999' },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  editLink: { fontSize: 14, color: '#2563eb', fontWeight: '600' },
  isbnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  stockLabel: { fontSize: 16, fontWeight: '600', color: '#111' },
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
    fontSize: 15,
    marginBottom: 16,
    marginHorizontal: 24,
    textAlign: 'center',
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
  pillOn: { backgroundColor: '#fde047' },
  pillText: { color: '#fff', fontWeight: '600' },
  pillTextOn: { color: '#111' },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    overflow: 'hidden',
  },
  toast_in: { backgroundColor: '#1d4ed8' },
  toast_out: { backgroundColor: '#c2410c' },
  toast_warn: { backgroundColor: '#b91c1c' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 12,
  },
  modes: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 24,
    padding: 4,
  },
  mode: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20 },
  modeText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  modeTextOn: { color: '#111' },
  manualBtn: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 28,
  },
  manualBtnText: { color: '#111', fontSize: 16, fontWeight: '600' },
  secondary: { marginTop: 16, padding: 10 },
  secondaryText: { color: '#93c5fd', fontSize: 16, fontWeight: '600' },
  cardLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
  },
  card: {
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
