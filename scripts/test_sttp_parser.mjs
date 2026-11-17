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
  SpreadsheetApp: {
    BorderStyle: { SOLID: 'SOLID' }
  },
  HtmlService: {
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
    createHtmlOutput: (html) => {
      const obj = {
        _html: html,
        _title: '',
        setTitle(t) { obj._title = t; return obj; },
        addMetaTag() { return obj; },
        setXFrameOptionsMode() { return obj; },
        getContent() { return obj._html; }
      };
      return obj;
    },
    createTemplateFromFile: (name) => {
      const tpl = {
        _name: name,
        evaluate() {
          const obj = {
            _title: '',
            setTitle(t) { obj._title = t; return obj; },
            addMetaTag() { return obj; },
            setXFrameOptionsMode() { return obj; },
            getContent() { return 'TEMPLATE:' + name; }
          };
          return obj;
        }
      };
      return tpl;
    }
  },
  PAGE_SIZE: 15,
  getLogoSafe: () => 'data:image/png;base64,test',
  getMasterSettings: () => ({
    template: '{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}',
    pejabat: 'REKA',
    kodeType: 'GEN',
    unit: 'PPO',
    ket: 'STTP',
    defaultProyek: 'All',
    defaultPic: '',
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
assert.strictEqual(collapsedRow[schema20.COL_TOTAL - 1], 13, 'TOTAL column should sum all item quantities (2 + 1 + 10 = 13)');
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

// 8. Test collapsing 3 rows merges and deduplicates photo links into COL_FOTO separated by ", "
const multiRowsWithPhotos = [
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '22B58SP83101ASX00', 'Connector Housing', '', 2, '', 'Pcs', '', 'https://drive.google.com/file/d/1PhotoFileIdAAAAAAAAAAAAAAA0001/view'],
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 2, '', 'Sticker A3 Glossy', '', 1, '', 'Lbr', 'https://drive.google.com/open?id=1PhotoFileIdAAAAAAAAAAAAAAA0001', 'https://drive.google.com/file/d/1PhotoFileIdBBBBBBBBBBBBBBB0002/view'],
  ['', new Date(2026, 10, 6), '601', 7, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 3, '22D17KU00015GCX00', 'Skun Fork', '', 10, '', 'Pcs', 'Surplus Gudang', 'https://drive.google.com/file/d/1PhotoFileIdCCCCCCCCCCCCCCC0003/view']
];
const collapsePhotoStats = sandbox.collapseAndStandardizeSttpRowsInMemory_(multiRowsWithPhotos, schema21);
assert.strictEqual(collapsePhotoStats.collapsedRows.length, 1);
const collapsedPhotoRow = collapsePhotoStats.collapsedRows[0];
const mergedFotoCol = collapsedPhotoRow[schema21.COL_FOTO - 1].split(', ');
assert.strictEqual(mergedFotoCol.length, 3, 'Duplicate Drive file ID should be deduplicated into 3 unique photo links separated by ", "');
assert.strictEqual(collapsedPhotoRow[schema21.COL_KETERANGAN - 1], '-\n-\nSurplus Gudang', 'Item notes stay aligned in Col T without URLs');
console.log('✓ Test 8 Passed: Collapsing multi-row STTPP merges and deduplicates photo links with ", " separator in Column U');

// 9. Test splitMultilineSttpRowsInMemory_ keeps comma-separated photo links on Item 1's row only
const splitPhotoResult = sandbox.splitMultilineSttpRowsInMemory_([collapsedPhotoRow], schema21);
assert.strictEqual(splitPhotoResult.expandedRows.length, 3, 'Collapsed row should split back into 3 item rows');
assert.strictEqual(splitPhotoResult.expandedRows[0][schema21.COL_FOTO - 1].split(', ').length, 3, 'Item 1 row keeps all 3 comma-separated photo links');
assert.strictEqual(splitPhotoResult.expandedRows[1][schema21.COL_FOTO - 1], '', 'Item 2 row has empty COL_FOTO (no duplication)');
assert.strictEqual(splitPhotoResult.expandedRows[2][schema21.COL_FOTO - 1], '', 'Item 3 row has empty COL_FOTO (no duplication)');
console.log('✓ Test 9 Passed: Splitting multiline STTPP row keeps photo links on Item 1 row only');

// 10. Test Schema & Operations when Column K (KET) is DELETED from spreadsheet
const schemaWithoutKet = sandbox.getSttpColumnSchema({
  getLastColumn: () => 20,
  getRange: () => ({
    getValues: () => [
      [
        'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
        'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'PIC',
        'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA/TRAINSET', 'QTY', 'TOTAL', 'SATUAN', 'KETERANGAN', 'FOTO DOKUMENTASI'
      ],
      []
    ]
  })
});

assert.strictEqual(schemaWithoutKet.COL_KET, 0, 'COL_KET must be 0 when Column K is deleted');
assert.strictEqual(schemaWithoutKet.COL_PIC, 11, 'PIC moves to Column 11');
assert.strictEqual(schemaWithoutKet.COL_ITEM, 12, 'ITEM moves to Column 12');
assert.strictEqual(schemaWithoutKet.COL_KODE, 13, 'KODE moves to Column 13');
assert.strictEqual(schemaWithoutKet.COL_DESKRIPSI, 14, 'DESKRIPSI moves to Column 14');
assert.strictEqual(schemaWithoutKet.COL_KERETA, 15, 'KERETA moves to Column 15');
assert.strictEqual(schemaWithoutKet.COL_QTY, 16, 'QTY moves to Column 16');
assert.strictEqual(schemaWithoutKet.COL_TOTAL, 17, 'TOTAL moves to Column 17');
assert.strictEqual(schemaWithoutKet.COL_SATUAN, 18, 'SATUAN moves to Column 18');
assert.strictEqual(schemaWithoutKet.COL_KETERANGAN, 19, 'KETERANGAN moves to Column 19');
assert.strictEqual(schemaWithoutKet.COL_FOTO, 20, 'FOTO moves to Column 20');
assert.strictEqual(schemaWithoutKet.TOTAL_COLS, 20, 'TOTAL_COLS becomes 20');

