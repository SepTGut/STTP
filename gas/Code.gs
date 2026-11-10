// ============================================
// CONFIG & CONSTANTS (Code.gs - STTPP 2026)
// ============================================
var PRINT = {
  LOGO_ID: "PASTE_YOUR_LOGO_FILE_ID_HERE"
};

var MATERIALDB_SHEET_NAME = "DataBase";
var MATERIALDB_HEADER_ROW = 4; // header labels on row 4
var MATERIALDB_START_ROW = 5;  // data starts at row 5

var LOG_KEDATANGAN_SHEET_NAME = "Log Kedatangan";
var LOG_KEDATANGAN_SOURCE_SHEET_NAME = "Kedatangan Log 2026";
var LOG_KEDATANGAN_HEADER_ROW = 1; // row 1 = column headers, row 2 = aliases/codes
var LOG_KEDATANGAN_START_ROW = 3;  // data starts at row 3

// DataBase columns (1-indexed, A to L):
// A=No., B=Kode Material, C=Deskripsi Material, D=Material Group,
// E=BUn, F=Plant, G=Update Data, H=Kategori, I=Lead Time (hari),
// J=Harga Satuan, K=2024, L=2025
var COL_KODE = 2;   // Col B: Kode Material
var COL_NAMA = 3;   // Col C: Deskripsi Material
var COL_SATUAN = 5; // Col E: BUn (Base Unit)

var PAGE_SIZE = 15; // 15 items per page capacity matching STTPP standard print form

// ============================================
// DEBUG
// ============================================
function debugListSheetNames() {
  var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  Logger.log('--- Nama sheet yang terdeteksi ---');
  for (var i = 0; i < sheets.length; i++) {
    Logger.log('[' + i + '] "' + sheets[i].getName() + '"');
  }
}

// ============================================
// MENU
// ============================================
function onOpen() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    Logger.log("Sistem dinonaktifkan: Modul About.gs tidak valid atau telah diubah.");
    return;
  }

  var ui = SpreadsheetApp.getUi();

  var masterMenu = ui.createMenu('📊 Master Data & Konfigurasi')
    .addItem('⚙️ Pengaturan Format Nomor STTPP', 'openMasterSttp')
    .addItem('🔄 Setup / Sinkronisasi IMPORTRANGE DataBase Material', 'setupMaterialDatabaseImportRange')
    .addItem('📥 Setup / Sinkronisasi IMPORTRANGE Log Kedatangan', 'setupLogKedatanganImportRange');

  var maintMenu = ui.createMenu('🛠️ Pemeliharaan & Format')
    .addItem('⬇️ Loncat ke Baris Terakhir (Go to Latest)', 'goToLatestRow')
    .addItem('➕ Loncat ke Baris Baru Kosong (Input Baru)', 'goToNextEmptyRow')
    .addSeparator()
    .addItem('📐 Gabungkan ke Multiline & Perbaiki Format Sheet (Fix Format)', 'fixFormat')
    .addItem('🔓 Pecah Baris STTPP Aktif (Edit per Item)', 'expandActiveSttpRow')
    .addItem('🔀 Pecah Semua Baris Multiline (Bulk Split)', 'migrateAndSplitMultilineSttp')
    .addItem('🧹 Bersihkan Baris Kosong', 'cleanOrphanedRows')
    .addItem('🧹 Bersihkan Kolom Duplikat (ITEM & KODE)', 'runCleanupDuplicateColumnsUi');

  var helpMenu = ui.createMenu('📖 Bantuan & Informasi')
    .addItem('📗 Panduan Penggunaan Spreadsheet STTPP', 'openSpreadsheetTutorialDialog')
    .addItem('ℹ️ Tentang Sistem & Developer', 'openAboutDialog');

  ui.createMenu('⚡ Menu STTPP')
    .addItem('🖨️ Cetak Dokumen STTPP', 'printSttpM')
    .addItem('📝 Buat / Input STTPP Baru (Form Dialog)', 'openSttpForm')
    .addItem('📄 Cetak Lembar STTPP Kosong (Blank Sheet)', 'printSttpBlank')
    .addSeparator()
    .addItem('📱 Link / QR Kamera HP Pekerja', 'openMobileUploadQrDialog')
    .addItem('🔁 Reset Link Kamera', 'resetPhotoUploadToken')
    .addSeparator()
    .addSubMenu(masterMenu)
    .addSubMenu(maintMenu)
    .addSeparator()
    .addSubMenu(helpMenu)
    .addToUi();

  // Standalone top-level menu outside "Menu STTPP" for instant access
  ui.createMenu('⬇️ Baris Terakhir')
    .addItem('⬇️ Loncat ke Baris Terakhir (Berisi Data)', 'goToLatestRow')
    .addItem('➕ Loncat ke Baris Baru Kosong (Siap Ketik)', 'goToNextEmptyRow')
    .addToUi();

  if (typeof cleanupDuplicateColumns === 'function') {
    try {
      cleanupDuplicateColumns();
    } catch (e) { }
  }
  if (typeof ensureFotoColumnExists_ === 'function') {
    try {
      ensureFotoColumnExists_();
    } catch (e) { }
  }
  if (typeof repairColASequentialNumbers === 'function') {
    repairColASequentialNumbers();
  }
  if (typeof repairRow3ColumnNumbers === 'function') {
    repairRow3ColumnNumbers();
  }
}

