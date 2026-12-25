import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { exportStockCsv } from '../exportStock';

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn(function (dir, name) {
    this.uri = `${dir}/${name}`;
    this.create = jest.fn();
    this.write = jest.fn().mockResolvedValue();
  }),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

const stock = [
  { isbn13: '9780306406157', isbn10: null, quantity: 2, book: { title: 'Été' }, updatedAt: 0 },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(2026, 0, 5, 9, 7) });
  Sharing.shareAsync.mockResolvedValue();
});
afterEach(() => jest.useRealTimers());

test('écrit un fichier .csv daté puis le partage', async () => {
  await exportStockCsv(stock);
  const file = File.mock.instances[0];
  expect(file.create).toHaveBeenCalledWith({ overwrite: true });
  const content = file.write.mock.lastCall[0];
  expect(content.startsWith('\uFEFFISBN-13;')).toBe(true);
  expect(content).toContain('9780306406157;;Été;;2;');
  expect(Sharing.shareAsync).toHaveBeenCalledWith(
    'file:///cache/stock-scanapp-2026-01-05.csv',
    expect.objectContaining({ mimeType: 'text/csv' })
  );
});

test("transmet l'erreur si le partage échoue", async () => {
  Sharing.shareAsync.mockRejectedValue(new Error('refusé'));
  await expect(exportStockCsv(stock)).rejects.toThrow('refusé');
});
