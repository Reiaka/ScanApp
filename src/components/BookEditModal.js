import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coverUri, deleteCoverPhoto, saveCoverPhoto } from '../services/covers';

const PICKER_OPTIONS = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [2, 3], // format d'une couverture
  quality: 0.7,
};

const emptyForm = { title: '', subtitle: '', authors: '', publisher: '', publishedDate: '' };

function formFromBook(book) {
  if (!book) return emptyForm;
  return {
    title: book.title ?? '',
    subtitle: book.subtitle ?? '',
    authors: (book.authors ?? []).join(', '),
    publisher: book.publisher ?? '',
    publishedDate: book.publishedDate ?? '',
  };
}

/**
 * Saisie ou correction des informations d'un livre.
 * onSave(book) reçoit un livre marqué { manual: true, source: 'Saisie manuelle' }.
 * onReset() (optionnel) remet les informations trouvées en ligne. La photo enregistrée
 * est supprimée par App.js quand plus aucun livre ne l'utilise.
 */
export default function BookEditModal({ visible, isbn13, book, onClose, onSave, onReset }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(emptyForm);
  // Couverture en cours d'édition : { coverUrl, coverFile }
  const [cover, setCover] = useState({ coverUrl: null, coverFile: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Photos prises pendant cette édition (à supprimer si on annule).
  const newPhotos = useRef([]);

  useEffect(() => {
    if (visible) {
      setForm(formFromBook(book)); // eslint-disable-line react-hooks/set-state-in-effect
      setCover({ coverUrl: book?.coverUrl ?? null, coverFile: book?.coverFile ?? null });
      setError(null);
      newPhotos.current = [];
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (field) => (value) => {
    setForm((f) => ({ ...f, [field]: value }));
    if (field === 'title') setError(null);
  };

  const pickCover = async (fromCamera) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Caméra refusée', "Autorisez l'accès à la caméra dans les réglages du téléphone.");
          return;
        }
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      if (res.canceled || !res.assets?.length) return;

      setBusy(true);
      const coverFile = await saveCoverPhoto(res.assets[0].uri, isbn13);
      newPhotos.current.push(coverFile);
      setCover((c) => ({ ...c, coverFile }));
    } catch {
      Alert.alert('Photo impossible', "L'image n'a pas pu être enregistrée.");
    } finally {
      setBusy(false);
    }
  };

  const removeCover = () => setCover({ coverUrl: null, coverFile: null });

  const cancel = () => {
    newPhotos.current.forEach(deleteCoverPhoto);
    newPhotos.current = [];
    onClose();
  };

  const save = () => {
    const title = form.title.trim();
    if (!title) {
      setError('Le titre est obligatoire.');
      return;
    }
    // Supprime les photos devenues inutiles (ancienne photo remplacée, essais intermédiaires).
    [book?.coverFile, ...newPhotos.current]
      .filter((f) => f && f !== cover.coverFile)
      .forEach(deleteCoverPhoto);
    newPhotos.current = [];

    onSave({
      title,
      subtitle: form.subtitle.trim() || null,
      authors: form.authors
        .split(/[,;]/)
        .map((a) => a.trim())
        .filter(Boolean),
      publisher: form.publisher.trim() || null,
      publishedDate: form.publishedDate.trim() || null,
      coverUrl: cover.coverUrl,
      coverFile: cover.coverFile,
      source: 'Saisie manuelle',
      manual: true,
    });
  };

  const confirmReset = () => {
    Alert.alert(
      'Revenir aux infos en ligne ?',
      'Vos modifications seront remplacées par les informations trouvées sur internet. Si le livre est introuvable en ligne, la fiche sera vide.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Remplacer',
          style: 'destructive',
          onPress: () => {
            // Seulement les photos non enregistrées : la recherche peut encore échouer.
            newPhotos.current.forEach(deleteCoverPhoto);
            newPhotos.current = [];
            onReset();
          },
        },
      ]
    );
  };

  const preview = coverUri(cover);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={cancel}>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.container, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.header}>
          <Pressable onPress={cancel} hitSlop={12}>
            <Text style={styles.headerLink}>Annuler</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{book ? 'Modifier le livre' : 'Nouveau livre'}</Text>
          <Pressable onPress={save} hitSlop={12} disabled={busy}>
            <Text style={[styles.headerLink, styles.bold, busy && styles.disabled]}>
              Enregistrer
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.isbn}>ISBN {isbn13}</Text>

          <View style={styles.coverRow}>
            <View style={styles.cover}>
              {busy ? (
                <ActivityIndicator />
              ) : preview ? (
                <Image source={{ uri: preview }} style={styles.coverImage} />
              ) : (
                <Text style={styles.coverEmpty}>Pas de couverture</Text>
              )}
            </View>
            <View style={styles.coverActions}>
              <SmallButton label="Prendre une photo" onPress={() => pickCover(true)} disabled={busy} />
              <SmallButton label="Choisir une image" onPress={() => pickCover(false)} disabled={busy} />
              {!!preview && (
                <SmallButton label="Retirer" onPress={removeCover} disabled={busy} danger />
              )}
            </View>
          </View>

          <Field
            label="Titre *"
            value={form.title}
            onChangeText={set('title')}
            error={error}
            autoCapitalize="sentences"
          />
          <Field label="Sous-titre" value={form.subtitle} onChangeText={set('subtitle')} />
          <Field
            label="Auteur(s)"
            hint="Séparez plusieurs auteurs par une virgule"
            value={form.authors}
            onChangeText={set('authors')}
            autoCapitalize="words"
          />
          <Field label="Éditeur" value={form.publisher} onChangeText={set('publisher')} />
          <Field
            label="Date de publication"
            placeholder="ex. 2007 ou mars 2007"
            value={form.publishedDate}
            onChangeText={set('publishedDate')}
          />

          {onReset && book?.manual && (
            <Pressable style={styles.reset} onPress={confirmReset}>
              <Text style={styles.resetText}>Revenir aux informations en ligne</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, hint, error, ...inputProps }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, error && styles.inputError]}
        placeholderTextColor="#aaa"
        autoCorrect={false}
        {...inputProps}
      />
      {(error || hint) && (
        <Text style={[styles.hint, error && styles.errorText]}>{error ?? hint}</Text>
      )}
    </View>
  );
}

