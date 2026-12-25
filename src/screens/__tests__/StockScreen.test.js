import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import StockScreen from '../StockScreen';
import { exportStockCsv } from '../../services/exportStock';

jest.mock('../../services/covers', () => ({ coverUri: () => null }));
jest.mock('../../services/exportStock', () => ({ exportStockCsv: jest.fn() }));

const item = (isbn13, title, quantity) => ({
  isbn13,
  isbn10: null,
  quantity,
  book: { title, authors: [] },
  updatedAt: 0,
});
const prince = item('9782070612758', 'Le Petit Prince', 3);
const ete = item('9780306406157', 'Été', 0);

async function open(stock) {
  const props = {
    onClose: jest.fn(),
    onOpen: jest.fn(),
    onDelete: jest.fn(),
    onChangeQuantity: jest.fn(),
  };
  await render(<StockScreen stock={stock} {...props} />);
  return props;
}

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  exportStockCsv.mockReset().mockResolvedValue();
});
afterEach(() => jest.restoreAllMocks());

test('stock vide', async () => {
  await open([]);
  expect(screen.getByText(/Le stock est vide/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Exporter'));
  expect(exportStockCsv).not.toHaveBeenCalled();
});

test('la recherche filtre la liste', async () => {
  await open([prince, ete]);
  const search = screen.getByPlaceholderText(/Rechercher/);
  await fireEvent.changeText(search, 'ete');
  expect(screen.getByText('Été')).toBeTruthy();
  expect(screen.queryByText('Le Petit Prince')).toBeNull();
  await fireEvent.changeText(search, 'introuvable');
  expect(screen.getByText(/Aucun livre ne correspond/)).toBeTruthy();
});

test('modifie la quantité du bon livre', async () => {
  const { onChangeQuantity, onOpen } = await open([prince, ete]);
  // Tri par titre : « Été » puis « Le Petit Prince ».
  await fireEvent.press(screen.getAllByLabelText('Ajouter un exemplaire')[1]);
  expect(onChangeQuantity).toHaveBeenCalledWith(prince, 4);
  expect(onOpen).not.toHaveBeenCalled();
});

test('un appui long retire le livre, seulement après confirmation', async () => {
  const { onDelete } = await open([prince]);
  await fireEvent(screen.getByText('Le Petit Prince'), 'longPress');
  expect(onDelete).not.toHaveBeenCalled();
  Alert.alert.mock.lastCall[2].find((b) => b.text === 'Retirer').onPress();
  expect(onDelete).toHaveBeenCalledWith(prince.isbn13);
});

test('exporte tout le stock en CSV, même pendant une recherche', async () => {
  await open([prince, ete]);
  await fireEvent.changeText(screen.getByPlaceholderText(/Rechercher/), 'ete');
  await fireEvent.press(screen.getByText('Exporter'));
  expect(exportStockCsv).toHaveBeenCalledWith([prince, ete]);
  expect(Alert.alert).not.toHaveBeenCalled();
});

test("prévient si l'export échoue, puis permet de réessayer", async () => {
  exportStockCsv.mockRejectedValueOnce(new Error('disque plein'));
  await open([prince]);
  await fireEvent.press(screen.getByText('Exporter'));
  expect(Alert.alert.mock.lastCall[0]).toBe('Export impossible');
  await fireEvent.press(screen.getByText('Exporter'));
  expect(exportStockCsv).toHaveBeenCalledTimes(2);
});

test("ignore un second appui pendant l'export", async () => {
  let finish;
  exportStockCsv.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await open([prince]);
  // fireEvent attend la fin de l'export : on ne l'attend qu'après l'avoir terminé.
  const first = fireEvent.press(screen.getByText('Exporter'));
  const second = fireEvent.press(screen.getByText('Exporter'));
  finish();
  await Promise.all([first, second]);
  expect(exportStockCsv).toHaveBeenCalledTimes(1);
});