// ============================================
// SPREADSHEET TUTORIAL & HANDBOOK DIALOG
// ============================================
function openSpreadsheetTutorialDialog() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
    return;
  }

  var html = HtmlService.createHtmlOutputFromFile('SpreadsheetTutorialDialog')
    .setWidth(860)
    .setHeight(650);
  SpreadsheetApp.getUi().showModalDialog(html, '📗 Panduan Penggunaan Spreadsheet STTPP');
}

// ============================================
// STTPP INPUT FORM DIALOG
// ============================================
function openSttpForm() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
    return;
  }

  var html = HtmlService.createHtmlOutputFromFile('SttpForm')
    .setWidth(780)
    .setHeight(680);
  SpreadsheetApp.getUi().showModalDialog(html, '📝 Input & Cetak Dokumen STTPP Baru');
}

// ============================================
// MASTER STTPP SETTINGS
// ============================================
function openMasterSttp() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
    return;
  }

  var html = HtmlService.createHtmlOutputFromFile('MasterSTTPP')
    .setWidth(580)
    .setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, '⚙️ Pengaturan Master Nomor STTPP');
}

// Backward-compatible alias
function openMasterKpm() {
  openMasterSttp();
}

var _masterSettingsCache = null;

function getMasterSettings() {
  if (_masterSettingsCache) return _masterSettingsCache;
  var props = PropertiesService.getDocumentProperties();
  var savedPic = props.getProperty('STTP_DEFAULT_PIC');
  if (savedPic === 'Aang') {
    savedPic = '';
    try { props.setProperty('STTP_DEFAULT_PIC', ''); } catch (e) { }
  }
  _masterSettingsCache = {
    template: props.getProperty('STTP_TEMPLATE') || '{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}',
    pejabat: props.getProperty('STTP_PEJABAT') || 'REKA',
    kodeType: props.getProperty('STTP_KODE_TYPE') || 'GEN',
    unit: props.getProperty('STTP_UNIT') || 'PPO',
    ket: props.getProperty('STTP_KET') || 'STTP',
    defaultProyek: props.getProperty('STTP_DEFAULT_PROYEK') || 'All',
    defaultPic: (savedPic !== null && savedPic !== undefined) ? savedPic : '',
    startNoTahun: props.getProperty('STTP_START_NO_TAHUN') || '1',
    startNoBulan: props.getProperty('STTP_START_NO_BULAN') || '1'
  };
  return _masterSettingsCache;
}

