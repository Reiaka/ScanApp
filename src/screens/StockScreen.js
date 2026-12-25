import { useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BookThumb from '../components/BookThumb';
import QuantityStepper from '../components/QuantityStepper';
import { searchStock, sortByTitle, totalUnits } from '../utils/inventory';
import { exportStockCsv } from '../services/exportStock';

export default function StockScreen({ stock, onClose, onOpen, onChangeQuantity, onDelete }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const items = useMemo(() => searchStock(sortByTitle(stock), query), [stock, query]);
  const outOfStock = stock.filter((i) => i.quantity === 0).length;

  // Un second appui pendant le partage provoquerait une erreur.
  const exporting = useRef(false);
  const exportCsv = async () => {
    if (exporting.current) return;
    exporting.current = true;
    try {
      await exportStockCsv(stock);
    } catch {
      Alert.alert('Export impossible', "Le fichier CSV n'a pas pu être créé ou partagé.");
    } finally {
      exporting.current = false;
    }
  };

  const confirmDelete = (item) => {
    Alert.alert(
      'Retirer cette référence du stock ?',
      `${item.book?.title ?? item.isbn13} (${item.quantity} ex.)`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Retirer', style: 'destructive', onPress: () => onDelete(item.isbn13) },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}
    >
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.headerLink}>‹ Scanner</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Stock</Text>
        <Pressable onPress={exportCsv} disabled={!stock.length} hitSlop={12}>
          <Text style={[styles.headerLink, !stock.length && styles.disabled]}>Exporter</Text>
        </Pressable>
      </View>

      <View style={styles.summary}>
        <Summary value={stock.length} label="références" />
        <Summary value={totalUnits(stock)} label="exemplaires" />
        <Summary value={outOfStock} label="en rupture" warn={outOfStock > 0} />
      </View>

      {stock.length > 0 && (
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher : titre, auteur, ISBN…"
          placeholderTextColor="#999"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      )}

      <FlatList
        data={items}
        keyExtractor={(i) => i.isbn13}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={!items.length && styles.emptyContainer}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {stock.length
              ? 'Aucun livre ne correspond à la recherche.'
              : 'Le stock est vide.\nScannez des livres en mode « Entrée +1 »\nou ajustez la quantité depuis la fiche d\'un livre.'}
          </Text>
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => onOpen(item)}
            onLongPress={() => confirmDelete(item)}
          >
            <BookThumb book={item.book} />
            <View style={styles.rowText}>
              <Text style={styles.title} numberOfLines={2}>
                {item.book?.title ?? 'Titre inconnu'}
              </Text>
              {!!item.book?.authors?.length && (
                <Text style={styles.authors} numberOfLines={1}>
                  {item.book.authors.join(', ')}
                </Text>
              )}
              <Text style={styles.meta}>{item.isbn13}</Text>
            </View>
            <QuantityStepper
              compact
              value={item.quantity}
              onChange={(q) => onChangeQuantity(item, q)}
            />
          </Pressable>
        )}
      />

      {!!stock.length && (
        <Text style={styles.tip}>Appui long sur un livre pour le retirer du stock</Text>
      )}
    </KeyboardAvoidingView>
  );
}

function Summary({ value, label, warn }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={[styles.summaryValue, warn && styles.warn]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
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
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#111' },
  headerLink: { fontSize: 16, color: '#2563eb', fontWeight: '600' },
  disabled: { color: '#bbb' },
  summary: {
    flexDirection: 'row',
    marginHorizontal: 16,
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    paddingVertical: 10,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: 20, fontWeight: '700', color: '#111' },
  summaryLabel: { fontSize: 12, color: '#666' },
  warn: { color: '#dc2626' },
  search: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  rowPressed: { backgroundColor: '#f3f4f6' },
  rowText: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: '#111' },
  authors: { fontSize: 13, color: '#444', marginTop: 2 },
  meta: { fontSize: 12, color: '#888', marginTop: 3 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: '#e5e7eb', marginLeft: 72 },
  emptyContainer: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { color: '#888', fontSize: 15, textAlign: 'center', lineHeight: 22 },
  tip: { textAlign: 'center', color: '#999', fontSize: 12, paddingVertical: 10 },
});