// Test collapsing multi-row data with the 20-col schema (no KET column)
const multiRowsNoKet = [
  ['', new Date(2026, 10, 6), '602', 8, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'Aang', 1, '22B58SP83101ASX00', 'Connector Housing', '', 2, '', 'Pcs', 'Catatan 1', 'https://drive.google.com/file/d/1PhotoNoKet0001/view'],
  ['', new Date(2026, 10, 6), '602', 8, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'Aang', 2, '', 'Sticker A3 Glossy', '', 1, '', 'Lbr', '', '']
];

const collapsedNoKetStats = sandbox.collapseAndStandardizeSttpRowsInMemory_(multiRowsNoKet, schemaWithoutKet);
assert.strictEqual(collapsedNoKetStats.collapsedRows.length, 1);
const collapsedNoKet = collapsedNoKetStats.collapsedRows[0];
assert.strictEqual(collapsedNoKet.length, 20);
assert.strictEqual(collapsedNoKet[schemaWithoutKet.COL_NO_TAHUN - 1], '602');
assert.strictEqual(collapsedNoKet[schemaWithoutKet.COL_PIC - 1], 'Aang');
assert.strictEqual(collapsedNoKet[schemaWithoutKet.COL_ITEM - 1], '1\n2');
assert.strictEqual(collapsedNoKet[schemaWithoutKet.COL_DESKRIPSI - 1], 'Connector Housing\nSticker A3 Glossy');
assert.strictEqual(collapsedNoKet[schemaWithoutKet.COL_FOTO - 1], 'https://drive.google.com/file/d/1PhotoNoKet0001/view');

// Formatting STTPP number still uses default settings.ket = "STTP" even though COL_KET is 0!
const formattedNoKet = sandbox.formatSttppNumber({
  noUrutTahun: collapsedNoKet[schemaWithoutKet.COL_NO_TAHUN - 1],
  noUrutBulan: collapsedNoKet[schemaWithoutKet.COL_NO_BULAN - 1],
  kodePejabat: collapsedNoKet[schemaWithoutKet.COL_PEJABAT - 1],
  kodeType: collapsedNoKet[schemaWithoutKet.COL_TYPE - 1],
  unit: collapsedNoKet[schemaWithoutKet.COL_UNIT - 1],
  bulan: collapsedNoKet[schemaWithoutKet.COL_BULAN - 1],
  tahun: collapsedNoKet[schemaWithoutKet.COL_TAHUN - 1]
});
assert.strictEqual(formattedNoKet, '602.08/REKA/STTP/PPO/XI/2026', 'STTPP number format must remain valid 602.08/REKA/STTP/PPO/XI/2026 without Column K');
console.log('✓ Test 10 Passed: Deleting Column K (KET) shifts all columns cleanly, auto-detects schema, and formats valid STTPP number');

// 11. Test cleanupDuplicateColumns removes duplicate ITEM (Col 13) & KODE MATERIAL (Col 14)
let deletedCols = [];
let setValuesLog = [];
const mockDuplicateSheet = {
  getLastColumn: () => 22,
  getMaxColumns: () => 22,
  deleteColumns: (start, count) => {
    deletedCols.push({ start, count });
  },
  getRange: (r, c, nr, nc) => ({
    getValues: () => [
      [
        'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
        'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'PIC',
        'ITEM (SemiOto)', 'ITEM', 'KODE MATERIAL', 'KODE MATERIAL', 'DESKRIPSI BARANG',
        'KERETA/TRAINSET', 'QTY', 'TOTAL', 'SATUAN', 'KETERANGAN', 'FOTO DOKUMENTASI'
      ],
      []
    ],
    setValue: (val) => {
      setValuesLog.push({ r, c, val });
    },
    setValues: () => {},
    mergeVertically: () => {},
    clearContent: () => {}
  })
};

const cleanupSuccess = sandbox.cleanupDuplicateColumns(mockDuplicateSheet);
assert.strictEqual(cleanupSuccess, true, 'cleanupDuplicateColumns must return true when duplicates found');
assert.strictEqual(deletedCols.length, 1);
assert.strictEqual(deletedCols[0].start, 13);
assert.strictEqual(deletedCols[0].count, 2);
console.log('✓ Test 11 Passed: cleanupDuplicateColumns successfully detects and deletes duplicate columns 13 and 14');

// 12. Test multiline collapse sums QTY into TOTAL column and preserves all items
const user5Rows = [
  ['', new Date(2026, 10, 10), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '', 'Test', '', 1, 1, 'Pcs', '-'],
  ['', new Date(2026, 10, 10), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 2, '', 'Test 1', '', 1, 1, 'Pcs', '-'],
  ['', new Date(2026, 10, 10), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 3, '', 'Test 2', '', 2, 2, 'Pcs', '-'],
  ['', new Date(2026, 10, 10), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 4, '', 'Test 3', '', 3, 3, 'Pcs', '-'],
  ['', new Date(2026, 10, 10), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 5, '', 'Test 4', '', 4, 4, 'Pcs', '-']
];
const userCollapsed = sandbox.collapseAndStandardizeSttpRowsInMemory_(user5Rows, schema20);
assert.strictEqual(userCollapsed.collapsedRows.length, 1);
const userRow = userCollapsed.collapsedRows[0];
assert.strictEqual(userRow[schema20.COL_QTY - 1], '1\n1\n2\n3\n4', 'QTY must keep all item lines');
assert.strictEqual(userRow[schema20.COL_TOTAL - 1], 11, 'TOTAL must calculate sum 1 + 1 + 2 + 3 + 4 = 11 instead of keeping only 1');
console.log('✓ Test 12 Passed: Collapsing multi-row STTPP sums QTY [1, 1, 2, 3, 4] into TOTAL = 11');

// 13. Test per-item KETERANGAN notes stay aligned when extra photo URL line is appended
const rowKetPlusPhotoUrl = [
  1, new Date(2026, 10, 6), '603', 9, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', '',
  '1\n2', '22B58SP83101ASX00\n-', 'Connector Housing\nSticker A3', '', '2\n1', '', 'Pcs\nLbr',
  'Catatan 1\nCatatan 2\nhttps://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view',
  ''
];
const parsedKetAligned = sandbox.parseRowIntoMaterialItems(rowKetPlusPhotoUrl, schema21);
assert.strictEqual(parsedKetAligned.length, 2);
assert.strictEqual(parsedKetAligned[0].keterangan, 'Catatan 1', 'Item 1 must retain Catatan 1');
assert.strictEqual(parsedKetAligned[1].keterangan, 'Catatan 2', 'Item 2 must retain Catatan 2 even with appended photo URL');
console.log('✓ Test 13 Passed: Per-item KETERANGAN notes stay aligned when photo URL lines are appended');