function saveMasterSettings(settings) {
  settings = settings || {};
  var props = PropertiesService.getDocumentProperties();
  var clean = {
    template: String(settings.template || '{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}').trim(),
    pejabat: String(settings.pejabat || 'REKA').trim(),
    kodeType: String(settings.kodeType || 'GEN').trim(),
    unit: String(settings.unit || 'PPO').trim(),
    ket: String(settings.ket || 'STTP').trim(),
    defaultProyek: String(settings.defaultProyek || 'All').trim(),
    defaultPic: String(settings.defaultPic || '').trim(),
    startNoTahun: String(settings.startNoTahun || '1').trim(),
    startNoBulan: String(settings.startNoBulan || '1').trim()
  };

  props.setProperty('STTP_TEMPLATE', clean.template);
  props.setProperty('STTP_PEJABAT', clean.pejabat);
  props.setProperty('STTP_KODE_TYPE', clean.kodeType);
  props.setProperty('STTP_UNIT', clean.unit);
  props.setProperty('STTP_KET', clean.ket);
  props.setProperty('STTP_DEFAULT_PROYEK', clean.defaultProyek);
  props.setProperty('STTP_DEFAULT_PIC', clean.defaultPic);
  props.setProperty('STTP_START_NO_TAHUN', clean.startNoTahun);
  props.setProperty('STTP_START_NO_BULAN', clean.startNoBulan);

  _masterSettingsCache = clean;
  return true;
}

/**
 * Generates the next available STTPP document number and metadata based on the latest row in STTP 2026
 * or falls back to Master Settings.
 */
function getGeneratedSttpNumbers() {
  var settings = getMasterSettings();
  var date = new Date();
  var year = date.getFullYear();
  var monthIndex = date.getMonth();
  var romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  var monthRoman = romanMonths[monthIndex];

  var nextTahunInt = parseInt(settings.startNoTahun, 10) || 1;
  var nextBulanInt = parseInt(settings.startNoBulan, 10) || 1;
  var lastProyek = settings.defaultProyek || "All";
  var lastPic = settings.defaultPic || "";

  try {
    if (typeof getNextSttpSequenceInfo === 'function') {
      var seqInfo = getNextSttpSequenceInfo(date);
      if (seqInfo) {
        nextTahunInt = seqInfo.nextNoTahun;
        nextBulanInt = seqInfo.nextNoBulan;
        if (seqInfo.lastProyek) lastProyek = seqInfo.lastProyek;
        if (seqInfo.lastPic) lastPic = seqInfo.lastPic;
      }
    }
  } catch (e) {
    Logger.log("getGeneratedSttpNumbers sequence lookup note: " + e.message);
  }

  var noTahunFormatted = String(nextTahunInt).padStart(3, '0');
  var noBulanFormatted = String(nextBulanInt).padStart(2, '0');

  var sttppNo = formatSttppNumber({
    noUrutTahun: noTahunFormatted,
    noUrutBulan: noBulanFormatted,
    kodePejabat: settings.pejabat,
    kodeType: settings.kodeType,
    unit: settings.unit,
    bulan: monthRoman,
    tahun: year,
    ket: settings.ket
  });

  return {
    sttppNo: sttppNo,
    noUrutTahun: noTahunFormatted,
    noUrutBulan: nextBulanInt,
    noUrutBulanFormatted: noBulanFormatted,
    kodePejabat: settings.pejabat,
    kodeType: settings.kodeType,
    unit: settings.unit,
    bulan: monthRoman,
    tahun: year,
    ket: settings.ket,
    proyek: lastProyek,
    pic: lastPic,
    tanggalIndo: (typeof formatTanggalIndonesia === 'function') ? formatTanggalIndonesia(date) : Utilities.formatDate(date, "Asia/Jakarta", "dd/MM/yyyy")
  };
}

// ============================================
// DYNAMIC IMPORTRANGE & CACHED LOOKUP FOR MATERIAL DATABASE
// ============================================
var _materialMemoryCache = {};
var _materialsLoadedInRam = false;

/**
 * Sets up the DataBase sheet with an IMPORTRANGE formula pointing to the external master database.
 * External link: https://docs.google.com/spreadsheets/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk/edit?gid=1881214309#gid=1881214309
 */