function SmallButton({ label, onPress, disabled, danger }) {
  return (
    <Pressable
      style={[styles.smallBtn, disabled && styles.disabledBtn]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.smallBtnText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#111' },
  headerLink: { fontSize: 16, color: '#2563eb' },
  bold: { fontWeight: '700' },
  disabled: { color: '#bbb' },
  body: { padding: 16 },
  isbn: { color: '#666', fontSize: 14, marginBottom: 16 },
  coverRow: { flexDirection: 'row', gap: 16, marginBottom: 20 },
  cover: {
    width: 100,
    height: 150,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImage: { width: '100%', height: '100%' },
  coverEmpty: { color: '#888', fontSize: 12, textAlign: 'center', padding: 8 },
  coverActions: { flex: 1, gap: 10, justifyContent: 'center' },
  smallBtn: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  disabledBtn: { opacity: 0.5 },
  smallBtnText: { color: '#1e40af', fontSize: 15, fontWeight: '600' },
  danger: { color: '#dc2626' },
  field: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 6 },
  input: {
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    color: '#111',
  },
  inputError: { borderColor: '#dc2626' },
  hint: { fontSize: 12, color: '#888', marginTop: 4 },
  errorText: { color: '#dc2626' },
  reset: { marginTop: 8, padding: 12, alignItems: 'center' },
  resetText: { color: '#dc2626', fontSize: 15, fontWeight: '600' },
});
