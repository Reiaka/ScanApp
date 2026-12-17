import { useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function formatDate(ms) {
  return new Date(ms).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Thumb({ uri }) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return <View style={[styles.thumb, styles.thumbEmpty]} />;
  }
  return (
    <Image source={{ uri }} style={styles.thumb} onError={() => setFailed(true)} />
  );
}

export default function HistoryScreen({ history, onClose, onOpen, onDelete, onClear }) {
  const insets = useSafeAreaInsets();

  const confirmDelete = (entry) => {
    Alert.alert(
      'Supprimer ce livre ?',
      entry.book?.title ?? entry.isbn13,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: () => onDelete(entry.isbn13) },
      ]
    );
  };

  const confirmClear = () => {
    Alert.alert('Effacer tout l\'historique ?', 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Tout effacer', style: 'destructive', onPress: onClear },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.headerLink}>‹ Scanner</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Historique ({history.length})</Text>
        <Pressable onPress={confirmClear} disabled={!history.length} hitSlop={12}>
          <Text style={[styles.headerLink, !history.length && styles.disabled]}>
            Effacer
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={history}
        keyExtractor={(e) => e.isbn13}
        contentContainerStyle={!history.length && styles.emptyContainer}
        ListEmptyComponent={
          <Text style={styles.empty}>Aucun livre scanné pour l'instant.</Text>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => onOpen(item)}
            onLongPress={() => confirmDelete(item)}
          >
            <Thumb uri={item.book?.coverUrl} />
            <View style={styles.rowText}>
              <Text style={styles.title} numberOfLines={2}>
                {item.book?.title ?? 'Titre inconnu'}
              </Text>
              {!!item.book?.authors?.length && (
                <Text style={styles.authors} numberOfLines={1}>
                  {item.book.authors.join(', ')}
                </Text>
              )}
              <Text style={styles.meta}>
                {item.isbn13} · {formatDate(item.scannedAt)}
              </Text>
            </View>
          </Pressable>
        )}
      />

      {!!history.length && (
        <Text style={styles.tip}>Appui long sur un livre pour le supprimer</Text>
      )}
    </View>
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
  headerLink: { fontSize: 16, color: '#2563eb', fontWeight: '600' },
  disabled: { color: '#bbb' },
  row: { flexDirection: 'row', gap: 12, padding: 12, paddingHorizontal: 16 },
  rowPressed: { backgroundColor: '#f3f4f6' },
  thumb: { width: 44, height: 66, borderRadius: 4, backgroundColor: '#e5e7eb' },
  thumbEmpty: {},
  rowText: { flex: 1, justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '600', color: '#111' },
  authors: { fontSize: 14, color: '#444', marginTop: 2 },
  meta: { fontSize: 12, color: '#888', marginTop: 4 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: '#e5e7eb', marginLeft: 72 },
  emptyContainer: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { color: '#888', fontSize: 16 },
  tip: { textAlign: 'center', color: '#999', fontSize: 12, paddingVertical: 12 },
});