function setupMaterialDatabaseImportRange() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(MATERIALDB_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(MATERIALDB_SHEET_NAME);
  }

  sheet.clearContents();

  var importUrl = "https://docs.google.com/spreadsheets/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk/edit";
  var importRangeFormulaSemicolon = '=IMPORTRANGE("' + importUrl + '"; "DataBase!A:V")';
  var importRangeFormulaComma = '=IMPORTRANGE("' + importUrl + '", "DataBase!A:V")';

  var cellA1 = sheet.getRange("A1");
  try {
    cellA1.setFormulaLocal(importRangeFormulaSemicolon);
  } catch (e1) {
    try {
      cellA1.setFormula(importRangeFormulaSemicolon);
    } catch (e2) {
      cellA1.setValue(importRangeFormulaComma);
    }
  }

  try {
    sheet.setFrozenRows(4);
  } catch (e) { }

  clearMaterialCache_();

  var alertMsg = "Rumus IMPORTRANGE berhasil dipasang pada sheet DataBase sel A1!\n\n" +
    "Formula di A1:\n" +
    "• Bahasa Indonesia (Titik Koma): " + importRangeFormulaSemicolon + "\n" +
    "• Bahasa Inggris (Koma): " + importRangeFormulaComma + "\n\n" +
    "LANGKAH SELANJUTNYA:\n" +
    "Jika sel A1 menampilkan '#REF!' bertuliskan 'You need to connect these sheets', " +
    "klik sel A1 lalu klik tombol biru 'Izinkan Akses' (Allow Access).";

  try {
    SpreadsheetApp.getUi().alert("✅ IMPORTRANGE DataBase Terpasang di Sel A1", alertMsg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    Logger.log(alertMsg);
  }

  return { success: true, formula: importRangeFormulaSemicolon, cell: "A1", message: alertMsg };
}

function clearMaterialCache_() {
  _materialMemoryCache = {};
  _materialsLoadedInRam = false;
  try {
    var cacheService = CacheService.getScriptCache();
    cacheService.remove("ALL_MATS_STTP_V1_count");
  } catch (e) { }
}

/**
 * Returns the material dictionary map { [KODE_UPPER]: { kode, nama, satuan, source } }.
 * Multi-tiered lookup:
 * 1. Fast in-memory RAM cache
 * 2. ScriptCache (chunked for master catalog)
 * 3. Primary Source: Local sheet 'DataBase' (populated by IMPORTRANGE) or external CSV fallback
 * 4. Secondary Source: Local sheet 'Log Kedatangan' (Komat on G3:G*, Deskripsi on H3:H*)
 * 5. Tertiary Source: Local 'STTP 2026' sheet historical material codes
 */
