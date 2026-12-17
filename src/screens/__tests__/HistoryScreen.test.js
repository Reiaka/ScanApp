import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import HistoryScreen from '../HistoryScreen';

jest.mock('../../services/covers', () => ({ coverUri: () => null }));

const entry = {
  isbn13: '9782070612758',
  isbn10: '2070612759',
  scannedAt: 0,
  book: { title: 'Le Petit Prince', authors: ['Saint-Exupéry'] },
};
const unknown = { isbn13: '9780306406157', isbn10: '0306406152', scannedAt: 0, book: null };

async function open(history) {
  const props = {
    onClose: jest.fn(),
    onOpen: jest.fn(),
    onDelete: jest.fn(),
    onClear: jest.fn(),
  };
  await render(<HistoryScreen history={history} {...props} />);
  return props;
}
// Appuie sur un bouton de la dernière boîte de dialogue affichée.
const answer = (label) => Alert.alert.mock.lastCall[2].find((b) => b.text === label).onPress();

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('historique vide', async () => {
  await open([]);
  expect(screen.getByText(/Aucun livre scanné/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Effacer'));
  expect(Alert.alert).not.toHaveBeenCalled();
});

test('affiche les livres, même sans infos, et ouvre celui touché', async () => {
  const { onOpen } = await open([entry, unknown]);
  expect(screen.getByText('Saint-Exupéry')).toBeTruthy();
  await fireEvent.press(screen.getByText('Titre inconnu'));
  expect(onOpen).toHaveBeenCalledWith(unknown);
});

test('un appui long supprime le livre, seulement après confirmation', async () => {
  const { onDelete } = await open([entry]);
  await fireEvent(screen.getByText('Le Petit Prince'), 'longPress');
  expect(onDelete).not.toHaveBeenCalled();
  answer('Supprimer');
  expect(onDelete).toHaveBeenCalledWith(entry.isbn13);
});

test('« Effacer » vide tout, seulement après confirmation', async () => {
  const { onClear } = await open([entry]);
  await fireEvent.press(screen.getByText('Effacer'));
  expect(onClear).not.toHaveBeenCalled();
  answer('Tout effacer');
  expect(onClear).toHaveBeenCalledTimes(1);
});