// 14. Test COL_KERETA values across multiple items collapse and unpack cleanly
const multiRowsKereta = [
  ['', new Date(2026, 10, 6), '604', 10, 'REKA', 'GEN', 'PPO', 'XI', 2026, '612', 'STTP', '', 1, '22B58SP83101ASX00', 'Connector Housing', 'TS 1', 2, '', 'Pcs', '', ''],
  ['', new Date(2026, 10, 6), '604', 10, 'REKA', 'GEN', 'PPO', 'XI', 2026, '612', 'STTP', '', 2, '', 'Sticker A3 Glossy', 'TS 2', 1, '', 'Lbr', '', ''],
  ['', new Date(2026, 10, 6), '604', 10, 'REKA', 'GEN', 'PPO', 'XI', 2026, '612', 'STTP', '', 3, '22D17KU00015GCX00', 'Skun Fork', '', 10, '', 'Pcs', '', '']
];
const collapsedKeretaStats = sandbox.collapseAndStandardizeSttpRowsInMemory_(multiRowsKereta, schema21);
assert.strictEqual(collapsedKeretaStats.collapsedRows.length, 1);
const collapsedKeretaRow = collapsedKeretaStats.collapsedRows[0];
assert.strictEqual(collapsedKeretaRow[schema21.COL_KERETA - 1], 'TS 1\nTS 2\n-', 'KERETA must collapse across items with dash placeholder for empty');
const splitKeretaRes = sandbox.splitMultilineSttpRowsInMemory_([collapsedKeretaRow], schema21);
assert.strictEqual(splitKeretaRes.expandedRows.length, 3);
assert.strictEqual(splitKeretaRes.expandedRows[0][schema21.COL_KERETA - 1], 'TS 1');
assert.strictEqual(splitKeretaRes.expandedRows[1][schema21.COL_KERETA - 1], 'TS 2');
assert.strictEqual(splitKeretaRes.expandedRows[2][schema21.COL_KERETA - 1], '');
console.log('✓ Test 14 Passed: COL_KERETA values preserve per-item trainsets across collapse and split');

// 15. Test buildSttpPrintPayloadFromRows_ disambiguates duplicate NO URUT TAHUN = 001 across 2026 and 2027
const multiYearRows = [
  [1, new Date(2026, 0, 5), '001', 1, 'REKA', 'GEN', 'PPO', 'I', 2026, 'All', 'STTP', '', 1, '', 'Barang Tahun 2026', '', 2, 2, 'Pcs', '', ''],
  [2, new Date(2027, 0, 4), '001', 1, 'REKA', 'GEN', 'PPO', 'I', 2027, 'All', 'STTP', '', 1, '', 'Barang Tahun 2027', '', 5, 5, 'Set', '', '']
];
const payload2026 = sandbox.buildSttpPrintPayloadFromRows_(multiYearRows, schema21, '001', 2026);
assert.ok(payload2026, 'Payload for 2026 should resolve');
assert.strictEqual(payload2026.materialList.length, 1, 'Should not merge 2026 and 2027 items');
assert.strictEqual(payload2026.materialList[0].deskripsiSpesifikasi, 'Barang Tahun 2026');
assert.strictEqual(payload2026.data.header.noSttpp, '001.01/REKA/STTP/PPO/I/2026');

const payloadLatestDefault = sandbox.buildSttpPrintPayloadFromRows_(multiYearRows, schema21, '001');
assert.ok(payloadLatestDefault, 'Payload without preferredYear should resolve to latest year');
assert.strictEqual(payloadLatestDefault.materialList.length, 1);
assert.strictEqual(payloadLatestDefault.materialList[0].deskripsiSpesifikasi, 'Barang Tahun 2027');
assert.strictEqual(payloadLatestDefault.data.header.noSttpp, '001.01/REKA/STTP/PPO/I/2027');
console.log('✓ Test 15 Passed: buildSttpPrintPayloadFromRows_ separates duplicate NO URUT TAHUN across years');

// 16. Test doGet(e) blocks missing or mismatched ?k= token and allows valid ?k= token
const deniedMissing = sandbox.doGet({ parameter: {} });
assert.ok(deniedMissing.getContent().includes('Link Kamera Tidak Valid'), 'doGet without ?k= must return denied page');
const deniedWrong = sandbox.doGet({ parameter: { k: 'wrongtoken' } });
assert.ok(deniedWrong.getContent().includes('Link Kamera Tidak Valid'), 'doGet with wrong ?k= must return denied page');
const allowedValid = sandbox.doGet({ parameter: { k: 'testtoken1234567890' } });
assert.strictEqual(allowedValid.getContent(), 'TEMPLATE:MobileUpload', 'doGet with valid ?k= must render MobileUpload');
console.log('✓ Test 16 Passed: doGet(e) enforces valid ?k= token and blocks missing/invalid tokens');