function getMaterialDatabaseMap() {
  if (_materialsLoadedInRam && Object.keys(_materialMemoryCache).length > 0) {
    return _materialMemoryCache;
  }

  // 1. Try ScriptCache
  try {
    var cache = CacheService.getScriptCache();
    var countStr = cache.get("ALL_MATS_STTP_V1_count");
    if (countStr) {
      var totalChunks = parseInt(countStr, 10);
      if (!isNaN(totalChunks) && totalChunks > 0) {
        var keys = [];
        for (var k = 0; k < totalChunks; k++) keys.push("ALL_MATS_STTP_V1_" + k);
        var chunks = cache.getAll(keys);
        var json = "";
        var complete = true;
        for (var c = 0; c < totalChunks; c++) {
          if (!chunks["ALL_MATS_STTP_V1_" + c]) { complete = false; break; }
          json += chunks["ALL_MATS_STTP_V1_" + c];
        }
        if (complete && json) {
          var parsed = JSON.parse(json);
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            _materialMemoryCache = parsed;
            _materialsLoadedInRam = true;
            return _materialMemoryCache;
          }
        }
      }
    }
  } catch (e) { }

  // 2. Fetch from PRIMARY SOURCE: Local DataBase sheet (Cols B to E, starting row 5)
  var loadedFromLocal = false;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(MATERIALDB_SHEET_NAME);
    if (!sheet) {
      var sheets = ss.getSheets();
      for (var s = 0; s < sheets.length; s++) {
        if (sheets[s].getName().trim().toLowerCase() === MATERIALDB_SHEET_NAME.trim().toLowerCase()) {
          sheet = sheets[s];
          break;
        }
      }
    }

    if (sheet) {
      var lastRow = sheet.getLastRow();
      if (lastRow >= MATERIALDB_START_ROW) {
        var numRows = lastRow - MATERIALDB_START_ROW + 1;
        var data = sheet.getRange(MATERIALDB_START_ROW, 2, numRows, 4).getValues();
        if (data.length > 0 && data[0][0] && !String(data[0][0]).startsWith('#')) {
          for (var i = 0; i < data.length; i++) {
            var rowKode = data[i][0];
            if (rowKode) {
              var kStr = rowKode.toString().trim().toUpperCase();
              _materialMemoryCache[kStr] = {
                kode: rowKode.toString().trim(),
                nama: data[i][1] ? data[i][1].toString().trim() : "",
                satuan: data[i][3] ? data[i][3].toString().trim() : "",
                source: "database"
              };
            }
          }
          if (Object.keys(_materialMemoryCache).length > 0) {
            loadedFromLocal = true;
          }
        }
      }
    }
  } catch (localErr) {
    Logger.log("Local DataBase read note: " + localErr.message);
  }

  // 3. Primary Fallback: Public CSV export endpoint from external master spreadsheet
  if (!loadedFromLocal) {
    var extSpreadsheetId = "1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk";
    try {
      var csvGid = "1881214309";
      var csvUrl = "https://docs.google.com/spreadsheets/d/" + extSpreadsheetId + "/export?format=csv&gid=" + csvGid;
      var resp = UrlFetchApp.fetch(csvUrl, { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        var csvText = resp.getContentText();
        var csvRows = Utilities.parseCsv(csvText);
        for (var c = 4; c < csvRows.length; c++) {
          var cRow = csvRows[c];
          if (cRow && cRow.length > 2 && cRow[1]) {
            var cKode = cRow[1].toString().trim();
            if (cKode) {
              var ckStr = cKode.toUpperCase();
              _materialMemoryCache[ckStr] = {
                kode: cKode,
                nama: cRow[2] ? cRow[2].toString().trim() : "",
                satuan: cRow[4] ? cRow[4].toString().trim() : "",
                source: "database"
              };
            }
          }
        }
      }
    } catch (csvErr) {
      Logger.log("UrlFetch CSV export fallback note: " + csvErr.message);
    }
  }

  // 4. SECONDARY SOURCE: 'Log Kedatangan' Sheet
  try {
    var logRows = getAllLogKedatanganRows();
    if (logRows && logRows.length > 0) {
      for (var l = 0; l < logRows.length; l++) {
        var logItem = logRows[l];
        var logKomat = logItem && logItem.komat ? logItem.komat.toString().trim() : "";
        if (!logKomat) continue;

        var logKey = logKomat.toUpperCase();
        if (!_materialMemoryCache.hasOwnProperty(logKey)) {
          _materialMemoryCache[logKey] = {
            kode: logKomat,
            nama: logItem.deskripsi ? logItem.deskripsi.toString().trim() : ("Material " + logKomat),
            satuan: "Pcs",
            source: "log_kedatangan"
          };
        } else if (_materialMemoryCache[logKey].source === "log_kedatangan") {
          if ((!_materialMemoryCache[logKey].nama || _materialMemoryCache[logKey].nama === ("Material " + logKomat)) && logItem.deskripsi) {
            _materialMemoryCache[logKey].nama = logItem.deskripsi.toString().trim();
          }
        }
      }
    }
  } catch (logErr) {
    Logger.log("Secondary Log Kedatangan komat merge note: " + logErr.message);
  }

  // 5. TERTIARY SOURCE: Historical items inside 'STTP 2026' sheet
  try {
    if (typeof harvestSttpSheetMaterialsIntoMap === 'function') {
      harvestSttpSheetMaterialsIntoMap(_materialMemoryCache);
    }
  } catch (sttpErr) {
    Logger.log("Tertiary STTP history harvest note: " + sttpErr.message);
  }

  _materialsLoadedInRam = Object.keys(_materialMemoryCache).length > 0;

  if (_materialsLoadedInRam) {
    try {
      var cacheService = CacheService.getScriptCache();
      var fullJson = JSON.stringify(_materialMemoryCache);
      var chunkSize = 90000;
      var count = Math.ceil(fullJson.length / chunkSize);
      var batch = { "ALL_MATS_STTP_V1_count": String(count) };
      for (var j = 0; j < count; j++) {
        batch["ALL_MATS_STTP_V1_" + j] = fullJson.substr(j * chunkSize, chunkSize);
      }
      cacheService.putAll(batch, 21600);
    } catch (e) { }
  }

  return _materialMemoryCache;
}

