import fs from 'fs';
import path from 'path';
import vm from 'vm';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const sttpnCode = fs.readFileSync(path.join(rootDir, 'gas', 'STTPn.gs'), 'utf8');
const fixFormatCode = fs.readFileSync(path.join(rootDir, 'gas', 'FixFormat.gs'), 'utf8');
const photoCode = fs.readFileSync(path.join(rootDir, 'gas', 'Photo.gs'), 'utf8');

const sandbox = {
  Logger: { log: () => {} },
  Session: { getScriptTimeZone: () => 'Asia/Jakarta' },
  Utilities: {
    formatDate: () => '05/11/2026',
    getUuid: () => '12345678-1234-1234-1234-1234567890ab'
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: () => 'testtoken1234567890',
      setProperty: () => {}
    })
  },
  getMasterSettings: () => ({
    template: '{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}',
    pejabat: 'REKA',
    kodeType: 'GEN',
    unit: 'PPO',
    ket: 'STTP',
    defaultProyek: 'All',
    defaultPic: 'Aang',
    startNoTahun: '1',
    startNoBulan: '1'
  })
};

vm.createContext(sandbox);
vm.runInContext(photoCode, sandbox);
vm.runInContext(sttpnCode, sandbox);
vm.runInContext(fixFormatCode, sandbox);

// 1. Test formatSttppNumber on Row 604
const sttppNo = sandbox.formatSttppNumber({
  noUrutTahun: '598',
  noUrutBulan: 4,
  kodePejabat: 'REKA',
  kodeType: 'GEN',
  unit: 'PPO',
  bulan: 'XI',
  tahun: 2026,
  ket: 'STTP'
});
assert.strictEqual(sttppNo, '598.04/REKA/STTP/PPO/XI/2026', 'STTPP number should match 598.04/REKA/STTP/PPO/XI/2026');
console.log('✓ Test 1 Passed: formatSttppNumber ->', sttppNo);

// 2. Test formatTanggalIndonesia
const tglStr = sandbox.formatTanggalIndonesia(new Date(2026, 10, 5), 'XI', 2026);
assert.strictEqual(tglStr, '5 November 2026', 'Tanggal Indonesia should be 5 November 2026');
console.log('✓ Test 2 Passed: formatTanggalIndonesia ->', tglStr);

// 3. Test extractInlineKodeAndDeskripsi on Row 4 & Row 5 patterns
const inline1 = sandbox.extractInlineKodeAndDeskripsi('22B58SP83101ASX00\tConnector Housing, Harting 09 32 018 *3101');
assert.strictEqual(inline1.kode, '22B58SP83101ASX00');
assert.strictEqual(inline1.deskripsi, 'Connector Housing, Harting 09 32 018 *3101');

const inline2 = sandbox.extractInlineKodeAndDeskripsi('22D17KU00015GCX00        Skun Fork non Insulated, KSP SNB S-1,25*1,5mmsq');
assert.strictEqual(inline2.kode, '22D17KU00015GCX00');
assert.strictEqual(inline2.deskripsi, 'Skun Fork non Insulated, KSP SNB S-1,25*1,5mmsq');
console.log('✓ Test 3 Passed: extractInlineKodeAndDeskripsi extracted Komat codes cleanly');

// 4. Test parseRowIntoMaterialItems on Row 604 (legacy 18-col multiline row)
const legacySchema = sandbox.getSttpColumnSchema(null);
const row604 = [
  601, null, '598', 4.0, 'REKA', 'GEN', 'PPO', 'XI', 2026.0, 'All', 'STTP', 'Aang',
  ' hydrogen peroxida \n sticker A3 glosy operation lamp \n mata bor nachi 5mm \n autosol \n velcrow 2cm \n resistor 1,5k ohm \n led hijau \n led merah \n housing led \nKipas Fan 5x5cm 24V\n',
  null,
  '1\n1\n2\n1\n1\n10\n6\n4\n10\n2',
  null,
  'Pcs\nLbr\nPcs\nPcs\nRoll Set\nPcs\nPcs\nPcs\nPcs\nPcs',
  null
];
const parsed604 = sandbox.parseRowIntoMaterialItems(row604, legacySchema);
assert.strictEqual(parsed604.length, 10, 'Row 604 should unpack into 10 items');
assert.strictEqual(parsed604[0].deskripsiSpesifikasi, 'hydrogen peroxida');
assert.strictEqual(parsed604[4].satuan, 'Roll Set');
assert.strictEqual(parsed604[9].deskripsiSpesifikasi, 'Kipas Fan 5x5cm 24V');
assert.strictEqual(parsed604[9].qty, '2');
console.log('✓ Test 4 Passed: parseRowIntoMaterialItems unpacked all 10 items from Row 604');