// 17. Test getWriteColsWithoutFoto_ and collapseSttpGroupRangeAndShiftTrailingRow_ merges photos with ", "
assert.strictEqual(sandbox.getWriteColsWithoutFoto_(schema21), 20, '21-col schema with trailing COL_FOTO has 20 non-photo columns (Col A..T)');
const collapseWriteCalls = [];
const sheetGridRows = {
  10: [1, new Date(2026, 10, 6), '700', 11, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '', 'Barang Satu', '', 2, 2, 'Pcs', '', 'https://drive.google.com/file/d/1KeepRow5PhotoId/view'],
  11: [2, new Date(2026, 10, 6), '700', 11, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 2, '', 'Barang Dua', '', 3, 3, 'Pcs', '', 'https://drive.google.com/file/d/1KeepRow6PhotoId/view'],
  12: [3, new Date(2026, 10, 6), '701', 12, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '', 'Barang Baru', '', 1, 1, 'Set', '', '']
};
const mockCollapseSheet = {
  getLastRow: () => 12,
  getRange: (startRow, startCol, numRows, numCols) => ({
    getValues: () => {
      const out = [];
      for (let rr = 0; rr < numRows; rr++) {
        out.push((sheetGridRows[startRow + rr] || []).slice(startCol - 1, startCol - 1 + numCols));
      }
      return out;
    },
    setValues: (matrix) => {
      collapseWriteCalls.push({ startRow, startCol, numRows, numCols, matrix });
      for (let rr = 0; rr < matrix.length; rr++) {
        const target = sheetGridRows[startRow + rr];
        for (let cc = 0; cc < matrix[rr].length; cc++) {
          target[startCol - 1 + cc] = matrix[rr][cc];
        }
      }
    },
    setWrap: () => ({ setVerticalAlignment: () => {} })
  }),
  autoResizeRows: () => {},
  setActiveRange: () => {}
};
const collapsedRes = sandbox.collapseSttpGroupRangeAndShiftTrailingRow_(
  mockCollapseSheet,
  10,
  11,
  12,
  sheetGridRows[12].slice(),
  schema21,
  14
);
assert.strictEqual(collapsedRes, true);
assert.strictEqual(collapseWriteCalls.length, 1);
assert.strictEqual(collapseWriteCalls[0].numCols, 21, 'Collapse batch write writes all 21 columns including merged COL_FOTO');
assert.strictEqual(
  sheetGridRows[10][20],
  'https://drive.google.com/file/d/1KeepRow5PhotoId/view, https://drive.google.com/file/d/1KeepRow6PhotoId/view',
  'Row 10 Col U photo must merge links from both rows separated by ", "'
);
assert.strictEqual(sheetGridRows[11][20], '', 'Row 11 Col U is updated to shifted Row 12 photo (empty) after merge');
assert.strictEqual(sheetGridRows[10][schema21.COL_DESKRIPSI - 1], 'Barang Satu\nBarang Dua', 'Items still collapse into multiline row 10');
console.log('✓ Test 17 Passed: collapseSttpGroupRangeAndShiftTrailingRow_ merges photo links with ", " separator');

// 18. Test generateSampleSttpData creates realistic test documents with completely blank COL_FOTO
const sampleGrid = {};
let sampleLastRow = 9;
const mockSampleSheet = {
  getLastRow: () => sampleLastRow,
  getMaxColumns: () => 21,
  getRange: (startRow, startCol, numRows, numCols) => ({
    getValues: () => {
      const out = [];
      for (let rr = 0; rr < numRows; rr++) {
        const rowData = sampleGrid[startRow + rr] || new Array(numCols).fill('');
        out.push(rowData.slice(startCol - 1, startCol - 1 + numCols));
      }
      return out;
    },
    setValues: (matrix) => {
      for (let rr = 0; rr < matrix.length; rr++) {
        const targetRow = startRow + rr;
        if (!sampleGrid[targetRow]) {
          sampleGrid[targetRow] = new Array(21).fill('');
        }
        for (let cc = 0; cc < matrix[rr].length; cc++) {
          sampleGrid[targetRow][startCol - 1 + cc] = matrix[rr][cc];
        }
        if (targetRow > sampleLastRow) sampleLastRow = targetRow;
      }
    },
    setNumberFormat: () => {},
    setVerticalAlignment: () => {},
    setHorizontalAlignment: () => {},
    setWrap: () => {},
    setFontFamily: () => {},
    setFontSize: () => {},
    setBorder: () => {}
  }),
  autoResizeRows: () => {},
  setActiveRange: () => {}
};

const sampleResult = sandbox.generateSampleSttpData(5, mockSampleSheet);
assert.strictEqual(sampleResult.success, true, 'generateSampleSttpData must return success: true');
assert.strictEqual(sampleResult.docsCreated, 5, 'Must generate exactly 5 documents');
assert.ok(sampleResult.rowsAdded >= 5, 'Rows added should be at least 5 (since some docs are multi-row)');

// Verify that EVERY generated row has COL_FOTO (Col 21) completely blank
for (let r = sampleResult.startRow; r <= sampleResult.endRow; r++) {
  const rowVals = sampleGrid[r];
  assert.ok(rowVals, `Row ${r} must exist in grid`);
  assert.strictEqual(rowVals[schema21.COL_FOTO - 1], '', `Row ${r} COL_FOTO must be empty string`);
}

// Verify that generated rows can be cleanly collapsed in memory without errors
const allSampleRows = [];
for (let r = sampleResult.startRow; r <= sampleResult.endRow; r++) {
  allSampleRows.push(sampleGrid[r]);
}
const collapsedSample = sandbox.collapseAndStandardizeSttpRowsInMemory_(allSampleRows, schema21);
assert.strictEqual(collapsedSample.collapsedRows.length, 5, 'Collapsing all sample rows must result in exactly 5 STTPP rows');
for (const cRow of collapsedSample.collapsedRows) {
  assert.strictEqual(cRow[schema21.COL_FOTO - 1], '', 'Collapsed rows must retain blank COL_FOTO');
}

// Verify that print payload can be built for the generated docs
const firstNoTahun = sampleResult.firstNoTahun;
const printSamplePayload = sandbox.buildSttpPrintPayloadFromRows_(allSampleRows, schema21, firstNoTahun);
assert.ok(printSamplePayload, 'Print payload must build successfully from sample data');
assert.ok(printSamplePayload.materialList.length > 0, 'Material list must not be empty');
console.log('✓ Test 18 Passed: generateSampleSttpData creates realistic test data and leaves COL_FOTO completely blank');

// 19. Test getSttpColumnSchema detects headers when headers are placed on Row 8 and Row 9 (with rows 1-7 for logo/title)
const mockRow89Sheet = {
  getLastColumn: () => 21,
  getRange: (startRow, startCol, numRows, numCols) => {
    const matrix = [];
    for (let r = 1; r <= numRows; r++) {
      const row = new Array(numCols).fill('');
      if (r === 1) {
        row[0] = 'PT REKA METRIDA - STTPP 2026';
      } else if (r === 8) {
        row[0] = 'NO';
        row[1] = 'TANGGAL';
        row[2] = 'NO URUT TAHUN';
        row[3] = 'NO URUT BULAN';
        row[4] = 'KODE PEJABAT';
        row[5] = 'KODE TYPE';
        row[6] = 'UNIT';
        row[7] = 'BULAN';
        row[8] = 'TAHUN';
        row[9] = 'PROYEK';
        row[10] = 'PIC';
        row[11] = 'ITEM';
        row[12] = 'KODE MATERIAL';
        row[13] = 'DESKRIPSI BARANG';
        row[14] = 'KERETA';
        row[15] = 'QTY';
        row[16] = 'TOTAL';
        row[17] = 'SATUAN';
        row[18] = 'KETERANGAN';
        row[19] = 'FOTO DOKUMENTASI';
      }
      matrix.push(row);
    }
    return { getValues: () => matrix };
  }
};
const customHeaderSchema = sandbox.getSttpColumnSchema(mockRow89Sheet);
assert.strictEqual(customHeaderSchema.COL_NO, 1);
assert.strictEqual(customHeaderSchema.COL_TANGGAL, 2);
assert.strictEqual(customHeaderSchema.COL_ITEM, 12);
assert.strictEqual(customHeaderSchema.COL_DESKRIPSI, 14);
assert.strictEqual(customHeaderSchema.COL_FOTO, 20);
console.log('✓ Test 19 Passed: getSttpColumnSchema successfully detects headers on Row 8/9 with rows 1-7 for custom title/logo');