function getMaterialByKode(kode) {
  if (!kode) return null;
  var kodeTrimmed = kode.toString().trim().toUpperCase();
  if (kodeTrimmed === "") return null;

  var map = getMaterialDatabaseMap();
  return map[kodeTrimmed] || null;
}

/**
 * Searches the dynamic material database for matching materials by code or description.
 */
function searchMaterialDatabase(query, limit) {
  var q = String(query || "").trim().toUpperCase();
  if (!q) return [];
  var maxResults = Math.min(Math.max(parseInt(limit || "30", 10), 1), 100);

  var map = getMaterialDatabaseMap();
  var results = [];
  var keys = Object.keys(map);

  // Exact prefix match on kode first
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var mat = map[k];
    if (!mat) continue;
    if (k.indexOf(q) === 0) {
      results.push(mat);
      if (results.length >= maxResults) return results;
    }
  }

  // Substring match on kode or description
  for (var j = 0; j < keys.length; j++) {
    var kSub = keys[j];
    var matSub = map[kSub];
    if (!matSub) continue;
    if (kSub.indexOf(q) === 0) continue;

    var kodeMatch = kSub.indexOf(q) !== -1;
    var namaMatch = matSub.nama && matSub.nama.toUpperCase().indexOf(q) !== -1;

    if (kodeMatch || namaMatch) {
      results.push(matSub);
      if (results.length >= maxResults) break;
    }
  }

  return results;
}

// ============================================
// LOG KEDATANGAN IMPORTRANGE & QUERY API
// ============================================
var _logKedatanganMemoryCache = null;
var _logKedatanganLoadedInRam = false;

function setupLogKedatanganImportRange() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(LOG_KEDATANGAN_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_KEDATANGAN_SHEET_NAME);
  }

  sheet.clearContents();

  var importUrl = "https://docs.google.com/spreadsheets/d/1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk/edit";
  var importRangeFormulaSemicolon = '=IMPORTRANGE("' + importUrl + '"; "\'Kedatangan Log 2026\'!A:N")';
  var importRangeFormulaComma = '=IMPORTRANGE("' + importUrl + '", "\'Kedatangan Log 2026\'!A:N")';

  var cellA1 = sheet.getRange("A1");
  try {
    cellA1.setFormulaLocal(importRangeFormulaSemicolon);
  } catch (e1) {
    try {
      cellA1.setFormula(importRangeFormulaComma);
    } catch (e2) {
      cellA1.setValue(importRangeFormulaSemicolon);
    }
  }

  try {
    sheet.setFrozenRows(2);
  } catch (e) { }

  _logKedatanganMemoryCache = null;
  _logKedatanganLoadedInRam = false;
  clearMaterialCache_();

  var alertMsg = "Rumus IMPORTRANGE berhasil dipasang pada sheet '" + LOG_KEDATANGAN_SHEET_NAME + "' sel A1!\n\n" +
    "Formula di A1:\n" +
    "• Bahasa Indonesia (Titik Koma): " + importRangeFormulaSemicolon + "\n" +
    "• Bahasa Inggris (Koma): " + importRangeFormulaComma + "\n\n" +
    "LANGKAH SELANJUTNYA:\n" +
    "Jika sel A1 menampilkan '#REF!' bertuliskan 'You need to connect these sheets', " +
    "klik sel A1 lalu klik tombol biru 'Izinkan Akses' (Allow Access).";

  try {
    SpreadsheetApp.getUi().alert("✅ IMPORTRANGE Log Kedatangan Terpasang di Sel A1", alertMsg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    Logger.log(alertMsg);
  }

  return {
    success: true,
    sheetName: LOG_KEDATANGAN_SHEET_NAME,
    sourceSheet: LOG_KEDATANGAN_SOURCE_SHEET_NAME,
    formula: importRangeFormulaSemicolon,
    cell: "A1",
    message: alertMsg
  };
}