// 5. Test computeNextSttpNumbersFromPrev_ (same month/year, new month reset, new year reset)
const seqSameMonth = sandbox.computeNextSttpNumbersFromPrev_(595, 4, 'XI', 2026, 'XI', 2026, {});
assert.strictEqual(seqSameMonth.nextNoTahun, 596);
assert.strictEqual(seqSameMonth.nextNoBulan, 5);

const seqNewMonth = sandbox.computeNextSttpNumbersFromPrev_(598, 4, 'XI', 2026, 'XII', 2026, {});
assert.strictEqual(seqNewMonth.nextNoTahun, 599);
assert.strictEqual(seqNewMonth.nextNoBulan, 1);

const seqNewYear = sandbox.computeNextSttpNumbersFromPrev_(650, 28, 'XII', 2026, 'I', 2027, {});
assert.strictEqual(seqNewYear.nextNoTahun, 1);
assert.strictEqual(seqNewYear.nextNoBulan, 1);
console.log('✓ Test 5 Passed: computeNextSttpNumbersFromPrev_ resets NO URUT BULAN on new month and NO URUT TAHUN + BULAN on new year');

// 6. Test packItemsIntoMultilineRowData_ & collapseAndStandardizeSttpRowsInMemory_
const schema20 = sandbox.getSttpColumnSchema({
  getLastColumn: () => 20,
  getRange: () => ({
    getValues: () => [[
      'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
      'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET', 'PIC',
      'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA/TRAINSET', 'QTY', 'TOTAL', 'SATUAN', 'KETERANGAN'
    ]]
  })
});
const multiRows = [
  ['', new Date(2026, 10, 6), '599', 5, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '22B58SP83101ASX00', 'Connector Housing', '', 2, '', 'Pcs', ''],
  ['', new Date(2026, 10, 6), '599', 5, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 2, '', 'Sticker A3 Glossy', '', 1, '', 'Lbr', ''],
  ['', new Date(2026, 10, 6), '599', 5, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 3, '22D17KU00015GCX00', 'Skun Fork', '', 10, '', 'Pcs', '']
];
const collapseStats = sandbox.collapseAndStandardizeSttpRowsInMemory_(multiRows, schema20);
assert.strictEqual(collapseStats.collapsedRows.length, 1, '3 rows of STTPP 599 should collapse into 1 single row');
assert.strictEqual(collapseStats.collapsedGroupsCount, 1);
const collapsedRow = collapseStats.collapsedRows[0];
assert.strictEqual(collapsedRow[schema20.COL_NO_TAHUN - 1], '599', 'Header NO URUT TAHUN stays single value');
assert.strictEqual(collapsedRow[schema20.COL_ITEM - 1], '1\n2\n3', 'ITEM joins with \\n');
assert.strictEqual(collapsedRow[schema20.COL_KODE - 1], '22B58SP83101ASX00\n-\n22D17KU00015GCX00', 'KODE MATERIAL aligns line-by-line with - for empty kode');
assert.strictEqual(collapsedRow[schema20.COL_DESKRIPSI - 1], 'Connector Housing\nSticker A3 Glossy\nSkun Fork');
assert.strictEqual(collapsedRow[schema20.COL_QTY - 1], '2\n1\n10');
assert.strictEqual(collapsedRow[schema20.COL_SATUAN - 1], 'Pcs\nLbr\nPcs');

const unpackedFromCollapsed = sandbox.parseRowIntoMaterialItems(collapsedRow, schema20);
assert.strictEqual(unpackedFromCollapsed.length, 3);
assert.strictEqual(unpackedFromCollapsed[0].kode, '22B58SP83101ASX00');
assert.strictEqual(unpackedFromCollapsed[1].kode, '', 'Dash placeholder should unpack back to empty kode for printing');
assert.strictEqual(unpackedFromCollapsed[2].kode, '22D17KU00015GCX00');
console.log('✓ Test 6 Passed: Multi-row STTPP collapses into 1 aligned multiline row and unpacks cleanly for printing');