// 20. Test getSttpListForMobile returns [] on clean/empty/header-only rows and lists valid STTPP rows at Row 10+
const header21Row = [
  'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
  'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET', 'PIC',
  'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA', 'QTY', 'TOTAL', 'SATUAN', 'KETERANGAN', 'FOTO DOKUMENTASI'
];
const colnum21Row = Array.from({ length: 21 }, (_, idx) => idx + 1);
let mobileSheetRows = {
  8: header21Row.slice(),
  10: colnum21Row.slice(),
  11: header21Row.slice(),
  12: ['', '', '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', '', '', '', '', '', '', '', '', '', ''],
  13: new Array(21).fill('')
};
let mobileLastRow = 13;
const mockMobileSheet = {
  getLastColumn: () => 21,
  getLastRow: () => mobileLastRow,
  getRange: (startRow, startCol, numRows, numCols) => ({
    getValues: () => {
      const out = [];
      for (let rr = 0; rr < numRows; rr++) {
        const rowData = mobileSheetRows[startRow + rr] || new Array(21).fill('');
        out.push(rowData.slice(startCol - 1, startCol - 1 + numCols));
      }
      return out;
    }
  })
};
sandbox.SpreadsheetApp.getActiveSpreadsheet = () => ({
  getSheetByName: (name) => (name === 'STTP 2026' ? mockMobileSheet : null)
});

const emptyMobileList = sandbox.getSttpListForMobile('testtoken1234567890', '');
assert.strictEqual(emptyMobileList.length, 0, 'Clean/header-only/orphan rows must yield 0 mobile choices');

mobileSheetRows[14] = [1, new Date(2026, 10, 16), '001', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 'Aang', 1, '22B58SP83101ASX00', 'Connector Housing', 'TS 1', 2, 2, 'Pcs', '-', ''];
mobileLastRow = 14;
const populatedMobileList = sandbox.getSttpListForMobile('testtoken1234567890', '');
assert.strictEqual(populatedMobileList.length, 1, 'Valid STTPP row at Row 10+ must yield 1 mobile choice');
assert.strictEqual(populatedMobileList[0].noUrutTahun, '001');
assert.strictEqual(populatedMobileList[0].itemCount, 1);
console.log('✓ Test 20 Passed: getSttpListForMobile filters empty/header/colnum rows and returns valid STTPP choices');

// 21. Test new layout where PIC is moved after SATUAN (cols 12..21: ITEM, KODE, DESKRIPSI, KERETA, QTY, TOTAL, SATUAN, PIC, KETERANGAN, FOTO)
const mockPicAfterSatuanSheet = {
  getLastColumn: () => 21,
  getRange: (startRow, startCol, numRows, numCols) => {
    const headers = [
      'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
      'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET',
      'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA', 'QTY', 'TOTAL', 'SATUAN', 'PIC', 'KETERANGAN', 'FOTO DOKUMENTASI'
    ];
    const matrix = [];
    for (let r = 1; r <= numRows; r++) {
      matrix.push(r === 9 ? headers.slice(startCol - 1, startCol - 1 + numCols) : new Array(numCols).fill(''));
    }
    return { getValues: () => matrix };
  }
};
const schemaPicAfterSatuan = sandbox.getSttpColumnSchema(mockPicAfterSatuanSheet);
assert.strictEqual(schemaPicAfterSatuan.COL_ITEM, 12, 'ITEM shifts to Col 12');
assert.strictEqual(schemaPicAfterSatuan.COL_KODE, 13, 'KODE shifts to Col 13');
assert.strictEqual(schemaPicAfterSatuan.COL_DESKRIPSI, 14, 'DESKRIPSI shifts to Col 14');
assert.strictEqual(schemaPicAfterSatuan.COL_SATUAN, 18, 'SATUAN shifts to Col 18');
assert.strictEqual(schemaPicAfterSatuan.COL_PIC, 19, 'PIC moves to Col 19 after SATUAN');
assert.strictEqual(schemaPicAfterSatuan.COL_KETERANGAN, 20, 'KETERANGAN is Col 20');
assert.strictEqual(schemaPicAfterSatuan.COL_FOTO, 21, 'FOTO stays at Col 21');

const sharedPicRows = [
  [1, new Date(2026, 10, 16), '800', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 1, '22B58SP83101ASX00', 'Connector Housing', 'TS 1', 2, 2, 'Pcs', 'Aang', 'Catatan 1', ''],
  [2, new Date(2026, 10, 16), '800', 1, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 2, '', 'Sticker A3', 'TS 1', 1, 1, 'Lbr', 'Aang', 'Catatan 2', '']
];
const collapsedSharedPic = sandbox.collapseAndStandardizeSttpRowsInMemory_(sharedPicRows, schemaPicAfterSatuan);
assert.strictEqual(collapsedSharedPic.collapsedRows.length, 1);
const sharedPicRow = collapsedSharedPic.collapsedRows[0];
assert.strictEqual(sharedPicRow[schemaPicAfterSatuan.COL_PIC - 1], 'Aang', 'Shared PIC stays single value');
const splitSharedPic = sandbox.splitMultilineSttpRowsInMemory_([sharedPicRow], schemaPicAfterSatuan);
assert.strictEqual(splitSharedPic.expandedRows.length, 2);
assert.strictEqual(splitSharedPic.expandedRows[0][schemaPicAfterSatuan.COL_PIC - 1], 'Aang');
assert.strictEqual(splitSharedPic.expandedRows[1][schemaPicAfterSatuan.COL_PIC - 1], 'Aang');

