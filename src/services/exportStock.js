// Export du stock dans un vrai fichier .csv, proposé via la feuille de partage
// (Fichiers, Drive, e-mail…).

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { toCsv } from '../utils/inventory';

// Sans cette marque (BOM), Excel lit mal les accents d'un CSV en UTF-8.
const BOM = '\uFEFF';

// "stock-scanapp-AAAA-MM-JJ.csv", à la date du téléphone.
function fileName(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `stock-scanapp-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.csv`;
}

/** Écrit le stock dans un fichier CSV temporaire (cache) puis ouvre le partage. */
export async function exportStockCsv(stock) {
  const file = new File(Paths.cache, fileName(new Date()));
  file.create({ overwrite: true });
  await file.write(BOM + toCsv(stock));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Exporter le stock',
  });
}
