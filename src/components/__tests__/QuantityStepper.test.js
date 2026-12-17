import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { MAX_QUANTITY } from '../../utils/inventory';
import QuantityStepper from '../QuantityStepper';

const input = () => screen.getByLabelText('Quantité');

async function open(initial) {
  const onChange = jest.fn();
  function Host() {
    const [value, setValue] = useState(initial);
    return (
      <QuantityStepper
        value={value}
        onChange={(n) => {
          onChange(n);
          setValue(n);
        }}
      />
    );
  }
  await render(<Host />);
  return onChange;
}

test('les boutons ajoutent et retirent 1', async () => {
  const onChange = await open(2);
  await fireEvent.press(screen.getByLabelText('Ajouter un exemplaire'));
  expect(input().props.value).toBe('3');
  await fireEvent.press(screen.getByLabelText('Retirer un exemplaire'));
  expect(onChange.mock.calls).toEqual([[3], [2]]);
});

test.each([
  ['Retirer un exemplaire', 0],
  ['Ajouter un exemplaire', MAX_QUANTITY],
])('« %s » est bloqué à %i', async (label, value) => {
  const onChange = await open(value);
  await fireEvent.press(screen.getByLabelText(label));
  expect(onChange).not.toHaveBeenCalled();
});

test('la saisie au clavier est enregistrée, chiffres uniquement', async () => {
  const onChange = await open(2);
  await fireEvent(input(), 'focus');
  await fireEvent.changeText(input(), '1a5');
  expect(onChange).toHaveBeenLastCalledWith(15);
});

test('vider le champ rétablit la quantité de départ', async () => {
  const onChange = await open(8);
  await fireEvent(input(), 'focus');
  await fireEvent.changeText(input(), '12');
  await fireEvent.changeText(input(), '');
  await fireEvent(input(), 'blur');
  expect(onChange).toHaveBeenLastCalledWith(8);
  expect(input().props.value).toBe('8');
});
