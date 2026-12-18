import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import App from '../App';
import { fetchBookInfo } from '../src/services/books';
import { STOCK_KEY } from '../src/utils/inventory';

// Fausse caméra : une simple vue qui garde les props reçues (dont onBarcodeScanned).
jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return {
    CameraView: (props) => <View testID="camera" {...props} />,
    useCameraPermissions: jest.fn(),
  };
});
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('../src/services/books', () => ({ fetchBookInfo: jest.fn() }));
jest.mock('../src/services/covers', () => ({
  coverUri: (book) => book?.coverUrl ?? null,
  deleteCoverPhoto: jest.fn(),
  saveCoverPhoto: jest.fn(),
}));

const PRINCE = { isbn13: '9782070612758', isbn10: '2070612759' };
const OTHER = { isbn13: '9780306406157', isbn10: '0306406152' };
const BOOK = { title: 'Le Petit Prince', authors: ['Saint-Exupéry'], coverUrl: 'https://c/p.jpg' };

const stockItem = (isbn, quantity, book = BOOK) => ({ ...isbn, quantity, book, updatedAt: 0 });
const saved = async (key) => JSON.parse((await AsyncStorage.getItem(key)) ?? '[]');
const savedQuantities = async () =>
  Object.fromEntries((await saved(STOCK_KEY)).map((i) => [i.isbn13, i.quantity]));

const press = (text) => fireEvent.press(screen.getByText(text));
const scanner = () => screen.getByTestId('camera').props.onBarcodeScanned;
// Ce que fait la vraie caméra quand elle lit un code-barres.
const scan = (data) => act(async () => scanner()({ data, type: 'ean13' }));
const wait = (ms) => act(async () => jest.advanceTimersByTime(ms));

async function openApp({ stock = [] } = {}) {
  await AsyncStorage.setItem(STOCK_KEY, JSON.stringify(stock));
  await render(<App />);
  await screen.findByText('Entrée +1');
}

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  useCameraPermissions.mockReturnValue([{ granted: true }, jest.fn()]);
  fetchBookInfo.mockReset().mockResolvedValue(BOOK);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('mode Fiche', () => {
  test('un ISBN ouvre la fiche, met la caméra en pause et ne modifie pas le stock', async () => {
    await openApp();
    await scan(PRINCE.isbn13);

    expect(await screen.findByText('Le Petit Prince')).toBeTruthy();
    expect(screen.getByText(PRINCE.isbn10)).toBeTruthy();
    expect(scanner()).toBeUndefined();
    expect(await saved(STOCK_KEY)).toEqual([]);
  });

  test('plusieurs lectures du même instant ne comptent que la première', async () => {
    await openApp();
    const onScan = scanner();
    await act(async () => {
      onScan({ data: PRINCE.isbn13 });
      onScan({ data: OTHER.isbn13 });
    });
    expect(await screen.findByText(PRINCE.isbn13)).toBeTruthy();
    expect(screen.queryByText(OTHER.isbn13)).toBeNull();
    expect(fetchBookInfo).toHaveBeenCalledTimes(1);
  });

  test("un code-barres qui n'est pas un livre affiche un message", async () => {
    await openApp();
    await scan('4006381333931');
    expect(screen.getByText(/4006381333931 : ce n'est pas un ISBN/)).toBeTruthy();
    expect(scanner()).toBeDefined();
    expect(fetchBookInfo).not.toHaveBeenCalled();
  });

  test('« Scanner un autre livre » relance la caméra', async () => {
    await openApp();
    await scan(PRINCE.isbn13);
    await press('Scanner un autre livre');
    await scan(OTHER.isbn13);
    expect(await screen.findByText(OTHER.isbn13)).toBeTruthy();
  });

  test('un livre déjà connu est affiché sans recherche en ligne', async () => {
    await openApp({ stock: [stockItem(PRINCE, 4)] });
    await scan(PRINCE.isbn13);
    expect(screen.getByText('Le Petit Prince')).toBeTruthy();
    expect(screen.getByLabelText('Quantité').props.value).toBe('4');
    expect(fetchBookInfo).not.toHaveBeenCalled();
  });

  test("une saisie manuelle hors stock est enregistrée quand on fixe la quantité", async () => {
    fetchBookInfo.mockResolvedValue(null);
    await openApp();
    await scan(PRINCE.isbn13);
    await fireEvent.press(await screen.findByText('Saisir les infos du livre'));
    // Premier champ du formulaire : le titre.
    await fireEvent.changeText(screen.getAllByDisplayValue('')[0], 'Mon titre');
    await press('Enregistrer');
    expect(await screen.findByText('Mon titre')).toBeTruthy();
    expect(await saved(STOCK_KEY)).toEqual([]);

    await fireEvent.press(screen.getByText('+'));
    expect(await saved(STOCK_KEY)).toMatchObject([
      { ...PRINCE, quantity: 1, book: { title: 'Mon titre', manual: true } },
    ]);
  });

  test('livre introuvable', async () => {
    fetchBookInfo.mockResolvedValue(null);
    await openApp();
    await scan(PRINCE.isbn13);
    expect(await screen.findByText(/Livre introuvable/)).toBeTruthy();
  });

  test('hors ligne, on peut réessayer', async () => {
    fetchBookInfo.mockRejectedValueOnce(new Error('hors ligne'));
    await openApp();
    await scan(PRINCE.isbn13);
    await screen.findByText(/Pas de connexion/);
    await press('Réessayer');
    expect(await screen.findByText('Le Petit Prince')).toBeTruthy();
  });

  test("la réponse tardive d'un livre précédent ne remplace pas la fiche affichée", async () => {
    let answerFirst;
    fetchBookInfo
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce({ ...BOOK, title: 'Deuxième livre' });
    await openApp();
    await scan(PRINCE.isbn13);
    await press('Scanner un autre livre');
    await scan(OTHER.isbn13);
    await screen.findByText('Deuxième livre');

    await act(async () => answerFirst(BOOK));
    expect(screen.getByText('Deuxième livre')).toBeTruthy();
    expect(screen.queryByText('Le Petit Prince')).toBeNull();
  });
});

describe('modes Entrée et Sortie', () => {
  test('Entrée ajoute 1 sans ouvrir la fiche', async () => {
    await openApp({ stock: [stockItem(PRINCE, 2)] });
    await press('Entrée +1');
    await scan(PRINCE.isbn13);

    expect(screen.getByText(/\+1\s+Le Petit Prince\s+→\s+3 en stock/)).toBeTruthy();
    expect(screen.queryByText('Scanner un autre livre')).toBeNull();
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 3 });
  });

  test('Entrée crée un nouveau livre et complète ses infos', async () => {
    await openApp();
    await press('Entrée +1');
    await scan(PRINCE.isbn13);
    await waitFor(async () =>
      expect(await saved(STOCK_KEY)).toMatchObject([{ ...PRINCE, quantity: 1, book: BOOK }])
    );
  });

  test('Sortie retire 1', async () => {
    await openApp({ stock: [stockItem(PRINCE, 2)] });
    await press('Sortie −1');
    await scan(PRINCE.isbn13);
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 1 });
  });

  test('Sortie ne descend jamais sous 0 et prévient', async () => {
    await openApp({ stock: [stockItem(PRINCE, 0)] });
    await press('Sortie −1');
    await scan(PRINCE.isbn13);
    expect(screen.getByText('Le Petit Prince : stock déjà à 0')).toBeTruthy();
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 0 });
  });

  test("un livre laissé devant la caméra n'est compté qu'une fois", async () => {
    await openApp();
    await press('Entrée +1');
    // 3 secondes de lecture continue : plus que le délai, mais sans jamais quitter le champ.
    for (let i = 0; i < 10; i++) {
      await scan(PRINCE.isbn13);
      await wait(300);
    }
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 1 });
  });

  test('le même livre est recompté après avoir quitté le champ', async () => {
    await openApp();
    await press('Entrée +1');
    await scan(PRINCE.isbn13);
    await wait(1300);
    await scan(PRINCE.isbn13);
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 2 });
  });

  test('deux livres différents sont comptés sans attendre', async () => {
    await openApp();
    await press('Entrée +1');
    await scan(PRINCE.isbn13);
    await scan(OTHER.isbn13);
    expect(await savedQuantities()).toEqual({ [PRINCE.isbn13]: 1, [OTHER.isbn13]: 1 });
  });
});

