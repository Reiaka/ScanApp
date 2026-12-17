import { fireEvent, render, screen } from '@testing-library/react-native';
import ManualEntryModal from '../ManualEntryModal';

const input = () => screen.getByPlaceholderText('978-2-07-061275-8');

async function submit(text) {
  const onSubmit = jest.fn();
  await render(<ManualEntryModal visible onClose={jest.fn()} onSubmit={onSubmit} />);
  await fireEvent.changeText(input(), text);
  await fireEvent.press(screen.getByText('Rechercher'));
  return onSubmit;
}

test('accepte un ISBN avec des tirets', async () => {
  const onSubmit = await submit('978-2-07-061275-8');
  expect(onSubmit).toHaveBeenCalledWith({ isbn13: '9782070612758', isbn10: '2070612759' });
});

test.each([
  ['trop court', '97820', /10 ou 13 caractères \(ici : 5\)/],
  ['pas un livre', '4006381333931', /commence par 978 ou 979/],
  ['erreur de frappe', '9782070612759', /ISBN invalide/],
])('refuse : %s', async (_label, text, message) => {
  const onSubmit = await submit(text);
  expect(screen.getByText(message)).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});

test('la touche X complète un ISBN-10', async () => {
  const onSubmit = jest.fn();
  await render(<ManualEntryModal visible onClose={jest.fn()} onSubmit={onSubmit} />);
  await fireEvent.changeText(input(), '080442957');
  await fireEvent.press(screen.getByLabelText('Ajouter X'));
  await fireEvent.press(screen.getByText('Rechercher'));
  expect(onSubmit).toHaveBeenCalledWith({ isbn13: '9780804429573', isbn10: '080442957X' });
});