// 7. Test URL lines in KETERANGAN become photo refs and are excluded from item notes
const schema21 = sandbox.getSttpColumnSchema({
  getLastColumn: () => 21,
  getRange: () => ({
    getValues: () => [[
      'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
      'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET', 'PIC',
      'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA/TRAINSET', 'QTY', 'TOTAL', 'SATUAN', 'KETERANGAN', 'FOTO DOKUMENTASI'
    ]]
  })
});
assert.strictEqual(schema21.COL_FOTO, 21);
assert.strictEqual(schema21.TOTAL_COLS, 21);

const rowWithUrlInKet = [
  1, new Date(2026, 10, 6), '600', 6, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang',
  '1\n2', '22B58SP83101ASX00\n-', 'Connector Housing\nSticker A3', '', '2\n1', '', 'Pcs\nLbr',
  'Catatan Penting Item 1\nhttps://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view?usp=sharing',
  'https://drive.google.com/file/d/1ZyXwVuTsRqPoNmLkJiHgFeDcBa654321/view'
];
const extractedPhotos = sandbox.extractPhotoRefsFromRow_(rowWithUrlInKet, schema21);
assert.strictEqual(extractedPhotos.length, 2, 'Should extract 1 photo from Col U + 1 URL line from Col T');
const parsedItemsWithUrl = sandbox.parseRowIntoMaterialItems(rowWithUrlInKet, schema21);
assert.strictEqual(parsedItemsWithUrl.length, 2);
assert.strictEqual(parsedItemsWithUrl[0].keterangan, 'Catatan Penting Item 1');
assert.strictEqual(parsedItemsWithUrl[1].keterangan, '', 'URL line in KETERANGAN must not appear as item text note');
console.log('✓ Test 7 Passed: URL lines in KETERANGAN are extracted as photo refs and stripped from item notes');

// 8. Test collapsing 3 rows merges photo links from all rows into Col U (de-duplicated by Drive File ID)
const multiRowsWithPhotos = [
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '22B58SP83101ASX00', 'Connector Housing', '', 2, '', 'Pcs', '', 'https://drive.google.com/file/d/1PhotoFileIdAAAAAAAAAAAAAAA0001/view'],
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 2, '', 'Sticker A3 Glossy', '', 1, '', 'Lbr', 'https://drive.google.com/open?id=1PhotoFileIdAAAAAAAAAAAAAAA0001', 'https://drive.google.com/file/d/1PhotoFileIdBBBBBBBBBBBBBBB0002/view'],
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 3, '22D17KU00015GCX00', 'Skun Fork', '', 10, '', 'Pcs', 'Surplus Gudang', 'https://drive.google.com/file/d/1PhotoFileIdCCCCCCCCCCCCCCC0003/view']
];
const collapsePhotoStats = sandbox.collapseAndStandardizeSttpRowsInMemory_(multiRowsWithPhotos, schema21);
assert.strictEqual(collapsePhotoStats.collapsedRows.length, 1);
const collapsedPhotoRow = collapsePhotoStats.collapsedRows[0];
const mergedFotoCol = collapsedPhotoRow[schema21.COL_FOTO - 1].split('\n');
assert.strictEqual(mergedFotoCol.length, 3, 'Duplicate Drive file ID should be deduplicated into 3 unique photo links');
assert.strictEqual(collapsedPhotoRow[schema21.COL_KETERANGAN - 1], '-\n-\nSurplus Gudang', 'Item notes stay aligned in Col T without URLs');
console.log('✓ Test 8 Passed: Collapsing multi-row STTPP merges and deduplicates all photo links into Column U');

// 9. Test splitMultilineSttpRowsInMemory_ keeps photos only on Item 1's row
const splitPhotoResult = sandbox.splitMultilineSttpRowsInMemory_([collapsedPhotoRow], schema21);
assert.strictEqual(splitPhotoResult.expandedRows.length, 3, 'Collapsed row should split back into 3 item rows');
assert.strictEqual(splitPhotoResult.expandedRows[0][schema21.COL_FOTO - 1].split('\n').length, 3, 'Item 1 row keeps all 3 photo links');
assert.strictEqual(splitPhotoResult.expandedRows[1][schema21.COL_FOTO - 1], '', 'Item 2 row has empty COL_FOTO (no duplication)');
assert.strictEqual(splitPhotoResult.expandedRows[2][schema21.COL_FOTO - 1], '', 'Item 3 row has empty COL_FOTO (no duplication)');
console.log('✓ Test 9 Passed: Splitting multiline STTPP row keeps photo links on Item 1 row only');