const distinctPicRows = [
  [1, new Date(2026, 10, 16), '801', 2, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 1, '22B58SP83101ASX00', 'Connector Housing', 'TS 1', 2, 2, 'Pcs', 'Aang', 'Catatan 1', ''],
  [2, new Date(2026, 10, 16), '801', 2, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 2, '', 'Sticker A3', 'TS 1', 1, 1, 'Lbr', 'Budi', 'Catatan 2', '']
];
const collapsedDistinctPic = sandbox.collapseAndStandardizeSttpRowsInMemory_(distinctPicRows, schemaPicAfterSatuan);
assert.strictEqual(collapsedDistinctPic.collapsedRows.length, 1);
const distinctPicRow = collapsedDistinctPic.collapsedRows[0];
assert.strictEqual(distinctPicRow[schemaPicAfterSatuan.COL_PIC - 1], 'Aang\nBudi', 'Distinct PIC values collapse with \\n');
const splitDistinctPic = sandbox.splitMultilineSttpRowsInMemory_([distinctPicRow], schemaPicAfterSatuan);
assert.strictEqual(splitDistinctPic.expandedRows.length, 2);
assert.strictEqual(splitDistinctPic.expandedRows[0][schemaPicAfterSatuan.COL_PIC - 1], 'Aang');
assert.strictEqual(splitDistinctPic.expandedRows[1][schemaPicAfterSatuan.COL_PIC - 1], 'Budi');
console.log('✓ Test 21 Passed: PIC after SATUAN schema resolves accurately and handles shared & per-item PIC across collapse/split');

// 22. Test auto un-merge (expandCollapsedSttpRowAndAppendTrailingRow_ + onEdit) when typing next ITEM or blank ITEM + DESKRIPSI below collapsed STTPP
sandbox.verifyAppSignature = () => true;
const headerUnmerge21 = [
  'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
  'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET',
  'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA', 'QTY', 'TOTAL', 'SATUAN', 'PIC', 'KETERANGAN', 'FOTO DOKUMENTASI'
];
function buildCollapsedTestSheet() {
  const rows = {
    9: headerUnmerge21.slice(),
    10: [
      1, new Date(2026, 10, 16), '004', 4, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP',
      '1\n2\n3', 'K1\nK2\nK3', 'Barang 1\nBarang 2\nBarang 3', 'TS 1\nTS 2\nTS 3', '2\n3\n4', 9, 'Pcs\nSet\nLbr', 'Aang', 'Ket 1\nKet 2\nKet 3',
      'https://drive.google.com/file/d/1CollapsedRow10PhotoA/view, https://drive.google.com/file/d/1CollapsedRow10PhotoB/view'
    ],
    11: new Array(21).fill('')
  };
  let maxRows = 30;
  let lastRow = 11;
  const setCalls = [];
  const sheetObj = {
    getName: () => 'STTP 2026',
    getLastColumn: () => 21,
    getLastRow: () => lastRow,
    getMaxRows: () => maxRows,
    insertRowsAfter: (afterRow, count) => {
      maxRows += count;
    },
    getRange: (startRow, startCol, numRows, numCols) => ({
      getValues: () => {
        const out = [];
        for (let rr = 0; rr < numRows; rr++) {
          const src = rows[startRow + rr] || new Array(21).fill('');
          out.push(src.slice(startCol - 1, startCol - 1 + numCols));
        }
        return out;
      },
      getFormulas: () => Array.from({ length: numRows }, () => new Array(numCols).fill('')),
      setValues: (matrix) => {
        setCalls.push({ startRow, startCol, numRows, numCols });
        for (let rr = 0; rr < matrix.length; rr++) {
          const targetR = startRow + rr;
          if (!rows[targetR]) rows[targetR] = new Array(21).fill('');
          for (let cc = 0; cc < matrix[rr].length; cc++) {
            rows[targetR][startCol - 1 + cc] = matrix[rr][cc];
          }
          if (targetR > lastRow) lastRow = targetR;
        }
      },
      setWrap: () => ({ setVerticalAlignment: () => {} }),
      setNumberFormat: () => {}
    }),
    autoResizeRows: () => {},
    setActiveRange: () => {}
  };
  return { rows, setCalls, sheetObj };
}

// 22a: User types ITEM = 4 on Row 11 right below collapsed 3-item STTPP 004 at Row 10
const simItem = buildCollapsedTestSheet();
simItem.rows[11][11] = 4; // Col L (ITEM) = 4
sandbox.onEdit({
  value: '4',
  range: {
    getSheet: () => simItem.sheetObj,
    getRow: () => 11,
    getNumRows: () => 1,
    getColumn: () => 12
  }
});
assert.strictEqual(simItem.rows[10][11], 1, 'Row 10 unpacks ITEM = 1');
assert.strictEqual(simItem.rows[10][13], 'Barang 1');
assert.strictEqual(simItem.rows[11][11], 2, 'Row 11 unpacks ITEM = 2');
assert.strictEqual(simItem.rows[11][13], 'Barang 2');
assert.strictEqual(simItem.rows[12][11], 3, 'Row 12 unpacks ITEM = 3');
assert.strictEqual(simItem.rows[12][13], 'Barang 3');
assert.strictEqual(simItem.rows[13][11], 4, 'Row 13 becomes continuation ITEM = 4');
assert.strictEqual(simItem.rows[13][2], '004', 'Row 13 keeps same NO URUT TAHUN = 004');
assert.strictEqual(simItem.rows[13][3], 4, 'Row 13 keeps same NO URUT BULAN = 4');
assert.strictEqual(
  simItem.rows[10][20],
  'https://drive.google.com/file/d/1CollapsedRow10PhotoA/view, https://drive.google.com/file/d/1CollapsedRow10PhotoB/view',
  'Col U comma-separated photos stay on Item 1 (Row 10)'
);
assert.strictEqual(simItem.rows[11][20], '', 'Unpacked Row 11 Col U is empty');
assert.strictEqual(simItem.rows[12][20], '', 'Unpacked Row 12 Col U is empty');
assert.strictEqual(simItem.rows[13][20], '', 'Unpacked Row 13 Col U is empty');

