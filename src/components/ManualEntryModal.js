import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseIsbn } from '../utils/isbn';

// Fenêtre de saisie manuelle d'un ISBN (10 ou 13 caractères, tirets acceptés).
export default function ManualEntryModal({ visible, onClose, onSubmit }) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);

  const clean = value.toUpperCase().replace(/[^0-9X]/g, '');

  const close = () => {
    setValue('');
    setError(null);
    onClose();
  };

  const submit = () => {
    if (clean.length !== 10 && clean.length !== 13) {
      setError(`Un ISBN fait 10 ou 13 caractères (ici : ${clean.length}).`);
      return;
    }
    const isbn = parseIsbn(clean);
    if (!isbn) {
      setError(
        clean.length === 13 && !/^97[89]/.test(clean)
          ? 'Un ISBN-13 commence par 978 ou 979.'
          : 'ISBN invalide : vérifiez les chiffres (la clé de contrôle ne correspond pas).'
      );
      return;
    }
    setValue('');
    setError(null);
    onSubmit(isbn);
  };

  const onChange = (text) => {
    // Chiffres, X et tirets uniquement.
    setValue(text.toUpperCase().replace(/[^0-9X\- ]/g, ''));
    setError(null);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />

        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={styles.title}>Saisir un ISBN</Text>
          <Text style={styles.subtitle}>
            13 chiffres (978… ou 979…) ou ISBN-10. Les tirets sont acceptés.
          </Text>

          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, error && styles.inputError]}
              value={value}
              onChangeText={onChange}
              placeholder="978-2-07-061275-8"
              placeholderTextColor="#aaa"
              keyboardType="number-pad"
              autoCorrect={false}
              autoFocus
              maxLength={17}
              returnKeyType="search"
              onSubmitEditing={submit}
            />
            {/* Le pavé numérique n'a pas de "X" (clé possible des ISBN-10). */}
            <Pressable
              style={styles.xKey}
              onPress={() => onChange(value + 'X')}
              accessibilityLabel="Ajouter X"
            >
              <Text style={styles.xKeyText}>X</Text>
            </Pressable>
          </View>

          <Text style={[styles.helper, error && styles.helperError]}>
            {error ?? `${clean.length} / 13`}
          </Text>

          <View style={styles.actions}>
            <Pressable style={[styles.button, styles.cancel]} onPress={close}>
              <Text style={styles.cancelText}>Annuler</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.confirm, !clean && styles.disabled]}
              onPress={submit}
              disabled={!clean}
            >
              <Text style={styles.confirmText}>Rechercher</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#111' },
  subtitle: { fontSize: 14, color: '#666', marginTop: 4, marginBottom: 16 },
  inputRow: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    letterSpacing: 1,
    color: '#111',
  },
  inputError: { borderColor: '#dc2626' },
  xKey: {
    width: 52,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xKeyText: { fontSize: 20, fontWeight: '700', color: '#333' },
  helper: { fontSize: 13, color: '#888', marginTop: 8, minHeight: 18 },
  helperError: { color: '#dc2626' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  button: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  cancel: { backgroundColor: '#f3f4f6' },
  cancelText: { fontSize: 16, fontWeight: '600', color: '#333' },
  confirm: { backgroundColor: '#2563eb' },
  confirmText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  disabled: { opacity: 0.4 },
});
