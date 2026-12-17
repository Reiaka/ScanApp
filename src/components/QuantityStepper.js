import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_QUANTITY } from '../utils/inventory';

// Sélecteur de quantité : [−] [ 12 ] [+]. Le nombre est aussi modifiable au clavier.
export default function QuantityStepper({ value, onChange, compact = false }) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const n = parseInt(text, 10);
    if (Number.isFinite(n) && n !== value) {
      onChange(Math.min(MAX_QUANTITY, Math.max(0, n)));
    } else {
      setText(String(value));
    }
  };

  const s = compact ? small : regular;

  return (
    <View style={styles.row}>
      <Pressable
        style={[styles.btn, s.btn, value <= 0 && styles.disabled]}
        onPress={() => onChange(value - 1)}
        disabled={value <= 0}
        hitSlop={6}
        accessibilityLabel="Retirer un exemplaire"
      >
        <Text style={[styles.btnText, s.btnText]}>−</Text>
      </Pressable>

      <TextInput
        style={[styles.input, s.input, value === 0 && !editing && styles.zero]}
        value={text}
        onFocus={() => setEditing(true)}
        onChangeText={(t) => setText(t.replace(/\D/g, ''))}
        onBlur={commit}
        onSubmitEditing={commit}
        // Le pavé numérique iOS n'a pas de touche "OK" : on prend un clavier qui en a une.
        keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'number-pad'}
        returnKeyType="done"
        selectTextOnFocus
        maxLength={5}
        accessibilityLabel="Quantité"
      />

      <Pressable
        style={[styles.btn, s.btn, value >= MAX_QUANTITY && styles.disabled]}
        onPress={() => onChange(value + 1)}
        disabled={value >= MAX_QUANTITY}
        hitSlop={6}
        accessibilityLabel="Ajouter un exemplaire"
      >
        <Text style={[styles.btnText, s.btnText]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    backgroundColor: '#e0e7ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#1e40af', fontWeight: '700' },
  disabled: { opacity: 0.35 },
  input: {
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    borderRadius: 10,
    textAlign: 'center',
    fontWeight: '700',
    color: '#111',
    padding: 0,
  },
  zero: { color: '#dc2626', borderColor: '#fca5a5' },
});

const regular = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 12 },
  btnText: { fontSize: 24 },
  input: { width: 72, height: 44, fontSize: 20 },
});

const small = StyleSheet.create({
  btn: { width: 34, height: 34, borderRadius: 10 },
  btnText: { fontSize: 20 },
  input: { width: 56, height: 34, fontSize: 16 },
});