// 22b: User leaves ITEM blank on Row 11 and types DESKRIPSI BARANG = 'Item Keempat'
const simBlankItem = buildCollapsedTestSheet();
simBlankItem.rows[11][13] = 'Item Keempat'; // Col N (DESKRIPSI)
sandbox.onEdit({
  value: 'Item Keempat',
  range: {
    getSheet: () => simBlankItem.sheetObj,
    getRow: () => 11,
    getNumRows: () => 1,
    getColumn: () => 14
  }
});
assert.strictEqual(simBlankItem.rows[10][11], 1);
assert.strictEqual(simBlankItem.rows[11][11], 2);
assert.strictEqual(simBlankItem.rows[12][11], 3);
assert.strictEqual(simBlankItem.rows[13][11], 4, 'Blank ITEM below collapsed STTPP auto-fills ITEM = 4 after un-merge');
assert.strictEqual(simBlankItem.rows[13][13], 'Item Keempat');
assert.strictEqual(simBlankItem.rows[13][2], '004', 'Continuation retains NO URUT TAHUN = 004');
assert.strictEqual(
  simBlankItem.rows[10][20],
  'https://drive.google.com/file/d/1CollapsedRow10PhotoA/view, https://drive.google.com/file/d/1CollapsedRow10PhotoB/view',
  'Col U comma-separated photos stay on Row 10 on blank-ITEM continuation'
);
assert.strictEqual(simBlankItem.rows[11][20], '', 'Unpacked Row 11 Col U is empty');
assert.strictEqual(simBlankItem.rows[12][20], '', 'Unpacked Row 12 Col U is empty');
assert.strictEqual(simBlankItem.rows[13][20], '', 'Unpacked Row 13 Col U is empty');
console.log('✓ Test 22 Passed: Auto un-merge unpacks collapsed STTPP when adding next ITEM or blank-ITEM continuation');

// 23. Test resolveActiveRowSttpForUpload_ and openSheetPhotoUploadDialog pre-select active cursor row STTPP
const headerSheetPhoto21 = [
  'NO', 'TANGGAL', 'NO URUT TAHUN', 'NO URUT BULAN', 'KODE PEJABAT', 'KODE TYPE',
  'UNIT', 'BULAN', 'TAHUN', 'PROYEK', 'KET',
  'ITEM', 'KODE MATERIAL', 'DESKRIPSI BARANG', 'KERETA', 'QTY', 'TOTAL', 'SATUAN', 'PIC', 'KETERANGAN', 'FOTO DOKUMENTASI'
];
const activePhotoGrid = {
  9: headerSheetPhoto21.slice(),
  10: [1, new Date(2026, 10, 16), '004', 4, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 1, 'K1', 'Barang 1', 'TS 1', 2, 2, 'Pcs', 'Aang', '-', ''],
  11: [2, new Date(2026, 10, 16), '004', 4, 'REKA', 'GEN', 'PPO', 'XI', 2026, 'All', 'STTP', 2, 'K2', 'Barang 2', 'TS 1', 3, 3, 'Pcs', 'Aang', '-', '']
};
const mockActivePhotoSheet = {
  getLastColumn: () => 21,
  getLastRow: () => 11,
  getActiveCell: () => ({ getRow: () => 11 }),
  getRange: (startRow, startCol, numRows, numCols) => ({
    getValues: () => {
      const out = [];
      for (let rr = 0; rr < numRows; rr++) {
        const src = activePhotoGrid[startRow + rr] || new Array(21).fill('');
        out.push(src.slice(startCol - 1, startCol - 1 + numCols));
      }
      return out;
    }
  })
};
const schemaForPhotoDialog = sandbox.getSttpColumnSchema(mockActivePhotoSheet);
const resolvedActiveTarget = sandbox.resolveActiveRowSttpForUpload_(mockActivePhotoSheet, schemaForPhotoDialog);
assert.strictEqual(resolvedActiveTarget.noUrutTahun, '004');
assert.strictEqual(resolvedActiveTarget.tahun, '2026');

let capturedTemplateVars = null;
let capturedModalTitle = '';
const prevCreateTemplate = sandbox.HtmlService.createTemplateFromFile;
sandbox.HtmlService.createTemplateFromFile = (name) => {
  const tpl = {
    _name: name,
    token: '',
    initialNo: '',
    initialTahun: '',
    evaluate() {
      capturedTemplateVars = { name: tpl._name, token: tpl.token, initialNo: tpl.initialNo, initialTahun: tpl.initialTahun };
      const outObj = {
        _title: '',
        setTitle(t) { outObj._title = t; return outObj; },
        setWidth() { return outObj; },
        setHeight() { return outObj; },
        addMetaTag() { return outObj; },
        setXFrameOptionsMode() { return outObj; },
        getContent() { return 'TEMPLATE:' + name; }
      };
      return outObj;
    }
  };
  return tpl;
};
sandbox.SpreadsheetApp.getActiveSpreadsheet = () => ({
  getSheetByName: (name) => (name === 'STTP 2026' ? mockActivePhotoSheet : null)
});
sandbox.SpreadsheetApp.getUi = () => ({
  alert: () => {},
  showModalDialog: (htmlOut, title) => {
    capturedModalTitle = title;
  }
});

sandbox.openSheetPhotoUploadDialog();
sandbox.HtmlService.createTemplateFromFile = prevCreateTemplate;
assert.ok(capturedTemplateVars, 'openSheetPhotoUploadDialog must evaluate MobileUpload template');
assert.strictEqual(capturedTemplateVars.name, 'MobileUpload');
assert.strictEqual(capturedTemplateVars.token, 'testtoken1234567890');
assert.strictEqual(capturedTemplateVars.initialNo, '004');
assert.strictEqual(capturedTemplateVars.initialTahun, '2026');
assert.ok(capturedModalTitle.includes('Upload'), 'Modal dialog title should be shown');
console.log('✓ Test 23 Passed: resolveActiveRowSttpForUpload_ & openSheetPhotoUploadDialog pre-select active row STTPP in sheet modal');

// 24. Test Smart Chip resolution: chipRuns API parsing, RichText fallback, and filename preservation
// 24a: splitPhotoRefs_ preserves Smart Chip filenames in COL_FOTO while ignoring non-URL text in COL_KETERANGAN
const chipRefsInFotoCol = sandbox.splitPhotoRefs_('STTPP_598_1.jpg, Foto_Dokumentasi_Kipas.png', true);
assert.strictEqual(chipRefsInFotoCol.length, 2, 'Should preserve both smart chip file names in COL_FOTO');
assert.strictEqual(chipRefsInFotoCol[0], 'STTPP_598_1.jpg');
assert.strictEqual(chipRefsInFotoCol[1], 'Foto_Dokumentasi_Kipas.png');