describe('données enregistrées', () => {
  test("rien n'est utilisable ni écrit avant la fin de la lecture", async () => {
    const stock = [stockItem(PRINCE, 7)];
    await AsyncStorage.setItem(STOCK_KEY, JSON.stringify(stock));

    const realGetItem = AsyncStorage.getItem.getMockImplementation();
    let finishReading;
    AsyncStorage.getItem.mockImplementation((key) =>
      key === STOCK_KEY
        ? new Promise((resolve) => (finishReading = () => resolve(JSON.stringify(stock))))
        : realGetItem(key)
    );
    AsyncStorage.setItem.mockClear();

    try {
      await render(<App />);
      expect(screen.queryByTestId('camera')).toBeNull();
      expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(STOCK_KEY, expect.anything());
      await act(async () => finishReading());
    } finally {
      AsyncStorage.getItem.mockImplementation(realGetItem);
    }

    expect(await screen.findByText('Stock (7)')).toBeTruthy();
    expect(await saved(STOCK_KEY)).toEqual(stock);
  });
});

describe('navigation', () => {
  test('sans permission : demande la caméra, le stock reste accessible', async () => {
    const request = jest.fn();
    useCameraPermissions.mockReturnValue([{ granted: false }, request]);
    await AsyncStorage.setItem(STOCK_KEY, JSON.stringify([stockItem(PRINCE, 2)]));
    await render(<App />);

    await fireEvent.press(await screen.findByText('Autoriser la caméra'));
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('camera')).toBeNull();
    await press('Voir le stock (2)');
    expect(screen.getByText('Le Petit Prince')).toBeTruthy();
  });

  test('ouvrir un livre du stock affiche sa fiche', async () => {
    await openApp({ stock: [stockItem(PRINCE, 2)] });
    await press('Stock (2)');
    await press('Le Petit Prince');
    expect(screen.getByText('Scanner un autre livre')).toBeTruthy();
    expect(scanner()).toBeUndefined();
  });

  test('la saisie manuelle met la caméra en pause puis ouvre la fiche', async () => {
    await openApp();
    await press('Saisir un ISBN manuellement');
    expect(scanner()).toBeUndefined();
    await fireEvent.changeText(screen.getByPlaceholderText('978-2-07-061275-8'), PRINCE.isbn13);
    await press('Rechercher');
    expect(await screen.findByText('Le Petit Prince')).toBeTruthy();
  });

  test('la lampe s’allume et s’éteint', async () => {
    await openApp();
    await press('Lampe');
    expect(screen.getByTestId('camera').props.enableTorch).toBe(true);
    await press('Lampe');
    expect(screen.getByTestId('camera').props.enableTorch).toBe(false);
  });
});