function getAllLogKedatanganRows() {
  if (_logKedatanganLoadedInRam && _logKedatanganMemoryCache && _logKedatanganMemoryCache.length > 0) {
    return _logKedatanganMemoryCache;
  }

  var records = [];
  var loadedFromLocal = false;

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(LOG_KEDATANGAN_SHEET_NAME);
    if (!sheet) {
      var sheets = ss.getSheets();
      for (var s = 0; s < sheets.length; s++) {
        if (sheets[s].getName().trim().toLowerCase() === LOG_KEDATANGAN_SHEET_NAME.trim().toLowerCase()) {
          sheet = sheets[s];
          break;
        }
      }
    }

    if (sheet) {
      var lastRow = sheet.getLastRow();
      if (lastRow >= LOG_KEDATANGAN_START_ROW) {
        var numRows = lastRow - LOG_KEDATANGAN_START_ROW + 1;
        var data = sheet.getRange(LOG_KEDATANGAN_START_ROW, 1, numRows, 14).getValues();
        if (data.length > 0 && data[0][0] !== "" && !String(data[0][0]).startsWith('#')) {
          for (var i = 0; i < data.length; i++) {
            var row = data[i];
            if (row[0] || row[1] || row[3] || row[7]) {
              records.push(parseLogKedatanganRow_(row));
            }
          }
          if (records.length > 0) {
            loadedFromLocal = true;
          }
        }
      }
    }
  } catch (localErr) {
    Logger.log("Local Log Kedatangan read note: " + localErr.message);
  }

  if (!loadedFromLocal) {
    var extSpreadsheetId = "1NJZ6D9KuPiaEpC8qey1fn2rrZivHnNLlMGurpGX87yk";
    try {
      var gid = "745488400";
      var csvUrl = "https://docs.google.com/spreadsheets/d/" + extSpreadsheetId + "/export?format=csv&gid=" + gid;
      var resp = UrlFetchApp.fetch(csvUrl, { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        var csvText = resp.getContentText();
        var csvRows = Utilities.parseCsv(csvText);
        for (var c = 2; c < csvRows.length; c++) {
          var cRow = csvRows[c];
          if (cRow && (cRow[0] || cRow[1] || cRow[3] || cRow[7])) {
            records.push(parseLogKedatanganRow_(cRow));
          }
        }
      }
    } catch (csvErr) {
      Logger.log("UrlFetch CSV Log Kedatangan fallback note: " + csvErr.message);
    }
  }

  _logKedatanganMemoryCache = records;
  _logKedatanganLoadedInRam = records.length > 0;
  return _logKedatanganMemoryCache;
}

function parseLogKedatanganRow_(row) {
  var tanggalVal = row[1];
  var tanggalStr = "";
  if (tanggalVal instanceof Date) {
    try {
      var tz = (typeof getCachedScriptTimeZone === "function" ? getCachedScriptTimeZone() : Session.getScriptTimeZone()) || "GMT+7";
      tanggalStr = Utilities.formatDate(tanggalVal, tz, "dd/MM/yyyy");
    } catch (e) {
      tanggalStr = String(tanggalVal);
    }
  } else {
    tanggalStr = String(tanggalVal || "").trim();
  }

  return {
    no: String(row[0] || "").trim(),
    tanggal: tanggalStr,
    turun: String(row[2] || "").trim(),
    noPo: String(row[3] || "").trim(),
    vendor: String(row[4] || "").trim(),
    nomerSjn: String(row[5] || "").trim(),
    komat: String(row[6] || "").trim(),
    deskripsi: String(row[7] || "").trim(),
    jumlahSjn: row[8] !== undefined && row[8] !== null ? String(row[8]).trim() : "",
    cekJumlahEkspedisi: row[9] !== undefined && row[9] !== null ? String(row[9]).trim() : "",
    deviasi: String(row[10] || "").trim(),
    proyek: String(row[11] || "").trim(),
    keterangan: String(row[12] || "").trim(),
    operatorHitung: String(row[13] || "").trim()
  };
}