const mixedColU = sandbox.splitPhotoRefs_('STTPP_598_1.jpg, https://drive.google.com/file/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLl/view', true);
assert.strictEqual(mixedColU.length, 2, 'Should preserve both filename chip and direct Drive URL');

const ketNoteOnly = sandbox.splitPhotoRefs_('Surplus gudang proyek kereta', false);
assert.strictEqual(ketNoteOnly.length, 0, 'Plain text notes in KETERANGAN must not be parsed as photos when allowChips is false');

// 24b: parseSheetsApiCellValues_ extracts smart chip richLinkProperties.uri and textFormatRuns links
const mockApiRowData = [
  {
    values: [
      {
        userEnteredValue: { stringValue: 'STTPP_598_1.jpg' },
        chipRuns: [
          {
            startIndex: 0,
            chip: {
              richLinkProperties: {
                uri: 'https://drive.google.com/file/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk/view'
              }
            }
          }
        ]
      }
    ]
  },
  {
    values: [
      {
        userEnteredValue: { stringValue: 'Foto2.jpg' },
        chipRuns: [
          {
            startIndex: 0,
            chip: {
              driveProperties: {
                fileId: '1PhotoDrivePropId999999999999'
              }
            }
          }
        ]
      }
    ]
  }
];

const parsedChips = sandbox.parseSheetsApiCellValues_(mockApiRowData, 10, 21);
assert.strictEqual(
  parsedChips['10:21'][0],
  'https://drive.google.com/file/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk/view',
  'Row 10 Col 21 smart chip richLinkProperties.uri should be extracted'
);
assert.strictEqual(
  parsedChips['11:21'][0],
  'https://drive.google.com/file/d/1PhotoDrivePropId999999999999/view',
  'Row 11 Col 21 driveProperties.fileId should be converted to full view URL'
);

// 24c: extractPhotoRefsFromSheetRows_ extracts RichText links & Smart Chips from mock sheet
const mockSmartChipSheet = {
  getName: () => 'STTP 2026',
  getParent: () => ({ getId: () => 'mockSpreadsheetId123' }),
  getRange: (startR, startC, numR, numC) => ({
    getA1Notation: () => `U${startR}:U${startR + numR - 1}`,
    getValues: () => Array.from({ length: numR }, () => ['STTPP_598_1.jpg']),
    getRichTextValues: () => [
      [{
        getLinkUrl: () => 'https://drive.google.com/file/d/1RichTextSmartChip0001/view',
        getRuns: () => []
      }]
    ]
  })
};

const extractedSheetChipRefs = sandbox.extractPhotoRefsFromSheetRows_(mockSmartChipSheet, [10], { COL_FOTO: 21, COL_KETERANGAN: 20 });
assert.strictEqual(extractedSheetChipRefs.length, 1, 'extractPhotoRefsFromSheetRows_ must return only the resolved URL and never duplicate raw chip filename');
assert.ok(
  extractedSheetChipRefs[0].includes('1RichTextSmartChip0001'),
  'extractPhotoRefsFromSheetRows_ must extract RichText Smart Chip link'
);

// 24d: mergePhotoRefsFromRows_ with Smart Chip cell + optSheet returns 1 URL (never both label & URL)
const chipRowsArray = [new Array(21).fill('')];
chipRowsArray[0][20] = 'STTPP_598_1.jpg';
const mergedChipRefs = sandbox.mergePhotoRefsFromRows_(chipRowsArray, { COL_FOTO: 21, COL_KETERANGAN: 20 }, mockSmartChipSheet, [10]);
assert.strictEqual(mergedChipRefs.length, 1, 'mergePhotoRefsFromRows_ must return exactly 1 resolved Drive URL, not label + URL');
assert.strictEqual(mergedChipRefs[0], 'https://drive.google.com/file/d/1RichTextSmartChip0001/view');

// 24e: resolvePhotosForPrint_ deduplicates multiple refs resolving to the same Drive fileId
const prevDriveApp = sandbox.DriveApp;
const prevCacheService = sandbox.CacheService;
const prevBase64Encode = sandbox.Utilities.base64Encode;
const mockDriveFile = {
  getId: () => '1RichTextSmartChip0001',
  getName: () => 'STTPP_598_1.jpg',
  isTrashed: () => false,
  getSize: () => 1024,
  getBlob: () => ({
    getContentType: () => 'image/jpeg',
    getBytes: () => [1, 2, 3]
  })
};
sandbox.DriveApp = {
  getFileById: (id) => mockDriveFile,
  getFilesByName: (name) => {
    let yielded = false;
    return {
      hasNext: () => !yielded && name === 'STTPP_598_1.jpg',
      next: () => { yielded = true; return mockDriveFile; }
    };
  },
  getFoldersByName: () => ({ hasNext: () => false })
};
const memCache = {};
sandbox.CacheService = {
  getScriptCache: () => ({
    get: (k) => memCache[k] || null,
    put: (k, v) => { memCache[k] = v; },
    getAll: (keys) => Object.fromEntries(keys.map(k => [k, memCache[k] || null])),
    putAll: (obj) => Object.assign(memCache, obj)
  })
};
sandbox.Utilities.base64Encode = () => 'AAAA';

const dedupedResolved = sandbox.resolvePhotosForPrint_([
  'STTPP_598_1.jpg',
  'https://drive.google.com/file/d/1RichTextSmartChip0001/view',
  'https://drive.google.com/open?id=1RichTextSmartChip0001'
], 10);
assert.strictEqual(dedupedResolved.length, 1, 'resolvePhotosForPrint_ must deduplicate by resolved Drive fileId and image src');
assert.strictEqual(dedupedResolved[0].src, 'data:image/jpeg;base64,AAAA');

sandbox.DriveApp = prevDriveApp;
sandbox.CacheService = prevCacheService;
sandbox.Utilities.base64Encode = prevBase64Encode;

console.log('✓ Test 24 Passed: Smart Chip extraction resolves chipRuns, richLinkProperties, and RichText links without duplication');