// ============================================
// OPENS THE PRINT-READY STTPP PREVIEW
// ============================================
function openPrintView(data) {
  var template = HtmlService.createTemplateFromFile('PrintSTTPP');
  template.data = data;

  var htmlOutput = template.evaluate()
    .setWidth(1200)
    .setHeight(840);

  var dialogTitle = (data && data.isBlank)
    ? 'Cetak Lembar STTPP Kosong (Blank Sheet)'
    : ('Cetak Dokumen STTPP - ' + ((data && data.header && data.header.noSttpp) ? data.header.noSttpp : ''));

  SpreadsheetApp.getUi().showModalDialog(htmlOutput, dialogTitle);
  return true;
}

// ============================================
// LOGO (From KPMscript + Embedded REKA INKA Group Fallback)
// ============================================
var _logoMemoryCache = null;

function getEffectivePrintLogoId() {
  try {
    var props = PropertiesService.getScriptProperties();
    var envLogoId = props.getProperty('STTP_LOGO_ID') || props.getProperty('KPM_LOGO_ID');
    if (envLogoId && String(envLogoId).trim() && String(envLogoId).trim() !== "PASTE_YOUR_LOGO_FILE_ID_HERE") {
      return String(envLogoId).trim();
    }
  } catch (e) { }
  return PRINT.LOGO_ID || "";
}

function getLogoSafe() {
  var defaultLogo = typeof DEFAULT_REKA_LOGO_DATA_URL !== 'undefined' && DEFAULT_REKA_LOGO_DATA_URL
    ? DEFAULT_REKA_LOGO_DATA_URL
    : "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='154' height='54' viewBox='0 0 154 54'><rect width='154' height='54' fill='%23FFFFFF'/><circle cx='28' cy='24' r='16' fill='%23D9232A'/><circle cx='28' cy='24' r='8' fill='%23253575'/><text x='50' y='28' font-family='Arial Black,sans-serif' font-size='26' font-weight='900' fill='%231F2326'>REKA</text><text x='50' y='46' font-family='Arial,sans-serif' font-size='13' font-weight='800' fill='%231F2326'>INKA</text><text x='88' y='46' font-family='Georgia,serif' font-style='italic' font-size='16' font-weight='bold' fill='%23D9232A'>Group</text></svg>";
  var logoId = getEffectivePrintLogoId();
  if (!logoId || logoId === "PASTE_YOUR_LOGO_FILE_ID_HERE") {
    return defaultLogo;
  }

  // 1. RAM in-memory cache
  if (_logoMemoryCache && _logoMemoryCache.logoId === logoId) return _logoMemoryCache.dataUrl;

  // 2. ScriptCache
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get("APP_PRINT_LOGO_" + logoId);
    if (cached) {
      _logoMemoryCache = { logoId: logoId, dataUrl: cached };
      return cached;
    }
  } catch (e) { }

  // 3. Fallback: DriveApp fetch
  try {
    var file = DriveApp.getFileById(logoId);
    var blob = file.getBlob();
    var contentType = blob.getContentType();
    var base64 = Utilities.base64Encode(blob.getBytes());
    var dataUrl = "data:" + contentType + ";base64," + base64;
    _logoMemoryCache = { logoId: logoId, dataUrl: dataUrl };

    try {
      if (dataUrl.length < 100000) {
        CacheService.getScriptCache().put("APP_PRINT_LOGO_" + logoId, dataUrl, 21600); // 6 hours
      }
    } catch (ce) { }

    return dataUrl;
  } catch (err) {
    Logger.log("getLogoSafe warning: " + err.message);
    return defaultLogo;
  }
}

var DEFAULT_REKA_LOGO_DATA_URL = "data:image/png;base64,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";
