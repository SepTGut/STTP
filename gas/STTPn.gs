// ============================================
// STTP 2026 HIGH-PERFORMANCE ENGINE (STTPn.gs)
// ============================================

var STTP_SHEET_NAME = "STTP 2026";
var STTP_SHEET_NAME_LOWER = STTP_SHEET_NAME.trim().toLowerCase();
var STTP_SHEET_ALIASES = ["sttp 2026", "sttp", "sttpp 2026", "sttpp"];

var STTP_HEADER_ROW_1 = 1;
var STTP_HEADER_ROW_2 = 2;
var STTP_COLNUM_ROW = 0; // 0 = disabled / not forced, rows 1-9 are freely customizable
var STTP_START_ROW = 10; // Data starts at Row 10 in STTP 2026 (Rows 1-9 for custom headers, logo, titles)

var ROMAN_MONTHS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
var INDO_MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

/**
 * Dynamically resolves the active STTP sheet.
 */
function getSttpSheet(ss) {
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(STTP_SHEET_NAME);
  if (sheet) return sheet;

  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var nameLower = sheets[i].getName().trim().toLowerCase();
    for (var j = 0; j < STTP_SHEET_ALIASES.length; j++) {
      if (nameLower === STTP_SHEET_ALIASES[j]) {
        return sheets[i];
      }
    }
  }
  for (var k = 0; k < sheets.length; k++) {
    if (sheets[k].getName().toLowerCase().indexOf("sttp") !== -1) {
      return sheets[k];
    }
  }
  return null;
}

/**
 * Returns the column mapping for the sheet, dynamically supporting:
 * - Dynamic Schema: Auto-detects columns from header rows (Rows 1–9), supporting both:
 *   - New layout with PIC after SATUAN (NO..KET, ITEM, KODE MATERIAL, DESKRIPSI..SATUAN, PIC, KETERANGAN, FOTO)
 *   - Legacy layouts (PIC before ITEM, with or without Col K "KET", or before ITEM/KODE migration)
 */
function getSttpColumnSchema(sheet) {
  var legacyFallbackSchema = {
    isMigrated: false,
    TOTAL_COLS: 18,
    COL_NO: 1,              // A: No
    COL_TANGGAL: 2,         // B: TANGGAL
    COL_NO_TAHUN: 3,        // C: NO URUT TAHUN
    COL_NO_BULAN: 4,        // D: NO URUT BULAN
    COL_PEJABAT: 5,         // E: KODE PEJABAT
    COL_TYPE: 6,            // F: KODE TYPE
    COL_UNIT: 7,            // G: UNIT
    COL_BULAN: 8,           // H: BULAN
    COL_TAHUN: 9,           // I: TAHUN
    COL_PROYEK: 10,         // J: PROYEK
    COL_KET: 11,            // K: KET
    COL_PIC: 12,            // L: PIC
    COL_ITEM: 0,            // Not yet inserted
    COL_KODE: 0,            // Not yet inserted
    COL_DESKRIPSI: 13,      // M: DESKRIPSI BARANG
    COL_KERETA: 14,         // N: KERETA
    COL_QTY: 15,            // O: QTY
    COL_TOTAL: 16,          // P: TOTAL
    COL_SATUAN: 17,         // Q: SATUAN
    COL_KETERANGAN: 18,     // R: KETERANGAN
    COL_FOTO: 0             // Not yet inserted
  };

  if (!sheet) return legacyFallbackSchema;

  try {
    var maxC = Math.max(sheet.getLastColumn ? sheet.getLastColumn() : 18, 18);
    var checkCols = Math.min(maxC, 30);
    var headerScanRows = Math.max((typeof STTP_START_ROW !== "undefined" ? STTP_START_ROW - 1 : 9), 2);
    var range = sheet.getRange(1, 1, headerScanRows, checkCols);
    var headerRows = range ? range.getValues() : [];

    var d = {};
    for (var c = 0; c < checkCols; c++) {
      var colIdx = c + 1;
      var colTexts = [];
      for (var hr = 0; hr < headerRows.length; hr++) {
        var str = String((headerRows[hr] && headerRows[hr][c] !== undefined) ? headerRows[hr][c] : "").trim();
        if (str) colTexts.push(str);
      }
      var text = colTexts.join(" ").toUpperCase();
      var hasExactNo = false;
      for (var tn = 0; tn < colTexts.length; tn++) {
        if (/^NO\.?$/i.test(colTexts[tn])) {
          hasExactNo = true;
          break;
        }
      }

      if (hasExactNo && !d.COL_NO) {
        d.COL_NO = colIdx;
      } else if (text.indexOf("TANGGAL") !== -1 || text.indexOf("DATE") !== -1) {
        if (!d.COL_TANGGAL) d.COL_TANGGAL = colIdx;
      } else if (text.indexOf("URUT TAHUN") !== -1 || (text.indexOf("URUT") !== -1 && text.indexOf("TAHUN") !== -1)) {
        d.COL_NO_TAHUN = colIdx;
      } else if (text.indexOf("URUT BULAN") !== -1 || (text.indexOf("URUT") !== -1 && text.indexOf("BULAN") !== -1)) {
        d.COL_NO_BULAN = colIdx;
      } else if (text.indexOf("PEJABAT") !== -1) {
        d.COL_PEJABAT = colIdx;
      } else if (text.indexOf("TYPE") !== -1 || text.indexOf("TIPE") !== -1) {
        d.COL_TYPE = colIdx;
      } else if (text.indexOf("UNIT") !== -1 && text.indexOf("COMMUNITY") === -1) {
        d.COL_UNIT = colIdx;
      } else if (text.indexOf("BULAN") !== -1 && text.indexOf("URUT") === -1) {
        d.COL_BULAN = colIdx;
      } else if (text.indexOf("TAHUN") !== -1 && text.indexOf("URUT") === -1) {
        d.COL_TAHUN = colIdx;
      } else if (text.indexOf("PROYEK") !== -1 || text.indexOf("PROJECT") !== -1) {
        d.COL_PROYEK = colIdx;
      } else if ((text.indexOf("KET") !== -1 || text.indexOf("KET.") !== -1) && text.indexOf("KETERANGAN") === -1 && text.indexOf("PAKET") === -1) {
        d.COL_KET = colIdx;
      } else if (text.indexOf("PIC") !== -1) {
        d.COL_PIC = colIdx;
      } else if (text.indexOf("ITEM") !== -1) {
        if (!d.COL_ITEM) d.COL_ITEM = colIdx;
      } else if (text.indexOf("KODE") !== -1 && text.indexOf("PEJABAT") === -1 && text.indexOf("TYPE") === -1 && text.indexOf("TIPE") === -1) {
        if (!d.COL_KODE) d.COL_KODE = colIdx;
      } else if (text.indexOf("DESKRIPSI") !== -1 || text.indexOf("NAMA BARANG") !== -1) {
        d.COL_DESKRIPSI = colIdx;
      } else if (text.indexOf("KERETA") !== -1 || text.indexOf("TRAINSET") !== -1) {
        d.COL_KERETA = colIdx;
      } else if (text.indexOf("QTY") !== -1 || text.indexOf("JUMLAH") !== -1) {
        d.COL_QTY = colIdx;
      } else if (text.indexOf("TOTAL") !== -1) {
        d.COL_TOTAL = colIdx;
      } else if (text.indexOf("SATUAN") !== -1 || text.indexOf("UOM") !== -1) {
        d.COL_SATUAN = colIdx;
      } else if (text.indexOf("KETERANGAN") !== -1 || text.indexOf("REMARK") !== -1 || text.indexOf("NOTE") !== -1) {
        d.COL_KETERANGAN = colIdx;
      } else if (text.indexOf("FOTO") !== -1 || text.indexOf("DOKUMENTASI") !== -1 || text.indexOf("PHOTO") !== -1) {
        d.COL_FOTO = colIdx;
      }
    }

    if (d.COL_DESKRIPSI || d.COL_NO_TAHUN) {
      var isMigrated = Boolean(d.COL_ITEM && d.COL_KODE);
      var hasKet = Boolean(d.COL_KET);
      var maxFoundCol = Math.max(
        d.COL_FOTO || 0,
        d.COL_KETERANGAN || 0,
        d.COL_PIC || 0,
        d.COL_SATUAN || 0,
        d.COL_DESKRIPSI || 0
      );
      var picBeforeItem = Boolean(d.COL_PIC && d.COL_DESKRIPSI && d.COL_PIC < d.COL_DESKRIPSI);
      var shiftBeforeDesc = picBeforeItem ? 1 : 0;

      return {
        isMigrated: isMigrated,
        TOTAL_COLS: maxFoundCol || (isMigrated ? (hasKet ? 21 : 20) : 18),
        COL_NO: d.COL_NO || 1,
        COL_TANGGAL: d.COL_TANGGAL || 2,
        COL_NO_TAHUN: d.COL_NO_TAHUN || 3,
        COL_NO_BULAN: d.COL_NO_BULAN || 4,
        COL_PEJABAT: d.COL_PEJABAT || 5,
        COL_TYPE: d.COL_TYPE || 6,
        COL_UNIT: d.COL_UNIT || 7,
        COL_BULAN: d.COL_BULAN || 8,
        COL_TAHUN: d.COL_TAHUN || 9,
        COL_PROYEK: d.COL_PROYEK || 10,
        COL_KET: d.COL_KET || 0, // 0 if Column K was deleted!
        COL_ITEM: isMigrated ? (d.COL_ITEM || ((hasKet ? 12 : 11) + shiftBeforeDesc)) : 0,
        COL_KODE: isMigrated ? (d.COL_KODE || ((hasKet ? 13 : 12) + shiftBeforeDesc)) : 0,
        COL_DESKRIPSI: d.COL_DESKRIPSI || (isMigrated ? ((hasKet ? 14 : 13) + shiftBeforeDesc) : (12 + shiftBeforeDesc)),
        COL_KERETA: d.COL_KERETA || (isMigrated ? ((hasKet ? 15 : 14) + shiftBeforeDesc) : (13 + shiftBeforeDesc)),
        COL_QTY: d.COL_QTY || (isMigrated ? ((hasKet ? 16 : 15) + shiftBeforeDesc) : (14 + shiftBeforeDesc)),
        COL_TOTAL: d.COL_TOTAL || (isMigrated ? ((hasKet ? 17 : 16) + shiftBeforeDesc) : (15 + shiftBeforeDesc)),
        COL_SATUAN: d.COL_SATUAN || (isMigrated ? ((hasKet ? 18 : 17) + shiftBeforeDesc) : (16 + shiftBeforeDesc)),
        COL_PIC: d.COL_PIC || (isMigrated ? (hasKet ? 19 : 18) : 17),
        COL_KETERANGAN: d.COL_KETERANGAN || (isMigrated ? (hasKet ? 20 : 19) : 18),
        COL_FOTO: isMigrated ? (d.COL_FOTO || (hasKet ? 21 : 20)) : 0
      };
    }
  } catch (e) {
    Logger.log("getSttpColumnSchema dynamic scan note: " + e.message);
  }

  return legacyFallbackSchema;
}

/**
 * Detects and removes accidental duplicate ITEM and KODE MATERIAL columns
 * caused by legacy schema migrations.
 */
function cleanupDuplicateColumns(sheet) {
  try {
    if (!sheet) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) return false;
      sheet = getSttpSheet(ss);
    }
    if (!sheet) return false;

    var maxC = Math.max(sheet.getLastColumn ? sheet.getLastColumn() : 18, 18);
    var checkCols = Math.min(maxC, 30);
    var headerScanRows = Math.max((typeof STTP_START_ROW !== "undefined" ? STTP_START_ROW - 1 : 9), 2);
    var headers = sheet.getRange(1, 1, headerScanRows, checkCols).getValues();

    var itemCols = [];
    var kodeCols = [];

    for (var c = 0; c < checkCols; c++) {
      var colIdx = c + 1;
      var colTexts = [];
      for (var hr = 0; hr < headers.length; hr++) {
        var str = String((headers[hr] && headers[hr][c] !== undefined) ? headers[hr][c] : "").trim();
        if (str) colTexts.push(str);
      }
      var text = colTexts.join(" ").toUpperCase();

      if (text.indexOf("ITEM") !== -1) {
        itemCols.push(colIdx);
      } else if (text.indexOf("KODE") !== -1 && text.indexOf("PEJABAT") === -1 && text.indexOf("TYPE") === -1 && text.indexOf("TIPE") === -1) {
        kodeCols.push(colIdx);
      }
    }

    var removed = false;

    // Pattern 1: Col 12 has ITEM (e.g. ITEM (SemiOto)), Col 13 is ITEM, Col 14 is KODE MATERIAL, Col 15 is KODE MATERIAL
    // The inserted duplicate columns are Col 13 and Col 14 (Columns M and N).
    if (itemCols.length >= 2 && kodeCols.length >= 2) {
      if (itemCols.indexOf(12) !== -1 && itemCols.indexOf(13) !== -1 &&
          kodeCols.indexOf(14) !== -1 && kodeCols.indexOf(15) !== -1) {
        Logger.log("cleanupDuplicateColumns: Removing duplicate columns 13 and 14 (M and N)");
        sheet.deleteColumns(13, 2);
        removed = true;
      } else if (itemCols.indexOf(13) !== -1 && kodeCols.indexOf(14) !== -1) {
        sheet.deleteColumns(13, 2);
        removed = true;
      }
    }

    if (removed) {
      // Standardize header on Col 12 to "ITEM"
      try {
        sheet.getRange(1, 12).setValue("ITEM");
        sheet.getRange(2, 12).setValue("");
        sheet.getRange(1, 12, 2, 1).mergeVertically();
      } catch (e) { }

      repairRow3ColumnNumbers(sheet);
      return true;
    }
  } catch (e) {
    Logger.log("cleanupDuplicateColumns note: " + e.message);
  }
  return false;
}

function runCleanupDuplicateColumnsUi() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) {
    SpreadsheetApp.getUi().alert("Sheet STTP tidak ditemukan.");
    return;
  }
  var success = cleanupDuplicateColumns(sheet);
  if (success) {
    SpreadsheetApp.getUi().alert("Berhasil! Kolom duplikat (ITEM & KODE MATERIAL) telah dibersihkan dan nomor kolom telah dirapikan kembali ke 20 kolom.");
  } else {
    SpreadsheetApp.getUi().alert("Tidak ditemukan kolom duplikat. Struktur kolom sudah benar.");
  }
}

/**
 * Ensures the sheet has the 20-column schema (inserts ITEM & KODE MATERIAL if not yet migrated).
 */
function ensureHybridColumnsExist(sheet) {
  if (!sheet) sheet = getSttpSheet();
  if (!sheet) return null;

  // First, remove any accidental duplicate columns if present
  cleanupDuplicateColumns(sheet);

  var schema = getSttpColumnSchema(sheet);
  if (schema.isMigrated || (schema.COL_ITEM > 0 && schema.COL_KODE > 0)) return schema;

  // Scan headers to ensure no ITEM or KODE column already exists anywhere
  var maxC = Math.max(sheet.getLastColumn ? sheet.getLastColumn() : 18, 18);
  var checkCols = Math.min(maxC, 30);
  var headerScanRows = Math.max((typeof STTP_START_ROW !== "undefined" ? STTP_START_ROW - 1 : 9), 2);
  var headers = sheet.getRange(1, 1, headerScanRows, checkCols).getValues();
  var foundItem = false;
  var foundKode = false;
  for (var c = 0; c < checkCols; c++) {
    var colTexts = [];
    for (var hr = 0; hr < headers.length; hr++) {
      var str = String((headers[hr] && headers[hr][c] !== undefined) ? headers[hr][c] : "").trim();
      if (str) colTexts.push(str);
    }
    var h = colTexts.join(" ").toUpperCase();
    if (h.indexOf("ITEM") !== -1) foundItem = true;
    if (h.indexOf("KODE") !== -1 && h.indexOf("PEJABAT") === -1 && h.indexOf("TYPE") === -1 && h.indexOf("TIPE") === -1) {
      foundKode = true;
    }
  }

  // If already present, never insert duplicate columns
  if (foundItem || foundKode) {
    return schema;
  }

  // Only insert 2 columns if BOTH ITEM and KODE are completely absent and DESKRIPSI is present
  var insertPos = schema.COL_DESKRIPSI > 0 ? schema.COL_DESKRIPSI : 12;
  sheet.insertColumnsBefore(insertPos, 2);

  // Set Headers on Row 1 & Row 2 and merge vertically like adjacent columns
  sheet.getRange(1, insertPos).setValue("ITEM");
  sheet.getRange(1, insertPos + 1).setValue("KODE MATERIAL");
  try {
    sheet.getRange(1, insertPos, 2, 1).mergeVertically();
    sheet.getRange(1, insertPos + 1, 2, 1).mergeVertically();
  } catch (e) { }

  repairRow3ColumnNumbers(sheet);

  // Style the new headers to match the table header
  var headerRange = sheet.getRange(1, insertPos, 3, 2);
  headerRange.setHorizontalAlignment("center");
  headerRange.setVerticalAlignment("middle");
  headerRange.setFontWeight("bold");
  headerRange.setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID);

  sheet.setColumnWidth(insertPos, 55);      // ITEM
  sheet.setColumnWidth(insertPos + 1, 150); // KODE MATERIAL

  return getSttpColumnSchema(sheet);
}

var _cachedScriptTimeZone = null;
function getCachedScriptTimeZone() {
  if (!_cachedScriptTimeZone) {
    try {
      _cachedScriptTimeZone = Session.getScriptTimeZone() || "Asia/Jakarta";
    } catch (e) {
      _cachedScriptTimeZone = "Asia/Jakarta";
    }
  }
  return _cachedScriptTimeZone;
}

/**
 * Converts a Roman numeral month ("I".."XII") to 0-indexed month (0..11), or -1 if invalid.
 */
function romanMonthToIndex(roman) {
  if (!roman) return -1;
  var clean = String(roman).trim().toUpperCase();
  return ROMAN_MONTHS.indexOf(clean);
}

/**
 * Cross-realm safe Date object check for Apps Script V8 and VM sandboxes.
 */
function isValidDateObj(d) {
  return Boolean(d && typeof d.getTime === "function" && !isNaN(d.getTime()));
}

/**
 * Formats a Date object or date string into Indonesian full date ("5 November 2026").
 */
function formatTanggalIndonesia(dateVal, fallbackRomanMonth, fallbackYear) {
  if (isValidDateObj(dateVal)) {
    var d = dateVal.getDate();
    var mName = INDO_MONTH_NAMES[dateVal.getMonth()] || "";
    var y = dateVal.getFullYear();
    return d + " " + mName + " " + y;
  }

  if (dateVal !== null && dateVal !== undefined && String(dateVal).trim() !== "") {
    var s = String(dateVal).trim();
    // Match dd/MM/yyyy or dd-MM-yyyy
    var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      var dayNum = parseInt(dmy[1], 10);
      var monthIdx = parseInt(dmy[2], 10) - 1;
      var yrNum = parseInt(dmy[3], 10);
      if (monthIdx >= 0 && monthIdx < 12) {
        return dayNum + " " + INDO_MONTH_NAMES[monthIdx] + " " + yrNum;
      }
    }
    // Match yyyy-MM-dd
    var ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      var dayNum2 = parseInt(ymd[3], 10);
      var monthIdx2 = parseInt(ymd[2], 10) - 1;
      var yrNum2 = parseInt(ymd[1], 10);
      if (monthIdx2 >= 0 && monthIdx2 < 12) {
        return dayNum2 + " " + INDO_MONTH_NAMES[monthIdx2] + " " + yrNum2;
      }
    }
    return s;
  }

  // Fallback if date cell is blank: use current day with row's Roman month/year or today
  var now = new Date();
  var mIdx = romanMonthToIndex(fallbackRomanMonth);
  var yr = parseInt(fallbackYear, 10);
  if (isNaN(yr) || yr < 2020 || yr > 2035) yr = now.getFullYear();
  if (mIdx >= 0 && mIdx === now.getMonth()) {
    return now.getDate() + " " + INDO_MONTH_NAMES[mIdx] + " " + yr;
  } else if (mIdx >= 0) {
    return INDO_MONTH_NAMES[mIdx] + " " + yr;
  }
  return now.getDate() + " " + INDO_MONTH_NAMES[now.getMonth()] + " " + yr;
}

/**
 * Builds the standardized STTPP Document Number from segmented column values.
 * Example: 598 + 4 + REKA + STTP + PPO + XI + 2026 -> "598.04/REKA/STTP/PPO/XI/2026"
 */
function formatSttppNumber(meta) {
  meta = meta || {};
  var settings = (typeof getMasterSettings === 'function') ? getMasterSettings() : {};
  var rawTahunNo = String(meta.noUrutTahun !== undefined && meta.noUrutTahun !== null ? meta.noUrutTahun : "").trim();
  var rawBulanNo = String(meta.noUrutBulan !== undefined && meta.noUrutBulan !== null ? meta.noUrutBulan : "").trim();

  var numT = rawTahunNo.match(/\d+/);
  var noTahunFormatted = numT ? String(parseInt(numT[0], 10)).padStart(3, '0') : (rawTahunNo || "001");

  var numB = rawBulanNo.match(/\d+/);
  var noBulanFormatted = numB ? String(parseInt(numB[0], 10)).padStart(2, '0') : "01";

  var pejabat = String(meta.kodePejabat || settings.pejabat || "REKA").trim() || "REKA";
  var kodeType = String(meta.kodeType || settings.kodeType || "GEN").trim() || "GEN";
  var ket = String(meta.ket || settings.ket || "STTP").trim() || "STTP";
  var unit = String(meta.unit || settings.unit || "PPO").trim() || "PPO";

  var now = new Date();
  var bulan = String(meta.bulan || ROMAN_MONTHS[now.getMonth()]).trim() || ROMAN_MONTHS[now.getMonth()];
  var rawYear = parseInt(meta.tahun, 10);
  var tahun = (!isNaN(rawYear) && rawYear >= 2020 && rawYear <= 2035) ? String(rawYear) : String(now.getFullYear());

  var tpl = settings.template || "{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}";
  return tpl
    .replace(/\{noTahun\}/g, noTahunFormatted)
    .replace(/\{noBulan\}/g, noBulanFormatted)
    .replace(/\{pejabat\}/g, pejabat)
    .replace(/\{type\}/g, kodeType)
    .replace(/\{ket\}/g, ket)
    .replace(/\{unit\}/g, unit)
    .replace(/\{month\}/g, bulan)
    .replace(/\{year\}/g, tahun);
}

/**
 * Extracts an inline Material Code (Komat) and Description from a single line of text.
 * Supports patterns used in STTP 2026:
 *   "22B58SP83101ASX00\tConnector Housing, Harting 09 32 018 *3101"
 *   "22D17KU00015GCX00        Skun Fork non Insulated..."
 */
function extractInlineKodeAndDeskripsi(rawLine) {
  var clean = String(rawLine || "").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim();
  if (!clean) return { kode: "", deskripsi: "" };

  // 1. Tab-separated Kode + Deskripsi
  if (clean.indexOf("\t") !== -1) {
    var tabParts = clean.split("\t");
    var firstPart = tabParts[0].trim();
    var restPart = tabParts.slice(1).join(" ").trim();
    if (/^[0-9A-Z][0-9A-Z\-\.]{5,24}$/i.test(firstPart) && /\d/.test(firstPart) && restPart) {
      return { kode: firstPart.toUpperCase(), deskripsi: restPart };
    }
  }

  // 2. Rekaindo standard 15-20 char alphanumeric Komat at start of line followed by spaces
  var komatMatch = clean.match(/^([0-9]{2}[A-Z0-9]{10,20})\s+(.+)$/);
  if (komatMatch) {
    return {
      kode: komatMatch[1].trim().toUpperCase(),
      deskripsi: komatMatch[2].trim()
    };
  }

  return { kode: "", deskripsi: clean };
}

/**
 * Unpacks a single spreadsheet row into 1 or more material items, handling both:
 * - Migrated single-item rows (with COL_KODE and COL_DESKRIPSI)
 * - Legacy multiline (Alt+Enter / \n) rows where multiple items are stacked in a single cell
 */
function parseRowIntoMaterialItems(rowArray, schema) {
  var rawKodeCell = schema.COL_KODE ? String(rowArray[schema.COL_KODE - 1] || "").trim() : "";
  var rawDescCell = String(rowArray[schema.COL_DESKRIPSI - 1] || "");
  var rawKeretaCell = schema.COL_KERETA ? String(rowArray[schema.COL_KERETA - 1] || "").trim() : "";
  var rawQtyCell = rowArray[schema.COL_QTY - 1];
  var rawTotalCell = rowArray[schema.COL_TOTAL - 1];
  var rawSatuanCell = rowArray[schema.COL_SATUAN - 1];
  var rawPicCell = schema.COL_PIC ? String(rowArray[schema.COL_PIC - 1] || "").trim() : "";
  var rawKetCell = String(rowArray[schema.COL_KETERANGAN - 1] || "").trim();

  // Repair anomaly where SATUAN was accidentally typed into TOTAL column (e.g. Row 282 'Pcs\nPcs\n')
  if ((rawSatuanCell === null || rawSatuanCell === undefined || String(rawSatuanCell).trim() === "") &&
      rawTotalCell && /[A-Za-z]/.test(String(rawTotalCell))) {
    rawSatuanCell = rawTotalCell;
  }

  var descLines = rawDescCell
    .split(/\r?\n/)
    .map(function (s) { return s.replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").trim(); })
    .filter(function (s) { return s !== ""; });

  var rawKodeLines = rawKodeCell
    ? rawKodeCell.split(/\r?\n/).map(function (s) {
        var t = s.trim();
        return (t === "-" || t === "—") ? "" : t;
      })
    : [];
  var hasAnyKode = rawKodeLines.some(function (s) { return s !== ""; });
  var kodeLines = hasAnyKode ? rawKodeLines : [];

  var itemCount = Math.max(descLines.length, kodeLines.length);
  if (itemCount === 0) return [];

  var rawKeretaLines = rawKeretaCell
    ? rawKeretaCell.split(/\r?\n/).map(function (s) {
        var t = s.trim();
        return (t === "-" || t === "—") ? "" : t;
      })
    : [];
  var hasAnyKereta = rawKeretaLines.some(function (s) { return s !== ""; });
  var keretaLines = hasAnyKereta ? rawKeretaLines : [];

  var qtyLines = (rawQtyCell !== null && rawQtyCell !== undefined && String(rawQtyCell).trim() !== "")
    ? String(rawQtyCell).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; })
    : [];

  var satuanLines = (rawSatuanCell !== null && rawSatuanCell !== undefined && String(rawSatuanCell).trim() !== "")
    ? String(rawSatuanCell).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; })
    : [];

  var rawPicLines = rawPicCell
    ? rawPicCell.split(/\r?\n/).map(function (s) {
        var t = s.trim();
        return (t === "-" || t === "—") ? "" : t;
      })
    : [];
  var hasAnyPic = rawPicLines.some(function (s) { return s !== ""; });
  var picLines = hasAnyPic ? rawPicLines : [];

  var splitKet = rawKetCell ? rawKetCell.split(/\r?\n/).map(function (s) { return s.trim(); }) : [];
  while (splitKet.length > 0 && splitKet[splitKet.length - 1] === "") {
    splitKet.pop();
  }
  var nonUrlKet = splitKet.filter(function (t) {
    return !(typeof isPhotoUrlLine_ === "function" && isPhotoUrlLine_(t));
  });
  var effectiveKetSource = (nonUrlKet.length === itemCount || splitKet.length !== itemCount) ? nonUrlKet : splitKet;
  var rawKetLines = effectiveKetSource.map(function (t) {
    if (t === "-" || t === "—") return "";
    if (typeof isPhotoUrlLine_ === "function" && isPhotoUrlLine_(t)) return "";
    return t;
  });
  var hasAnyKet = rawKetLines.some(function (s) { return s !== ""; });
  var ketLines = hasAnyKet ? rawKetLines : [];

  var items = [];
  for (var i = 0; i < itemCount; i++) {
    var lineDesc = descLines[i] || "";
    var explicitKode = kodeLines[i] || (kodeLines.length === 1 && itemCount === 1 ? kodeLines[0] : "");
    var parsed = extractInlineKodeAndDeskripsi(lineDesc);

    var finalKode = explicitKode || parsed.kode;
    var finalDesc = explicitKode ? lineDesc : parsed.deskripsi;

    var finalKereta = "";
    if (keretaLines.length === itemCount) {
      finalKereta = keretaLines[i];
    } else if (keretaLines.length === 1) {
      finalKereta = keretaLines[0];
    } else if (i < keretaLines.length) {
      finalKereta = keretaLines[i];
    }

    var finalQty = "";
    if (i < qtyLines.length) {
      finalQty = qtyLines[i];
    } else if (qtyLines.length === 1) {
      finalQty = qtyLines[0];
    }

    var finalSatuan = "";
    if (i < satuanLines.length) {
      finalSatuan = satuanLines[i];
    } else if (satuanLines.length === 1) {
      finalSatuan = satuanLines[0];
    }

    var finalPic = "";
    if (picLines.length === itemCount) {
      finalPic = picLines[i];
    } else if (picLines.length === 1) {
      finalPic = picLines[0];
    } else if (i < picLines.length) {
      finalPic = picLines[i];
    }

    var finalKet = "";
    if (ketLines.length === itemCount) {
      finalKet = ketLines[i];
    } else if (i === 0 && ketLines.length > 0) {
      finalKet = ketLines.filter(function (k) { return k !== ""; }).join(" / ");
    }

    items.push({
      kode: finalKode,
      deskripsiSpesifikasi: finalDesc,
      kereta: finalKereta,
      qty: finalQty,
      satuan: finalSatuan,
      pic: finalPic,
      keterangan: finalKet
    });
  }

  return items;
}

/**
 * Packs an STTPP group's header metadata (Cols A–L) and multiple material items into a single
 * multiline (\n) spreadsheet row where:
 * - Header columns (NO, TANGGAL, NO URUT TAHUN..PIC) remain single-line values
 * - Item columns (ITEM, KODE MATERIAL, DESKRIPSI BARANG, QTY, SATUAN, KETERANGAN) join line-by-line with \n
 * - Photo column (COL_FOTO, Col U) is left untouched by batch spreadsheet writes
 */
function getWriteColsWithoutFoto_(schema) {
  if (!schema || !schema.TOTAL_COLS) return 0;
  if (schema.COL_FOTO && schema.COL_FOTO === schema.TOTAL_COLS && schema.TOTAL_COLS > 1) {
    return schema.TOTAL_COLS - 1;
  }
  return schema.TOTAL_COLS;
}

function packItemsIntoMultilineRowData_(anchorRowData, items, rowNum, schema, mergedPhotoRefs) {
  var packed = new Array(schema.TOTAL_COLS);
  for (var c = 0; c < schema.TOTAL_COLS; c++) {
    packed[c] = (anchorRowData && anchorRowData[c] !== undefined && anchorRowData[c] !== null) ? anchorRowData[c] : "";
  }

  packed[schema.COL_NO - 1] = rowNum - STTP_START_ROW + 1;

  if (schema.COL_FOTO) {
    if (Array.isArray(mergedPhotoRefs)) {
      packed[schema.COL_FOTO - 1] = mergedPhotoRefs.join(", ");
    } else if (typeof extractPhotoRefsFromRow_ === "function") {
      var extractedRefs = extractPhotoRefsFromRow_(anchorRowData, schema);
      packed[schema.COL_FOTO - 1] = extractedRefs.join(", ");
    }
  }

  if (!items || items.length === 0) {
    return packed;
  }

  var itemNums = [];
  var kodes = [];
  var descs = [];
  var keretas = [];
  var qtys = [];
  var satuans = [];
  var pics = [];
  var kets = [];
  var hasAnyKode = false;
  var hasAnyKereta = false;
  var hasAnyPic = false;
  var hasAnyKet = false;

  for (var i = 0; i < items.length; i++) {
    var itm = items[i];
    itemNums.push(String(i + 1));

    var k = String(itm.kode || "").trim();
    if (k === "-" || k === "—") k = "";
    if (k !== "") hasAnyKode = true;
    kodes.push(k);

    descs.push(String(itm.deskripsiSpesifikasi || itm.nama || "").trim());

    var kr = (itm.kereta !== undefined && itm.kereta !== null)
      ? String(itm.kereta).trim()
      : (schema.COL_KERETA && anchorRowData ? String(anchorRowData[schema.COL_KERETA - 1] || "").trim() : "");
    if (kr === "-" || kr === "—") kr = "";
    if (kr !== "") hasAnyKereta = true;
    keretas.push(kr);

    qtys.push(itm.qty !== undefined && itm.qty !== null && String(itm.qty).trim() !== "" ? String(itm.qty).trim() : "1");
    satuans.push(String(itm.satuan || "Pcs").trim() || "Pcs");

    var pc = (itm.pic !== undefined && itm.pic !== null)
      ? String(itm.pic).trim()
      : (schema.COL_PIC && anchorRowData ? String(anchorRowData[schema.COL_PIC - 1] || "").trim() : "");
    if (pc === "-" || pc === "—") pc = "";
    if (pc !== "") hasAnyPic = true;
    pics.push(pc);

    var kt = String(itm.keterangan || "").trim();
    if (kt === "-" || kt === "—") kt = "";
    if (kt !== "") hasAnyKet = true;
    kets.push(kt);
  }

  if (schema.COL_ITEM) {
    packed[schema.COL_ITEM - 1] = items.length === 1 ? 1 : itemNums.join("\n");
  }

  if (schema.COL_KODE) {
    if (!hasAnyKode) {
      packed[schema.COL_KODE - 1] = "";
    } else if (items.length === 1) {
      packed[schema.COL_KODE - 1] = kodes[0];
    } else {
      packed[schema.COL_KODE - 1] = kodes.map(function (k) { return k || "-"; }).join("\n");
    }
  } else if (hasAnyKode) {
    descs = descs.map(function (d, idx) {
      return kodes[idx] ? (kodes[idx] + "\t" + d) : d;
    });
  }

  packed[schema.COL_DESKRIPSI - 1] = descs.join("\n");

  if (schema.COL_KERETA) {
    if (!hasAnyKereta) {
      packed[schema.COL_KERETA - 1] = "";
    } else {
      var uniqueNonEmptyKr = [];
      for (var uk = 0; uk < keretas.length; uk++) {
        if (keretas[uk] && uniqueNonEmptyKr.indexOf(keretas[uk]) === -1) {
          uniqueNonEmptyKr.push(keretas[uk]);
        }
      }
      var allSameKr = (uniqueNonEmptyKr.length === 1) && keretas.every(function (val) { return val === uniqueNonEmptyKr[0]; });
      if (items.length === 1 || allSameKr) {
        packed[schema.COL_KERETA - 1] = uniqueNonEmptyKr[0];
      } else {
        packed[schema.COL_KERETA - 1] = keretas.map(function (val) { return val || "-"; }).join("\n");
      }
    }
  }

  packed[schema.COL_QTY - 1] = items.length === 1 ? (parseFloat(qtys[0]) || qtys[0]) : qtys.join("\n");

  // Sum all numeric quantities for TOTAL column (Jumlah Total Dokumen)
  if (schema.COL_TOTAL) {
    var totalSum = 0;
    var hasNumericQty = false;
    for (var q = 0; q < qtys.length; q++) {
      var cleanQ = String(qtys[q]).trim().replace(",", ".");
      var num = parseFloat(cleanQ);
      if (!isNaN(num)) {
        totalSum += num;
        hasNumericQty = true;
      }
    }
    if (hasNumericQty) {
      packed[schema.COL_TOTAL - 1] = Math.round(totalSum * 10000) / 10000;
    } else {
      packed[schema.COL_TOTAL - 1] = items.length === 1 ? (anchorRowData[schema.COL_TOTAL - 1] || "") : "";
    }
  }

  packed[schema.COL_SATUAN - 1] = satuans.join("\n");

  if (schema.COL_PIC) {
    if (!hasAnyPic) {
      packed[schema.COL_PIC - 1] = "";
    } else {
      var uniqueNonEmptyPic = [];
      for (var up = 0; up < pics.length; up++) {
        if (pics[up] && uniqueNonEmptyPic.indexOf(pics[up]) === -1) {
          uniqueNonEmptyPic.push(pics[up]);
        }
      }
      var allSamePic = (uniqueNonEmptyPic.length === 1) && pics.every(function (val) { return val === uniqueNonEmptyPic[0]; });
      if (items.length === 1 || allSamePic) {
        packed[schema.COL_PIC - 1] = uniqueNonEmptyPic[0];
      } else {
        packed[schema.COL_PIC - 1] = pics.map(function (val) { return val || "-"; }).join("\n");
      }
    }
  }

  if (hasAnyKet) {
    packed[schema.COL_KETERANGAN - 1] = items.length === 1
      ? kets[0]
      : kets.map(function (kt) { return kt || "-"; }).join("\n");
  } else {
    packed[schema.COL_KETERANGAN - 1] = "";
  }

  return packed;
}

/**
 * Harvests historical Kode Material -> Deskripsi & Satuan mappings from STTP 2026 into memory cache.
 */
function harvestSttpSheetMaterialsIntoMap(targetMap) {
  if (!targetMap) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) return;

  var schema = getSttpColumnSchema(sheet);
  var numRows = lastRow - STTP_START_ROW + 1;
  var data = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();

  for (var r = 0; r < data.length; r++) {
    var items = parseRowIntoMaterialItems(data[r], schema);
    for (var i = 0; i < items.length; i++) {
      var itm = items[i];
      if (itm.kode && itm.deskripsiSpesifikasi) {
        var key = itm.kode.toUpperCase();
        if (!targetMap.hasOwnProperty(key)) {
          targetMap[key] = {
            kode: itm.kode,
            nama: itm.deskripsiSpesifikasi,
            satuan: itm.satuan || "Pcs",
            source: "sttp_history"
          };
        }
      }
    }
  }
}

/**
 * Resolves the 4-digit year from a row's TAHUN column or TANGGAL column.
 */
function resolveRowYear_(rowArray, schema, fallbackYear) {
  if (!rowArray || !schema) return fallbackYear;
  var rawTahun = parseInt(rowArray[schema.COL_TAHUN - 1], 10);
  if (!isNaN(rawTahun) && rawTahun >= 2020 && rawTahun <= 2100) {
    return rawTahun;
  }
  var rawDate = rowArray[schema.COL_TANGGAL - 1];
  if (isValidDateObj(rawDate)) {
    return rawDate.getFullYear();
  }
  return fallbackYear;
}

/**
 * Resolves the Roman month (I..XII) from a row's BULAN column or TANGGAL column.
 */
function resolveRowMonthRoman_(rowArray, schema, fallbackRoman) {
  if (!rowArray || !schema) return fallbackRoman;
  var rawBulan = String(rowArray[schema.COL_BULAN - 1] || "").trim().toUpperCase();
  if (ROMAN_MONTHS.indexOf(rawBulan) !== -1) {
    return rawBulan;
  }
  var rawDate = rowArray[schema.COL_TANGGAL - 1];
  if (isValidDateObj(rawDate)) {
    return ROMAN_MONTHS[rawDate.getMonth()];
  }
  return fallbackRoman;
}

/**
 * Computes the next NO URUT TAHUN and NO URUT BULAN:
 * - Resets BOTH NO URUT TAHUN and NO URUT BULAN to 1 when the year changes.
 * - Resets NO URUT BULAN to 1 when the month changes within the same year.
 * - Otherwise increments both by 1.
 */
function computeNextSttpNumbersFromPrev_(prevNoTahunInt, prevNoBulanInt, prevMonthRoman, prevYearInt, targetMonthRoman, targetYearInt, settings) {
  settings = settings || {};
  var startTahun = parseInt(settings.startNoTahun, 10) || 1;
  var startBulan = parseInt(settings.startNoBulan, 10) || 1;

  if (!prevNoTahunInt || prevNoTahunInt <= 0) {
    return {
      nextNoTahun: startTahun,
      nextNoBulan: startBulan
    };
  }

  var isSameYear = (!prevYearInt || !targetYearInt || prevYearInt === targetYearInt);
  if (!isSameYear) {
    return {
      nextNoTahun: 1,
      nextNoBulan: 1
    };
  }

  var nextNoTahun = prevNoTahunInt + 1;
  var isSameMonth = (prevMonthRoman && targetMonthRoman && prevMonthRoman === targetMonthRoman);
  var nextNoBulan = isSameMonth ? ((prevNoBulanInt || 0) + 1) : 1;

  return {
    nextNoTahun: nextNoTahun,
    nextNoBulan: nextNoBulan
  };
}

/**
 * Scans the bottom of STTP 2026 to compute the next NO URUT TAHUN and NO URUT BULAN
 * (automatically resetting NO URUT TAHUN to 1 on a new year and NO URUT BULAN to 1 on a new month/year).
 */
function getNextSttpSequenceInfo(targetDate, optSheet) {
  var date = isValidDateObj(targetDate) ? targetDate : new Date();
  var targetMonthRoman = ROMAN_MONTHS[date.getMonth()];
  var targetYear = date.getFullYear();

  var ss = null;
  try {
    if (typeof SpreadsheetApp !== "undefined") {
      ss = SpreadsheetApp.getActiveSpreadsheet();
    }
  } catch (e) { }
  var sheet = optSheet || (ss ? getSttpSheet(ss) : null);
  var settings = (typeof getMasterSettings === 'function') ? getMasterSettings() : {};
  var defaultTahun = parseInt(settings.startNoTahun, 10) || 1;
  var defaultBulan = parseInt(settings.startNoBulan, 10) || 1;

  if (!sheet) {
    return {
      nextNoTahun: defaultTahun,
      nextNoBulan: defaultBulan,
      lastProyek: settings.defaultProyek || "All",
      lastPic: settings.defaultPic || ""
    };
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) {
    return {
      nextNoTahun: defaultTahun,
      nextNoBulan: defaultBulan,
      lastProyek: settings.defaultProyek || "All",
      lastPic: settings.defaultPic || ""
    };
  }

  var schema = getSttpColumnSchema(sheet);
  var numRows = lastRow - STTP_START_ROW + 1;
  var allValues = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();

  for (var i = allValues.length - 1; i >= 0; i--) {
    var row = allValues[i];
    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    var rawDesc = String(row[schema.COL_DESKRIPSI - 1] || "").trim();
    var rawKode = schema.COL_KODE ? String(row[schema.COL_KODE - 1] || "").trim() : "";

    if (rawNoTahun && (rawDesc || rawKode || i > 0)) {
      var mTahun = rawNoTahun.match(/\d+/);
      if (mTahun) {
        var prevNoTahun = parseInt(mTahun[0], 10);
        var rawNoBulan = String(row[schema.COL_NO_BULAN - 1] || "").trim();
        var mBulan = rawNoBulan.match(/\d+/);
        var prevNoBulan = mBulan ? parseInt(mBulan[0], 10) : 0;
        var prevMonthRoman = resolveRowMonthRoman_(row, schema, "");
        var prevYearInt = resolveRowYear_(row, schema, targetYear);

        var seq = computeNextSttpNumbersFromPrev_(
          prevNoTahun,
          prevNoBulan,
          prevMonthRoman,
          prevYearInt,
          targetMonthRoman,
          targetYear,
          settings
        );

        return {
          nextNoTahun: seq.nextNoTahun,
          nextNoBulan: seq.nextNoBulan,
          lastProyek: String(row[schema.COL_PROYEK - 1] || settings.defaultProyek || "All").trim(),
          lastPic: settings.defaultPic || ""
        };
      }
    }
  }

  return {
    nextNoTahun: defaultTahun,
    nextNoBulan: defaultBulan,
    lastProyek: settings.defaultProyek || "All",
    lastPic: settings.defaultPic || ""
  };
}

/**
 * FAST IN-MEMORY LOOKBACK: Finds the nearest preceding active row and resolves its STTPP group anchor,
 * including the group's start row (anchorRow), row span (groupRowCount), and whether it is already collapsed.
 */
function getPreviousActiveSttpRow(sheet, currentRow, schema) {
  if (!schema) schema = getSttpColumnSchema(sheet);
  var lookback = Math.min(currentRow - STTP_START_ROW, 60);
  if (lookback <= 0) return null;

  var startR = currentRow - lookback;
  var range = sheet.getRange(startR, 1, lookback, schema.TOTAL_COLS);
  var block = range.getValues();

  for (var i = block.length - 1; i >= 0; i--) {
    var r = block[i];
    var noTahunVal = String(r[schema.COL_NO_TAHUN - 1] || "").trim();
    var itemVal = schema.COL_ITEM ? String(r[schema.COL_ITEM - 1] || "").trim() : "";
    var kodeVal = schema.COL_KODE ? String(r[schema.COL_KODE - 1] || "").trim() : "";
    var descVal = String(r[schema.COL_DESKRIPSI - 1] || "").trim();

    if (noTahunVal || itemVal || kodeVal || descVal) {
      var resolvedNoTahun = noTahunVal;
      var anchorIdx = i;
      var anchorRowData = r;

      if (!resolvedNoTahun) {
        for (var k = i - 1; k >= 0; k--) {
          var olderNoTahun = String(block[k][schema.COL_NO_TAHUN - 1] || "").trim();
          if (olderNoTahun) {
            resolvedNoTahun = olderNoTahun;
            anchorIdx = k;
            anchorRowData = block[k];
            break;
          }
        }
      }

      if (resolvedNoTahun) {
        while (anchorIdx > 0) {
          var aboveNoT = String(block[anchorIdx - 1][schema.COL_NO_TAHUN - 1] || "").trim();
          var aboveYr = resolveRowYear_(block[anchorIdx - 1], schema, 0);
          var curYr = resolveRowYear_(anchorRowData, schema, 0);
          if (aboveNoT === resolvedNoTahun && (!aboveYr || !curYr || aboveYr === curYr)) {
            anchorIdx--;
            anchorRowData = block[anchorIdx];
          } else {
            break;
          }
        }
      }

      var allItemMatches = itemVal.match(/\d+/g);
      var parsedItem = allItemMatches && allItemMatches.length > 0
        ? parseInt(allItemMatches[allItemMatches.length - 1], 10)
        : 1;

      var isAlreadyCollapsed = (itemVal.indexOf("\n") !== -1) || (descVal.indexOf("\n") !== -1);
      var anchorSheetRow = startR + anchorIdx;
      var lastGroupSheetRow = startR + i;

      return {
        row: lastGroupSheetRow,
        anchorRow: anchorSheetRow,
        groupRowCount: lastGroupSheetRow - anchorSheetRow + 1,
        isAlreadyCollapsed: isAlreadyCollapsed,
        item: parsedItem,
        noUrutTahun: resolvedNoTahun,
        rowData: r,
        anchorData: anchorRowData
      };
    }
  }
  return null;
}

/**
 * Collapses a contiguous multi-row STTPP group (groupStartRow..groupEndRow) into a single
 * multiline (\n) row at groupStartRow, optionally placing a newly started row (trailingRowData)
 * right below it at groupStartRow + 1 and clearing vacated rows in one batch write.
 */
function collapseSttpGroupRangeAndShiftTrailingRow_(sheet, groupStartRow, groupEndRow, trailingRow, trailingRowData, schema, focusCol) {
  if (!sheet || groupEndRow <= groupStartRow) return false;
  if (!schema) schema = getSttpColumnSchema(sheet);

  var totalCols = schema.TOTAL_COLS;
  var maxAffectedRow = (trailingRow && trailingRow > groupEndRow) ? trailingRow : groupEndRow;
  var totalReadRows = maxAffectedRow - groupStartRow + 1;
  var readRange = sheet.getRange(groupStartRow, 1, totalReadRows, totalCols);
  var sliceValues = readRange.getValues();

  var groupRowCount = groupEndRow - groupStartRow + 1;
  var anchorRowData = sliceValues[0];
  var combinedItems = [];
  var groupRowsSlice = sliceValues.slice(0, groupRowCount);

  for (var i = 0; i < groupRowCount; i++) {
    var rowItems = parseRowIntoMaterialItems(sliceValues[i], schema);
    for (var m = 0; m < rowItems.length; m++) {
      combinedItems.push(rowItems[m]);
    }
  }

  if (combinedItems.length === 0) return false;

  var mergedPhotoRefs = (typeof mergePhotoRefsFromRows_ === "function")
    ? mergePhotoRefsFromRows_(groupRowsSlice, schema)
    : [];

  var packedRow = packItemsIntoMultilineRowData_(anchorRowData, combinedItems, groupStartRow, schema, mergedPhotoRefs);

  // If collapsing an expanded group in the middle of the sheet (with rows below it), physically delete
  // the extra expanded rows so no blank gap rows remain and Col A stays sequential.
  var lastRowInSheet = sheet.getLastRow ? sheet.getLastRow() : groupEndRow;
  if (!trailingRowData && lastRowInSheet > groupEndRow && typeof sheet.deleteRows === "function") {
    var anchorRange = sheet.getRange(groupStartRow, 1, 1, totalCols);
    anchorRange.setValues([packedRow]);
    anchorRange.setWrap(true).setVerticalAlignment("middle");
    sheet.deleteRows(groupStartRow + 1, groupRowCount - 1);
    try {
      sheet.autoResizeRows(groupStartRow, 1);
    } catch (e) { }
    repairColASequentialNumbers(sheet, schema);
    return true;
  }

  var outMatrix = [];
  outMatrix.push(packedRow);

  var shiftedTrailingRowNum = null;
  if (trailingRowData) {
    shiftedTrailingRowNum = groupStartRow + 1;
    var rawTrailingSliceRow = sliceValues[sliceValues.length - 1];
    var shiftedCopy = new Array(totalCols);
    for (var tc = 0; tc < totalCols; tc++) {
      if (tc < trailingRowData.length) {
        shiftedCopy[tc] = trailingRowData[tc];
      } else if (rawTrailingSliceRow && tc < rawTrailingSliceRow.length) {
        shiftedCopy[tc] = rawTrailingSliceRow[tc];
      } else {
        shiftedCopy[tc] = "";
      }
    }
    shiftedCopy[schema.COL_NO - 1] = shiftedTrailingRowNum - STTP_START_ROW + 1;
    outMatrix.push(shiftedCopy);
  }

  while (outMatrix.length < totalReadRows) {
    var emptyRow = new Array(totalCols);
    clearSttpRowInMemory(emptyRow);
    outMatrix.push(emptyRow);
  }

  var writeRange = sheet.getRange(groupStartRow, 1, totalReadRows, totalCols);
  writeRange.setValues(outMatrix);
  sheet.getRange(groupStartRow, 1, 1, totalCols).setWrap(true).setVerticalAlignment("middle");
  try {
    sheet.autoResizeRows(groupStartRow, 1);
  } catch (e) { }

  if (shiftedTrailingRowNum && focusCol) {
    try {
      sheet.setActiveRange(sheet.getRange(shiftedTrailingRowNum, focusCol));
    } catch (e) { }
  }
  return true;
}

/**
 * Unpacks a collapsed multiline STTPP row at collapsedRowNum into individual 1-item-per-row rows
 * and appends trailingRowData immediately after the unpacked items as the next item of the same STTPP group.
 * Keeps existing photo links on Item 1's row (comma-separated) while leaving unpacked sub-rows' COL_FOTO empty.
 */
function expandCollapsedSttpRowAndAppendTrailingRow_(sheet, collapsedRowNum, trailingRowNum, trailingRowData, schema, focusCol) {
  if (!sheet || !collapsedRowNum || collapsedRowNum < STTP_START_ROW) return false;
  if (!schema) schema = getSttpColumnSchema(sheet);

  var totalCols = schema.TOTAL_COLS;
  var collapsedRowData = sheet.getRange(collapsedRowNum, 1, 1, totalCols).getValues()[0];
  var items = parseRowIntoMaterialItems(collapsedRowData, schema);
  if (!items || items.length <= 1) return false;

  var rowPhotos = [];
  if (typeof extractPhotoRefsFromSheetCell_ === "function") {
    rowPhotos = extractPhotoRefsFromSheetCell_(sheet, collapsedRowNum, schema.COL_FOTO);
  }
  if ((!rowPhotos || rowPhotos.length === 0) && typeof extractPhotoRefsFromRow_ === "function") {
    rowPhotos = extractPhotoRefsFromRow_(collapsedRowData, schema);
  }

  var expandedSlice = [];
  for (var i = 0; i < items.length; i++) {
    var rNum = collapsedRowNum + i;
    var singleItemRow = packItemsIntoMultilineRowData_(collapsedRowData, [items[i]], rNum, schema, i === 0 ? rowPhotos : []);
    if (schema.COL_ITEM) singleItemRow[schema.COL_ITEM - 1] = i + 1;
    expandedSlice.push(singleItemRow);
  }

  var newTrailingRowNum = collapsedRowNum + items.length;
  if (trailingRowData) {
    var trailingCopy = new Array(totalCols);
    for (var tc = 0; tc < totalCols; tc++) {
      trailingCopy[tc] = (tc < trailingRowData.length) ? trailingRowData[tc] : "";
    }
    trailingCopy[schema.COL_NO - 1] = newTrailingRowNum - STTP_START_ROW + 1;
    if (schema.COL_ITEM) {
      var rawTrItem = String(trailingCopy[schema.COL_ITEM - 1] || "").trim();
      var mTrItem = rawTrItem.match(/\d+/);
      var trItemInt = mTrItem ? parseInt(mTrItem[0], 10) : 0;
      trailingCopy[schema.COL_ITEM - 1] = (trItemInt > items.length) ? trItemInt : (items.length + 1);
    }
    trailingCopy[schema.COL_NO_TAHUN - 1] = collapsedRowData[schema.COL_NO_TAHUN - 1];
    trailingCopy[schema.COL_NO_BULAN - 1] = collapsedRowData[schema.COL_NO_BULAN - 1];
    expandedSlice.push(trailingCopy);
  }

  var currentSpan = (trailingRowNum && trailingRowNum > collapsedRowNum)
    ? (trailingRowNum - collapsedRowNum + 1)
    : 1;
  var lastRowInSheet = sheet.getLastRow ? sheet.getLastRow() : (trailingRowNum || collapsedRowNum);
  var effectiveEndRow = trailingRowNum || collapsedRowNum;

  if (lastRowInSheet > effectiveEndRow && expandedSlice.length > currentSpan && typeof sheet.insertRowsAfter === "function") {
    sheet.insertRowsAfter(effectiveEndRow, expandedSlice.length - currentSpan);
  } else if (typeof sheet.getMaxRows === "function" && typeof sheet.insertRowsAfter === "function") {
    var neededLastRow = collapsedRowNum + expandedSlice.length - 1;
    var maxR = sheet.getMaxRows();
    if (maxR < neededLastRow) {
      sheet.insertRowsAfter(maxR, neededLastRow - maxR);
    }
  }

  var writeRange = sheet.getRange(collapsedRowNum, 1, expandedSlice.length, totalCols);
  writeRange.setValues(expandedSlice);
  writeRange.setWrap(true).setVerticalAlignment("middle");
  try {
    sheet.autoResizeRows(collapsedRowNum, expandedSlice.length);
  } catch (e) { }
  repairColASequentialNumbers(sheet, schema);

  if (trailingRowData && focusCol) {
    try {
      sheet.setActiveRange(sheet.getRange(newTrailingRowNum, focusCol));
    } catch (e) { }
  }
  return true;
}

/**
 * Populates default STTPP group columns on rowData when starting a new STTPP (ITEM = 1)
 * or inheriting from an existing group anchor.
 */
function applySttpGroupMetadataInMemory(sheet, row, rowData, schema, isNewGroup, prevInfo) {
  var settings = (typeof getMasterSettings === 'function') ? getMasterSettings() : {};
  var now = new Date();
  var rowDate = rowData[schema.COL_TANGGAL - 1];
  var activeDate = isValidDateObj(rowDate) ? rowDate : now;

  var romanMonth = resolveRowMonthRoman_(rowData, schema, ROMAN_MONTHS[activeDate.getMonth()]);
  var yearNum = resolveRowYear_(rowData, schema, activeDate.getFullYear());

  if (isNewGroup) {
    var prevNoTahunInt = 0;
    var prevNoBulanInt = 0;
    var prevMonthRoman = "";
    var prevYearInt = yearNum;

    if (prevInfo && prevInfo.anchorData) {
      var mT = String(prevInfo.anchorData[schema.COL_NO_TAHUN - 1] || "").match(/\d+/);
      if (mT) prevNoTahunInt = parseInt(mT[0], 10);
      var mB = String(prevInfo.anchorData[schema.COL_NO_BULAN - 1] || "").match(/\d+/);
      if (mB) prevNoBulanInt = parseInt(mB[0], 10);
      prevMonthRoman = resolveRowMonthRoman_(prevInfo.anchorData, schema, "");
      prevYearInt = resolveRowYear_(prevInfo.anchorData, schema, yearNum);
    }

    var seq = computeNextSttpNumbersFromPrev_(
      prevNoTahunInt,
      prevNoBulanInt,
      prevMonthRoman,
      prevYearInt,
      romanMonth,
      yearNum,
      settings
    );

    if (!rowData[schema.COL_NO_TAHUN - 1]) {
      rowData[schema.COL_NO_TAHUN - 1] = String(seq.nextNoTahun).padStart(3, '0');
    } else {
      var mCurT = String(rowData[schema.COL_NO_TAHUN - 1]).match(/\d+/);
      if (mCurT) rowData[schema.COL_NO_TAHUN - 1] = String(parseInt(mCurT[0], 10)).padStart(3, '0');
    }

    if (!rowData[schema.COL_NO_BULAN - 1]) {
      rowData[schema.COL_NO_BULAN - 1] = seq.nextNoBulan;
    }

    if (!rowData[schema.COL_TANGGAL - 1]) rowData[schema.COL_TANGGAL - 1] = activeDate;
    if (!rowData[schema.COL_PEJABAT - 1]) rowData[schema.COL_PEJABAT - 1] = settings.pejabat || "REKA";
    if (!rowData[schema.COL_TYPE - 1]) rowData[schema.COL_TYPE - 1] = settings.kodeType || "GEN";
    if (!rowData[schema.COL_UNIT - 1]) rowData[schema.COL_UNIT - 1] = settings.unit || "PPO";
    if (!rowData[schema.COL_BULAN - 1]) rowData[schema.COL_BULAN - 1] = romanMonth;
    if (!rowData[schema.COL_TAHUN - 1]) rowData[schema.COL_TAHUN - 1] = yearNum;
    if (!rowData[schema.COL_PROYEK - 1]) {
      rowData[schema.COL_PROYEK - 1] = (prevInfo && prevInfo.anchorData && prevInfo.anchorData[schema.COL_PROYEK - 1])
        ? prevInfo.anchorData[schema.COL_PROYEK - 1]
        : (settings.defaultProyek || "All");
    }
    if (schema.COL_KET && !rowData[schema.COL_KET - 1]) rowData[schema.COL_KET - 1] = settings.ket || "STTP";
    if (!rowData[schema.COL_PIC - 1]) {
      rowData[schema.COL_PIC - 1] = settings.defaultPic || "";
    }
  } else if (prevInfo && prevInfo.anchorData) {
    // Inherit from the group anchor row
    var anchor = prevInfo.anchorData;
    var groupCols = [
      schema.COL_TANGGAL,
      schema.COL_NO_TAHUN,
      schema.COL_NO_BULAN,
      schema.COL_PEJABAT,
      schema.COL_TYPE,
      schema.COL_UNIT,
      schema.COL_BULAN,
      schema.COL_TAHUN,
      schema.COL_PROYEK,
      schema.COL_PIC
    ];
    if (schema.COL_KET) groupCols.push(schema.COL_KET);
    for (var g = 0; g < groupCols.length; g++) {
      var cIdx = groupCols[g] - 1;
      if (cIdx >= 0 && anchor[cIdx] !== "" && anchor[cIdx] !== null && anchor[cIdx] !== undefined) {
        if (rowData[cIdx] === "" || rowData[cIdx] === null || rowData[cIdx] === undefined) {
          var inheritedVal = anchor[cIdx];
          if (groupCols[g] === schema.COL_PIC && String(inheritedVal).indexOf("\n") !== -1) {
            inheritedVal = String(inheritedVal).split(/\r?\n/)[0].trim();
          }
          rowData[cIdx] = inheritedVal;
        }
      }
    }
  }

  rowData[schema.COL_NO - 1] = row - STTP_START_ROW + 1;
}

/**
 * FAST BATCH GROUP SYNC: Updates 1 or more columns across downstream rows sharing the same NO URUT TAHUN in 1 batch read/write.
 */
function syncDownstreamSttpColumns_(sheet, row, colValueMap, currentNoTahun, schema) {
  if (!colValueMap) return;
  var cols = Object.keys(colValueMap).map(function (k) { return parseInt(k, 10); }).filter(function (c) { return !isNaN(c) && c > 0; });
  if (cols.length === 0) return;

  if (!schema) schema = getSttpColumnSchema(sheet);
  var maxLookahead = 30;
  var maxRow = sheet.getLastRow();
  var count = Math.min(maxRow - row, maxLookahead);
  if (count <= 0) return;

  var targetNoTahun = (currentNoTahun !== undefined && currentNoTahun !== null && String(currentNoTahun).trim() !== "")
    ? String(currentNoTahun).trim()
    : String(sheet.getRange(row, schema.COL_NO_TAHUN).getValue() || "").trim();
  if (!targetNoTahun) return;

  var allCols = cols.concat([schema.COL_NO_TAHUN]);
  var minCol = Math.min.apply(null, allCols);
  var maxCol = Math.max.apply(null, allCols);
  var numColsToRead = maxCol - minCol + 1;
  var sliceRange = sheet.getRange(row + 1, minCol, count, numColsToRead);
  var dataBlock = sliceRange.getValues();
  var formulaBlock = sliceRange.getFormulas();
  var noTahunOffset = schema.COL_NO_TAHUN - minCol;

  var matchedCount = 0;
  for (var i = 0; i < count; i++) {
    var rNoTahun = dataBlock[i][noTahunOffset] ? String(dataBlock[i][noTahunOffset]).trim() : "";
    if (rNoTahun === targetNoTahun) {
      matchedCount = i + 1;
    } else if (rNoTahun !== "") {
      break;
    }
  }

  if (matchedCount <= 0) return;

  for (var r = 0; r < matchedCount; r++) {
    for (var c = 0; c < numColsToRead; c++) {
      if (formulaBlock[r][c]) {
        dataBlock[r][c] = formulaBlock[r][c];
      }
    }
    var rNoT = dataBlock[r][noTahunOffset] ? String(dataBlock[r][noTahunOffset]).trim() : "";
    if (rNoT === targetNoTahun) {
      for (var k = 0; k < cols.length; k++) {
        var colNum = cols[k];
        dataBlock[r][colNum - minCol] = colValueMap[colNum];
      }
    }
  }

  sheet.getRange(row + 1, minCol, matchedCount, numColsToRead).setValues(dataBlock.slice(0, matchedCount));
}

function syncDownstreamSttpGroupMetadata(sheet, row, col, newValue, currentNoTahun, schema) {
  var map = {};
  map[col] = newValue;
  syncDownstreamSttpColumns_(sheet, row, map, currentNoTahun, schema);
}

function clearSttpRowInMemory(rowData) {
  for (var c = 0; c < rowData.length; c++) {
    rowData[c] = "";
  }
}

/**
 * Repairs Column A ("No") across all data rows so active rows have clean sequential integers (1, 2, 3...)
 * and empty rows are blank "", eliminating any #ERROR! from locale-mismatched formulas.
 */
function repairColASequentialNumbers(sheet, optSchema) {
  try {
    if (!sheet) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) return;
      sheet = getSttpSheet(ss);
    }
    if (!sheet) return;

    var lastRow = sheet.getLastRow();
    if (lastRow < STTP_START_ROW) return;

    var schema = optSchema || getSttpColumnSchema(sheet);
    var colNo = (schema && schema.COL_NO) ? schema.COL_NO : 1;
    var numRows = lastRow - STTP_START_ROW + 1;
    var data = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();
    var colAOut = new Array(numRows);
    var needsUpdate = false;
    var seq = 0;

    for (var i = 0; i < numRows; i++) {
      var r = data[i];
      var curNo = r[colNo - 1];
      var hasRowContent = false;
      for (var c = 0; c < schema.TOTAL_COLS; c++) {
        if (c !== (colNo - 1) && r[c] !== "" && r[c] !== null && r[c] !== undefined) {
          hasRowContent = true;
          break;
        }
      }
      var expectedNo = hasRowContent ? (++seq) : "";
      colAOut[i] = [expectedNo];
      if (curNo !== expectedNo) {
        needsUpdate = true;
      }
    }

    if (needsUpdate) {
      var colARange = sheet.getRange(STTP_START_ROW, colNo, numRows, 1);
      colARange.setValues(colAOut);
      colARange.setNumberFormat("0");
    }
  } catch (e) { }
}

/**
 * Ensures column index numbers stay sequentially numbered (1 to schema.TOTAL_COLS)
 * if STTP_COLNUM_ROW is configured. Leaves rows 1-9 completely untouched if STTP_COLNUM_ROW <= 0.
 */
function repairRow3ColumnNumbers(sheet, optSchema) {
  try {
    if (!sheet) {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) return;
      sheet = getSttpSheet(ss);
    }
    if (!sheet) return;

    var colnumRow = (typeof STTP_COLNUM_ROW !== "undefined") ? STTP_COLNUM_ROW : 0;
    if (colnumRow <= 0) {
      // Column number index row is disabled; rows 1-9 are freely customizable by user
      return;
    }

    var schema = optSchema || getSttpColumnSchema(sheet);
    var maxCols = sheet.getMaxColumns ? Math.max(sheet.getMaxColumns(), schema.TOTAL_COLS) : schema.TOTAL_COLS;
    var colNums = [];
    for (var c = 1; c <= schema.TOTAL_COLS; c++) colNums.push(c);

    var needsRowWrite = true;
    var needsTrailingClear = maxCols > schema.TOTAL_COLS;
    try {
      var existingRow = sheet.getRange(colnumRow, 1, 1, maxCols).getValues();
      if (existingRow && existingRow[0] && existingRow[0].length >= schema.TOTAL_COLS) {
        var rVals = existingRow[0];
        // If row contains non-numeric strings (like "NO", "TANGGAL"), never overwrite it!
        for (var h = 0; h < schema.TOTAL_COLS; h++) {
          var valStr = String(rVals[h] || "").trim();
          if (valStr && isNaN(Number(valStr))) {
            return;
          }
        }
        needsRowWrite = false;
        for (var i = 0; i < schema.TOTAL_COLS; i++) {
          if (Number(rVals[i]) !== (i + 1) || rVals[i] === "" || rVals[i] === null) {
            needsRowWrite = true;
            break;
          }
        }
        if (maxCols > schema.TOTAL_COLS) {
          needsTrailingClear = false;
          for (var t = schema.TOTAL_COLS; t < rVals.length; t++) {
            if (rVals[t] !== "" && rVals[t] !== null && rVals[t] !== undefined) {
              needsTrailingClear = true;
              break;
            }
          }
        }
      }
    } catch (e) { }

    if (needsRowWrite) {
      sheet.getRange(colnumRow, 1, 1, schema.TOTAL_COLS).setValues([colNums]);
    }
    if (needsTrailingClear && maxCols > schema.TOTAL_COLS) {
      sheet.getRange(colnumRow, schema.TOTAL_COLS + 1, 1, maxCols - schema.TOTAL_COLS).clearContent();
    }
  } catch (e) { }
}

// ============================================
// HIGH-SPEED BATCH ON EDIT TRIGGER
// ============================================
function onEdit(e) {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) return;
  if (!e || !e.range) return;

  var sheet = e.range.getSheet();
  var sheetName = sheet.getName().trim().toLowerCase();
  if (sheetName !== STTP_SHEET_NAME_LOWER && STTP_SHEET_ALIASES.indexOf(sheetName) === -1 && sheetName.indexOf("sttp") === -1) {
    return;
  }

  var schema = getSttpColumnSchema(sheet);
  var writeCols = getWriteColsWithoutFoto_(schema);
  var startRow = e.range.getRow();
  var numRows = e.range.getNumRows();
  var startCol = e.range.getColumn();

  if (startRow + numRows - 1 < STTP_START_ROW) return;

  var effectiveStartRow = Math.max(startRow, STTP_START_ROW);
  var effectiveRowCount = (startRow + numRows) - effectiveStartRow;
  if (effectiveRowCount <= 0) return;

  // 1. MULTI-ROW BULK DELETE / EDIT HANDLER
  if (effectiveRowCount > 1) {
    var range = sheet.getRange(effectiveStartRow, 1, effectiveRowCount, writeCols);
    var allRows = range.getValues();
    var allFormulas = range.getFormulas();
    var hasModifications = false;

    for (var i = 0; i < effectiveRowCount; i++) {
      var rowData = allRows[i];
      for (var fc = 1; fc < writeCols; fc++) {
        if (allFormulas[i][fc]) rowData[fc] = allFormulas[i][fc];
      }
      var kode = schema.COL_KODE ? String(rowData[schema.COL_KODE - 1] || "").trim() : "";
      var desc = String(rowData[schema.COL_DESKRIPSI - 1] || "").trim();
      if (kode === "" && desc === "") {
        clearSttpRowInMemory(rowData);
        hasModifications = true;
      }
    }

    if (hasModifications) {
      range.setValues(allRows);
    }
    return;
  }

  // 2. SINGLE-ROW FAST IN-MEMORY HANDLER
  var row = effectiveStartRow;
  var col = startCol;
  var cellVal = (e.value !== undefined) ? e.value : e.range.getValue();
  var cellStr = (cellVal !== null && cellVal !== undefined) ? String(cellVal).trim() : "";

  var rowRange = sheet.getRange(row, 1, 1, writeCols);
  var rowData = rowRange.getValues()[0];
  var rowFormulas = rowRange.getFormulas()[0];
  for (var fIdx = 1; fIdx < writeCols; fIdx++) {
    if (rowFormulas[fIdx]) rowData[fIdx] = rowFormulas[fIdx];
  }

  var modified = false;
  var currentKode = schema.COL_KODE ? String(rowData[schema.COL_KODE - 1] || "").trim() : "";
  var currentDesc = String(rowData[schema.COL_DESKRIPSI - 1] || "").trim();
  var isMultilineRow = currentDesc.indexOf("\n") !== -1;

  // Instant row clear when primary fields are deleted on an empty/single-item row (COL_FOTO is outside writeCols)
  if (cellStr === "" && !isMultilineRow) {
    var shouldClearRow =
      ((col === schema.COL_ITEM || col === schema.COL_NO_TAHUN) && currentDesc === "" && currentKode === "") ||
      (col === schema.COL_KODE && currentDesc === "") ||
      (col === schema.COL_DESKRIPSI && currentKode === "");
    if (shouldClearRow) {
      clearSttpRowInMemory(rowData);
      rowRange.setValues([rowData]);
      return;
    }
  }

  // Case A: Editing ITEM column (Col M in 20-col schema)
  if (schema.COL_ITEM && col === schema.COL_ITEM) {
    var numMatch = cellStr ? cellStr.match(/\d+/) : null;
    var itemVal = numMatch ? parseInt(numMatch[0], 10) : NaN;
    if (!isNaN(itemVal) && itemVal > 0) {
      var prev = getPreviousActiveSttpRow(sheet, row, schema);
      if (itemVal === 1) {
        // ITEM = 1 starts a new STTPP document and advances NO URUT TAHUN & NO URUT BULAN
        rowData[schema.COL_NO_TAHUN - 1] = "";
        rowData[schema.COL_NO_BULAN - 1] = "";
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prev);
        // Automatically collapse the preceding STTPP group into 1 multiline row if it spanned multiple rows
        if (prev && prev.groupRowCount > 1 && prev.anchorRow < row) {
          collapseSttpGroupRangeAndShiftTrailingRow_(sheet, prev.anchorRow, prev.row, row, rowData, schema, schema.COL_KODE || schema.COL_DESKRIPSI);
          return;
        }
      } else {
        // ITEM > 1 continues the preceding STTPP group
        rowData[schema.COL_NO_TAHUN - 1] = (prev && prev.noUrutTahun) ? prev.noUrutTahun : "";
        if (prev && prev.anchorData) {
          rowData[schema.COL_NO_BULAN - 1] = prev.anchorData[schema.COL_NO_BULAN - 1];
        }
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, false, prev);
        if (prev && prev.isAlreadyCollapsed && prev.anchorRow < row) {
          expandCollapsedSttpRowAndAppendTrailingRow_(sheet, prev.anchorRow, row, rowData, schema, schema.COL_KODE || schema.COL_DESKRIPSI);
          return;
        }
      }
      modified = true;
    }
  }

  // Case B: Editing KODE MATERIAL column (Col N in 20-col schema)
  if (schema.COL_KODE && col === schema.COL_KODE && cellStr !== "") {
    var mat = (typeof getMaterialByKode === 'function') ? getMaterialByKode(cellStr) : null;
    if (mat) {
      rowData[schema.COL_DESKRIPSI - 1] = mat.nama;
      if (mat.satuan) rowData[schema.COL_SATUAN - 1] = mat.satuan;
    }

    var prevForKode = getPreviousActiveSttpRow(sheet, row, schema);
    var curItemRaw = rowData[schema.COL_ITEM - 1];
    var mItemK = curItemRaw ? String(curItemRaw).match(/\d+/) : null;
    var curItemNum = mItemK ? parseInt(mItemK[0], 10) : 0;

    if (!curItemNum) {
      if (prevForKode) {
        rowData[schema.COL_ITEM - 1] = prevForKode.item + 1;
        rowData[schema.COL_NO_TAHUN - 1] = prevForKode.noUrutTahun || "";
        if (prevForKode.anchorData) {
          rowData[schema.COL_NO_BULAN - 1] = prevForKode.anchorData[schema.COL_NO_BULAN - 1];
        }
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, false, prevForKode);
        if (prevForKode.isAlreadyCollapsed && prevForKode.anchorRow < row) {
          expandCollapsedSttpRowAndAppendTrailingRow_(sheet, prevForKode.anchorRow, row, rowData, schema, schema.COL_QTY);
          return;
        }
      } else {
        rowData[schema.COL_ITEM - 1] = 1;
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForKode);
      }
    } else if (curItemNum === 1) {
      applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForKode);
      if (prevForKode && prevForKode.groupRowCount > 1 && prevForKode.anchorRow < row) {
        collapseSttpGroupRangeAndShiftTrailingRow_(sheet, prevForKode.anchorRow, prevForKode.row, row, rowData, schema, schema.COL_QTY);
        return;
      }
    } else {
      rowData[schema.COL_NO_TAHUN - 1] = (prevForKode && prevForKode.noUrutTahun) ? prevForKode.noUrutTahun : "";
      if (prevForKode && prevForKode.anchorData) {
        rowData[schema.COL_NO_BULAN - 1] = prevForKode.anchorData[schema.COL_NO_BULAN - 1];
      }
      applySttpGroupMetadataInMemory(sheet, row, rowData, schema, false, prevForKode);
      if (prevForKode && prevForKode.isAlreadyCollapsed && prevForKode.anchorRow < row) {
        expandCollapsedSttpRowAndAppendTrailingRow_(sheet, prevForKode.anchorRow, row, rowData, schema, schema.COL_QTY);
        return;
      }
    }
    modified = true;
  }

  // Case C: Editing DESKRIPSI BARANG directly
  if (col === schema.COL_DESKRIPSI && cellStr !== "") {
    // If user pasted "KODE\tDeskripsi", extract kode into COL_KODE automatically!
    if (schema.COL_KODE && !currentKode && cellStr.indexOf("\n") === -1) {
      var extracted = extractInlineKodeAndDeskripsi(cellStr);
      if (extracted.kode && extracted.deskripsi) {
        rowData[schema.COL_KODE - 1] = extracted.kode;
        rowData[schema.COL_DESKRIPSI - 1] = extracted.deskripsi;
        var matLookup = (typeof getMaterialByKode === 'function') ? getMaterialByKode(extracted.kode) : null;
        if (matLookup && matLookup.satuan && !rowData[schema.COL_SATUAN - 1]) {
          rowData[schema.COL_SATUAN - 1] = matLookup.satuan;
        }
      }
    }

    var prevForDesc = getPreviousActiveSttpRow(sheet, row, schema);
    if (schema.COL_ITEM) {
      var itemRawD = rowData[schema.COL_ITEM - 1];
      var mItemD = itemRawD ? String(itemRawD).match(/\d+/) : null;
      var itemNumD = mItemD ? parseInt(mItemD[0], 10) : 0;

      if (!itemNumD) {
        if (prevForDesc) {
          rowData[schema.COL_ITEM - 1] = prevForDesc.item + 1;
          rowData[schema.COL_NO_TAHUN - 1] = prevForDesc.noUrutTahun || "";
          if (prevForDesc.anchorData) {
            rowData[schema.COL_NO_BULAN - 1] = prevForDesc.anchorData[schema.COL_NO_BULAN - 1];
          }
          applySttpGroupMetadataInMemory(sheet, row, rowData, schema, false, prevForDesc);
          if (prevForDesc.isAlreadyCollapsed && prevForDesc.anchorRow < row) {
            expandCollapsedSttpRowAndAppendTrailingRow_(sheet, prevForDesc.anchorRow, row, rowData, schema, schema.COL_QTY);
            return;
          }
        } else {
          rowData[schema.COL_ITEM - 1] = 1;
          applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForDesc);
        }
      } else if (itemNumD === 1) {
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForDesc);
        if (prevForDesc && prevForDesc.groupRowCount > 1 && prevForDesc.anchorRow < row) {
          collapseSttpGroupRangeAndShiftTrailingRow_(sheet, prevForDesc.anchorRow, prevForDesc.row, row, rowData, schema, schema.COL_QTY);
          return;
        }
      } else {
        rowData[schema.COL_NO_TAHUN - 1] = (prevForDesc && prevForDesc.noUrutTahun) ? prevForDesc.noUrutTahun : "";
        if (prevForDesc && prevForDesc.anchorData) {
          rowData[schema.COL_NO_BULAN - 1] = prevForDesc.anchorData[schema.COL_NO_BULAN - 1];
        }
        applySttpGroupMetadataInMemory(sheet, row, rowData, schema, false, prevForDesc);
        if (prevForDesc && prevForDesc.isAlreadyCollapsed && prevForDesc.anchorRow < row) {
          expandCollapsedSttpRowAndAppendTrailingRow_(sheet, prevForDesc.anchorRow, row, rowData, schema, schema.COL_QTY);
          return;
        }
      }
    } else if (!rowData[schema.COL_NO_TAHUN - 1]) {
      applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForDesc);
    }
    modified = true;
  }

  // Case D: Editing NO URUT TAHUN directly
  if (col === schema.COL_NO_TAHUN && cellStr !== "") {
    var prevForNo = getPreviousActiveSttpRow(sheet, row, schema);
    if (schema.COL_ITEM && !rowData[schema.COL_ITEM - 1]) {
      rowData[schema.COL_ITEM - 1] = 1;
    }
    applySttpGroupMetadataInMemory(sheet, row, rowData, schema, true, prevForNo);
    if (prevForNo && prevForNo.groupRowCount > 1 && prevForNo.anchorRow < row) {
      collapseSttpGroupRangeAndShiftTrailingRow_(sheet, prevForNo.anchorRow, prevForNo.row, row, rowData, schema, schema.COL_KODE || schema.COL_DESKRIPSI);
      return;
    }
    modified = true;
  }

  // Case E: Editing Group Metadata columns (PROYEK, PIC, TANGGAL, PEJABAT, UNIT, BULAN, TAHUN, KET)
  if (col === schema.COL_TANGGAL || col === schema.COL_PROYEK || col === schema.COL_PIC ||
      col === schema.COL_PEJABAT || col === schema.COL_TYPE || col === schema.COL_UNIT ||
      col === schema.COL_BULAN || col === schema.COL_TAHUN || (schema.COL_KET && col === schema.COL_KET)) {
    var oldGroupNoTahun = String(rowData[schema.COL_NO_TAHUN - 1] || "").trim();

    if (col === schema.COL_TANGGAL && isValidDateObj(rowData[schema.COL_TANGGAL - 1])) {
      var editedDate = rowData[schema.COL_TANGGAL - 1];
      rowData[schema.COL_BULAN - 1] = ROMAN_MONTHS[editedDate.getMonth()];
      rowData[schema.COL_TAHUN - 1] = editedDate.getFullYear();
      modified = true;
    }

    // If TANGGAL, BULAN, or TAHUN changed on a group anchor row, recalculate NO URUT TAHUN & NO URUT BULAN
    if (col === schema.COL_TANGGAL || col === schema.COL_BULAN || col === schema.COL_TAHUN) {
      var rawItemE = schema.COL_ITEM ? String(rowData[schema.COL_ITEM - 1] || "").trim() : "1";
      var mItemE = rawItemE.match(/\d+/);
      var itemNumE = mItemE ? parseInt(mItemE[0], 10) : 1;
      if (itemNumE === 1) {
        var prevAnchor = getPreviousActiveSttpRow(sheet, row, schema);
        if (prevAnchor && prevAnchor.anchorData) {
          var settingsE = (typeof getMasterSettings === 'function') ? getMasterSettings() : {};
          var mPrevT = String(prevAnchor.anchorData[schema.COL_NO_TAHUN - 1] || "").match(/\d+/);
          var prevTInt = mPrevT ? parseInt(mPrevT[0], 10) : 0;
          var mPrevB = String(prevAnchor.anchorData[schema.COL_NO_BULAN - 1] || "").match(/\d+/);
          var prevBInt = mPrevB ? parseInt(mPrevB[0], 10) : 0;
          var prevMRoman = resolveRowMonthRoman_(prevAnchor.anchorData, schema, "");
          var prevYInt = resolveRowYear_(prevAnchor.anchorData, schema, 0);

          var curMRoman = resolveRowMonthRoman_(rowData, schema, "");
          var curYInt = resolveRowYear_(rowData, schema, 0);

          var recalc = computeNextSttpNumbersFromPrev_(
            prevTInt,
            prevBInt,
            prevMRoman,
            prevYInt,
            curMRoman,
            curYInt,
            settingsE
          );

          var newNoTahunFormatted = String(recalc.nextNoTahun).padStart(3, '0');
          rowData[schema.COL_NO_TAHUN - 1] = newNoTahunFormatted;
          rowData[schema.COL_NO_BULAN - 1] = recalc.nextNoBulan;
          modified = true;

          if (oldGroupNoTahun) {
            var batchMap = {};
            batchMap[schema.COL_BULAN] = rowData[schema.COL_BULAN - 1];
            batchMap[schema.COL_TAHUN] = rowData[schema.COL_TAHUN - 1];
            batchMap[schema.COL_NO_BULAN] = rowData[schema.COL_NO_BULAN - 1];
            if (oldGroupNoTahun !== newNoTahunFormatted) {
              batchMap[schema.COL_NO_TAHUN] = newNoTahunFormatted;
            }
            batchMap[col] = rowFormulas[col - 1] || rowData[col - 1];
            syncDownstreamSttpColumns_(sheet, row, batchMap, oldGroupNoTahun, schema);
            oldGroupNoTahun = ""; // Already synced in batchMap
          }
        }
      }
    }

    if (oldGroupNoTahun || rowData[schema.COL_NO_TAHUN - 1]) {
      var syncVal = rowFormulas[col - 1] || rowData[col - 1];
      if (oldGroupNoTahun) {
        syncDownstreamSttpGroupMetadata(sheet, row, col, syncVal, oldGroupNoTahun, schema);
      }
    }
  }

  // Case F: Editing QTY directly -> auto-sync TOTAL on the row
  if (col === schema.COL_QTY && schema.COL_TOTAL) {
    var rawQ = String(cellStr || "").trim();
    if (rawQ) {
      var qLines = rawQ.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; });
      var sumQ = 0;
      var hasNum = false;
      for (var qi = 0; qi < qLines.length; qi++) {
        var nq = parseFloat(qLines[qi].replace(",", "."));
        if (!isNaN(nq)) {
          sumQ += nq;
          hasNum = true;
        }
      }
      if (hasNum) {
        rowData[schema.COL_TOTAL - 1] = Math.round(sumQ * 10000) / 10000;
        modified = true;
      }
    } else {
      rowData[schema.COL_TOTAL - 1] = "";
      modified = true;
    }
  }

  if (modified) {
    rowRange.setValues([rowData]);
  }
}

// ============================================
// PRINT STTPP FROM SHEET (printSttpM & printSttpBlank)
// ============================================

/**
 * Reads the selected STTPP document group from "STTP 2026" (supporting both migrated multi-row groups
 * and legacy multiline Alt+Enter cells) and opens PrintSTTPP.html.
 */
function printSttpM() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan atau telah diubah.");
    return;
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getActiveSheet();
  var ui = SpreadsheetApp.getUi();

  var sheetNameLower = sheet.getName().trim().toLowerCase();
  if (sheetNameLower !== STTP_SHEET_NAME_LOWER && STTP_SHEET_ALIASES.indexOf(sheetNameLower) === -1 && sheetNameLower.indexOf("sttp") === -1) {
    var fallbackSheet = getSttpSheet(ss);
    if (fallbackSheet) {
      sheet = fallbackSheet;
    } else {
      ui.alert('Fitur ini hanya dapat digunakan pada sheet "' + STTP_SHEET_NAME + '".');
      return;
    }
  }

  var schema = getSttpColumnSchema(sheet);
  if (!schema.COL_FOTO && typeof ensureFotoColumnExists_ === "function") {
    schema = ensureFotoColumnExists_(sheet);
  }
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) {
    ui.alert('Belum ada data STTPP pada sheet "' + sheet.getName() + '".');
    return;
  }

  var numDataRows = lastRow - STTP_START_ROW + 1;
  var allRows = sheet.getRange(STTP_START_ROW, 1, numDataRows, schema.TOTAL_COLS).getValues();

  // 1. Determine active cursor row's NO URUT TAHUN and year
  var activeRow = sheet.getActiveCell() ? sheet.getActiveCell().getRow() : STTP_START_ROW;
  var selectedNoTahun = "";
  var preferredYear = 0;
  if (activeRow >= STTP_START_ROW && activeRow <= lastRow) {
    var activeRowArr = allRows[activeRow - STTP_START_ROW];
    selectedNoTahun = activeRowArr ? String(activeRowArr[schema.COL_NO_TAHUN - 1] || "").trim() : "";
    if (selectedNoTahun) {
      preferredYear = resolveRowYear_(activeRowArr, schema, 0);
    } else {
      for (var prevIdx = activeRow - STTP_START_ROW - 1; prevIdx >= 0; prevIdx--) {
        var prevArr = allRows[prevIdx];
        var prevNo = prevArr ? String(prevArr[schema.COL_NO_TAHUN - 1] || "").trim() : "";
        if (prevNo) {
          selectedNoTahun = prevNo;
          preferredYear = resolveRowYear_(prevArr, schema, 0);
          break;
        }
      }
    }
  }

  // 2. Determine latest non-empty NO URUT TAHUN in the sheet
  var latestNoTahun = "";
  var latestYear = 0;
  for (var r = allRows.length - 1; r >= 0; r--) {
    var rNoT = String(allRows[r][schema.COL_NO_TAHUN - 1] || "").trim();
    var rDesc = String(allRows[r][schema.COL_DESKRIPSI - 1] || "").trim();
    var rKode = schema.COL_KODE ? String(allRows[r][schema.COL_KODE - 1] || "").trim() : "";
    if (rNoT && (rDesc || rKode)) {
      latestNoTahun = rNoT;
      latestYear = resolveRowYear_(allRows[r], schema, 0);
      break;
    }
  }

  var defaultChoice = selectedNoTahun || latestNoTahun;
  var promptMsg = 'Masukkan No. Urut Tahun (cth: 598) atau No. STTPP yang ingin dicetak:\n' +
    '(Kosongkan untuk mencetak STTPP terpilih / terbaru' + (defaultChoice ? ': "' + defaultChoice + '"' : '') + ')';

  var response = ui.prompt('🖨️ Cetak Dokumen STTPP', promptMsg, ui.ButtonSet.OK_CANCEL);
  if (response.getSelectedButton() !== ui.Button.OK) {
    return;
  }

  var inputStr = response.getResponseText().trim();
  var targetQuery = inputStr !== "" ? inputStr : defaultChoice;

  if (!targetQuery) {
    ui.alert('Tidak ada nomor STTPP yang tersedia untuk dicetak.');
    return;
  }

  var payload = buildSttpPrintPayloadFromRows_(allRows, schema, targetQuery, preferredYear || latestYear, sheet);
  if (!payload || payload.materialList.length === 0) {
    ui.alert('Tidak ditemukan item barang untuk STTPP: "' + targetQuery + '".');
    return;
  }

  openPrintView(payload.data);
}

/**
 * Collects all rows matching targetQuery (by No Urut Tahun like "598", "598.04", or full "598.04/REKA/STTP/PPO/XI/2026")
 * and constructs the PrintSTTPP template data payload.
 * When multiple years share the same NO URUT TAHUN (e.g. 001 in 2026 and 2027), prefers `preferredYear` or the latest matching year.
 */
function buildSttpPrintPayloadFromRows_(allRows, schema, targetQuery, preferredYear, optSheet) {
  var qClean = String(targetQuery || "").trim().toLowerCase();
  // Extract leading number if user typed "598", "004", or "598.04/REKA/..."
  var leadMatch = qClean.match(/^0*(\d+)/);
  var targetInt = leadMatch ? parseInt(leadMatch[1], 10) : NaN;

  var matchedGroups = [];
  var currentMatchedGroup = null;
  var lastKnownDate = null;
  var activeGroupNoTahun = "";
  var activeGroupMeta = null;
  var activeGroupYear = 0;
  var activeGroupSttppCandidate = "";
  var activeGroupInt = NaN;
  var isActiveGroupMatch = false;

  for (var i = 0; i < allRows.length; i++) {
    var row = allRows[i];
    if (isValidDateObj(row[schema.COL_TANGGAL - 1])) {
      lastKnownDate = row[schema.COL_TANGGAL - 1];
    }

    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    if (rawNoTahun) {
      activeGroupNoTahun = rawNoTahun;
      activeGroupYear = resolveRowYear_(row, schema, new Date().getFullYear());
      activeGroupMeta = {
        tanggalRaw: row[schema.COL_TANGGAL - 1] || lastKnownDate,
        noUrutTahun: rawNoTahun,
        noUrutBulan: row[schema.COL_NO_BULAN - 1],
        kodePejabat: row[schema.COL_PEJABAT - 1],
        kodeType: row[schema.COL_TYPE - 1],
        unit: row[schema.COL_UNIT - 1],
        bulan: row[schema.COL_BULAN - 1],
        tahun: row[schema.COL_TAHUN - 1] || activeGroupYear,
        proyek: row[schema.COL_PROYEK - 1],
        ket: schema.COL_KET ? row[schema.COL_KET - 1] : "STTP",
        pic: row[schema.COL_PIC - 1]
      };
      activeGroupSttppCandidate = formatSttppNumber(activeGroupMeta).toLowerCase();
      var rMatch = activeGroupNoTahun.match(/^0*(\d+)$/);
      activeGroupInt = rMatch ? parseInt(rMatch[1], 10) : NaN;
      isActiveGroupMatch = (activeGroupNoTahun.toLowerCase() === qClean) ||
                           (!isNaN(targetInt) && !isNaN(activeGroupInt) && targetInt === activeGroupInt && qClean.indexOf("/") === -1) ||
                           (activeGroupSttppCandidate === qClean) ||
                           (qClean.length >= 4 && activeGroupSttppCandidate.indexOf(qClean) === 0);

      if (isActiveGroupMatch) {
        if (!currentMatchedGroup || currentMatchedGroup.noUrutTahun !== rawNoTahun || currentMatchedGroup.year !== activeGroupYear) {
          currentMatchedGroup = {
            noUrutTahun: rawNoTahun,
            year: activeGroupYear,
            headerMeta: activeGroupMeta,
            materialList: [],
            matchedSheetRows: [],
            matchedRowsData: []
          };
          matchedGroups.push(currentMatchedGroup);
        }
      } else {
        currentMatchedGroup = null;
      }
    }

    if (!activeGroupNoTahun || !isActiveGroupMatch || !currentMatchedGroup) continue;

    var rowItems = parseRowIntoMaterialItems(row, schema);
    if (rowItems.length > 0) {
      currentMatchedGroup.matchedSheetRows.push(STTP_START_ROW + i);
      currentMatchedGroup.matchedRowsData.push(row);
      for (var m = 0; m < rowItems.length; m++) {
        currentMatchedGroup.materialList.push(rowItems[m]);
      }
    }
  }

  var validGroups = matchedGroups.filter(function (g) { return g.materialList.length > 0; });
  if (validGroups.length === 0) {
    return null;
  }

  var chosenGroup = validGroups[validGroups.length - 1];
  var prefYrInt = parseInt(preferredYear, 10);
  if (!isNaN(prefYrInt) && prefYrInt > 0) {
    for (var gi = validGroups.length - 1; gi >= 0; gi--) {
      if (validGroups[gi].year === prefYrInt) {
        chosenGroup = validGroups[gi];
        break;
      }
    }
  }

  var headerMeta = chosenGroup.headerMeta;
  var materialList = chosenGroup.materialList;
  var matchedSheetRows = chosenGroup.matchedSheetRows;
  var matchedRowsData = chosenGroup.matchedRowsData;

  var noSttppStr = formatSttppNumber(headerMeta);
  var tanggalIndoStr = formatTanggalIndonesia(headerMeta.tanggalRaw, headerMeta.bulan, headerMeta.tahun);
  var proyekStr = headerMeta.proyek !== null && headerMeta.proyek !== undefined && String(headerMeta.proyek).trim() !== ""
    ? String(headerMeta.proyek).trim()
    : "All";

  // Attempt to auto-resolve No. SJN from Log Kedatangan only when at least one material has a Kode
  var resolvedSjn = "";
  try {
    var hasAnyKode = false;
    for (var mk = 0; mk < materialList.length; mk++) {
      if (materialList[mk].kode && String(materialList[mk].kode).trim()) {
        hasAnyKode = true;
        break;
      }
    }
    if (hasAnyKode && typeof getAllLogKedatanganRows === 'function') {
      var logRows = getAllLogKedatanganRows();
      if (logRows && logRows.length > 0) {
        for (var k = 0; k < materialList.length; k++) {
          var itemKode = materialList[k].kode ? materialList[k].kode.toUpperCase() : "";
          if (!itemKode) continue;
          for (var l = logRows.length - 1; l >= 0; l--) {
            if (String(logRows[l].komat || "").trim().toUpperCase() === itemKode && logRows[l].nomerSjn) {
              resolvedSjn = logRows[l].nomerSjn;
              break;
            }
          }
          if (resolvedSjn) break;
        }
      }
    }
  } catch (e) { }

  var resolvedSheet = optSheet;
  if (!resolvedSheet && typeof SpreadsheetApp !== "undefined") {
    try {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      if (ss) resolvedSheet = getSttpSheet(ss);
    } catch (e) { }
  }

  var allPhotoRefs = (typeof mergePhotoRefsFromRows_ === 'function')
    ? mergePhotoRefsFromRows_(matchedRowsData, schema, resolvedSheet, matchedSheetRows)
    : [];
  var resolvedPhotos = (typeof resolvePhotosForPrint_ === 'function')
    ? resolvePhotosForPrint_(allPhotoRefs, 10)
    : [];
  var uploadToken = (typeof getOrCreatePhotoToken_ === 'function')
    ? getOrCreatePhotoToken_()
    : "";
  var resolvedYear = resolveRowYear_(matchedRowsData[0], schema, new Date().getFullYear());

  var totalPage = Math.max(1, Math.ceil(materialList.length / PAGE_SIZE));
  var today = Utilities.formatDate(new Date(), getCachedScriptTimeZone(), "dd/MM/yyyy");

  var data = {
    isBlank: false,
    logo: getLogoSafe(),
    tanggalCetak: today,
    totalPage: totalPage,
    pageSize: PAGE_SIZE,
    photos: resolvedPhotos,
    photoTotal: allPhotoRefs.length,
    photoTarget: {
      noUrutTahun: String(headerMeta.noUrutTahun || "").trim(),
      tahun: resolvedYear,
      label: noSttppStr
    },
    uploadToken: uploadToken,
    header: {
      noSttpp: noSttppStr,
      tanggal: tanggalIndoStr,
      noSjn: resolvedSjn,
      noKontrak: "",
      proyek: proyekStr,
      pic: String(headerMeta.pic || "").trim()
    },
    groups: [
      {
        noSttpp: noSttppStr,
        tanggal: tanggalIndoStr,
        noSjn: resolvedSjn,
        noKontrak: "",
        proyek: proyekStr,
        batches: [
          {
            totalBatch: 1,
            batchNo: 1,
            material: materialList
          }
        ]
      }
    ]
  };

  return { data: data, materialList: materialList, matchedSheetRows: matchedSheetRows };
}

/**
 * Opens a print-ready dialog for an empty 1-page STTPP blank sheet (15 rows).
 */
function printSttpBlank() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan atau telah diubah.");
    return;
  }

  var BLANK_ROW_COUNT = 15;
  var materialList = [];
  for (var i = 0; i < BLANK_ROW_COUNT; i++) {
    materialList.push({
      kode: "",
      deskripsiSpesifikasi: "",
      qty: "",
      satuan: "",
      keterangan: ""
    });
  }

  var data = {
    isBlank: true,
    logo: getLogoSafe(),
    tanggalCetak: "",
    totalPage: 1,
    pageSize: BLANK_ROW_COUNT,
    photos: [],
    photoTotal: 0,
    photoTarget: null,
    uploadToken: "",
    header: {
      noSttpp: "",
      tanggal: "",
      noSjn: "",
      noKontrak: "",
      proyek: ""
    },
    groups: [
      {
        noSttpp: "",
        tanggal: "",
        noSjn: "",
        noKontrak: "",
        proyek: "",
        batches: [
          {
            totalBatch: 1,
            batchNo: 1,
            material: materialList
          }
        ]
      }
    ]
  };

  openPrintView(data);
}

// ============================================
// SUBMIT STTPP FORM DIALOG -> APPEND TO SHEET & PRINT
// ============================================
function submitSttpForm(formData) {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    throw new Error("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
  }
  if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) {
    throw new Error("Daftar material STTPP tidak boleh kosong.");
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) {
    throw new Error('Sheet "' + STTP_SHEET_NAME + '" tidak ditemukan.');
  }

  // Ensure the 21-column hybrid schema (with ITEM, KODE MATERIAL & FOTO DOKUMENTASI) exists
  var schema = (typeof ensureFotoColumnExists_ === 'function')
    ? ensureFotoColumnExists_(sheet)
    : ensureHybridColumnsExist(sheet);

  var now = new Date();
  var seqInfo = getNextSttpSequenceInfo(now);
  var settings = (typeof getMasterSettings === 'function') ? getMasterSettings() : {};

  var customNoSttpp = String(formData.noSttpp || "").trim();
  var customPrefixMatch = customNoSttpp.match(/^0*(\d+)\.0*(\d+)\//);
  var rawTahunInput = customPrefixMatch ? customPrefixMatch[1] : String(formData.noUrutTahun || seqInfo.nextNoTahun);
  var rawBulanInput = customPrefixMatch ? customPrefixMatch[2] : String(formData.noUrutBulan || seqInfo.nextNoBulan);

  var noTahunFormatted = String(rawTahunInput).replace(/\D/g, "");
  noTahunFormatted = String(parseInt(noTahunFormatted || seqInfo.nextNoTahun, 10)).padStart(3, '0');
  var noBulanInt = parseInt(rawBulanInput, 10) || 1;
  var kodePejabat = String(formData.kodePejabat || settings.pejabat || "REKA").trim();
  var kodeType = String(formData.kodeType || settings.kodeType || "GEN").trim();
  var unit = String(formData.unit || settings.unit || "PPO").trim();
  var bulanRoman = String(formData.bulan || ROMAN_MONTHS[now.getMonth()]).trim();
  var tahunNum = parseInt(formData.tahun, 10) || now.getFullYear();
  var proyek = String(formData.proyek || "All").trim();
  var ket = String(formData.ket || settings.ket || "STTP").trim();
  var pic = String(formData.pic || settings.defaultPic || "").trim();
  var noSjn = String(formData.noSjn || "").trim();
  var noKontrak = String(formData.noKontrak || "").trim();

  // Collapse any uncollapsed multi-row STTPP group at the bottom of the sheet first
  var lastRowBeforeSubmit = sheet.getLastRow();
  if (lastRowBeforeSubmit >= STTP_START_ROW) {
    var prevBottom = getPreviousActiveSttpRow(sheet, lastRowBeforeSubmit + 1, schema);
    if (prevBottom && prevBottom.groupRowCount > 1) {
      collapseSttpGroupRangeAndShiftTrailingRow_(sheet, prevBottom.anchorRow, prevBottom.row, null, null, schema, null);
    }
  }

  // Find the first empty data row at the bottom of the sheet
  var lastPopulated = findLastPopulatedSttpRow_(sheet, schema);
  var targetStartRow = lastPopulated > 0 ? (lastPopulated + 1) : STTP_START_ROW;

  var materialList = [];
  for (var idx = 0; idx < formData.items.length; idx++) {
    var itm = formData.items[idx];
    materialList.push({
      kode: String(itm.kode || "").trim(),
      deskripsiSpesifikasi: String(itm.deskripsiSpesifikasi || itm.nama || "").trim(),
      qty: itm.qty || 1,
      satuan: String(itm.satuan || "Pcs").trim(),
      keterangan: String(itm.keterangan || "").trim()
    });
  }

  // Build anchor header row data and pack all items into 1 single multiline (\n) row
  var anchorArr = new Array(schema.TOTAL_COLS);
  for (var c = 0; c < schema.TOTAL_COLS; c++) anchorArr[c] = "";
  anchorArr[schema.COL_TANGGAL - 1] = now;
  anchorArr[schema.COL_NO_TAHUN - 1] = noTahunFormatted;
  anchorArr[schema.COL_NO_BULAN - 1] = noBulanInt;
  anchorArr[schema.COL_PEJABAT - 1] = kodePejabat;
  anchorArr[schema.COL_TYPE - 1] = kodeType;
  anchorArr[schema.COL_UNIT - 1] = unit;
  anchorArr[schema.COL_BULAN - 1] = bulanRoman;
  anchorArr[schema.COL_TAHUN - 1] = tahunNum;
  anchorArr[schema.COL_PROYEK - 1] = proyek;
  if (schema.COL_KET) anchorArr[schema.COL_KET - 1] = ket;
  anchorArr[schema.COL_PIC - 1] = pic;

  var writeCols = getWriteColsWithoutFoto_(schema);
  var packedRow = packItemsIntoMultilineRowData_(anchorArr, materialList, targetStartRow, schema).slice(0, writeCols);
  var writeRange = sheet.getRange(targetStartRow, 1, 1, writeCols);
  writeRange.setValues([packedRow]);
  writeRange.setWrap(true).setVerticalAlignment("middle");
  try {
    sheet.autoResizeRows(targetStartRow, 1);
  } catch (e) { }

  var noSttppStr = formData.noSttpp || formatSttppNumber({
    noUrutTahun: noTahunFormatted,
    noUrutBulan: noBulanInt,
    kodePejabat: kodePejabat,
    kodeType: kodeType,
    unit: unit,
    bulan: bulanRoman,
    tahun: tahunNum,
    ket: ket
  });

  var tanggalIndoStr = formatTanggalIndonesia(now, bulanRoman, tahunNum);
  var totalPage = Math.max(1, Math.ceil(materialList.length / PAGE_SIZE));
  var todayStr = Utilities.formatDate(now, getCachedScriptTimeZone(), "dd/MM/yyyy");
  var uploadToken = (typeof getOrCreatePhotoToken_ === 'function') ? getOrCreatePhotoToken_() : "";

  return {
    isBlank: false,
    logo: getLogoSafe(),
    tanggalCetak: todayStr,
    totalPage: totalPage,
    pageSize: PAGE_SIZE,
    photos: [],
    photoTotal: 0,
    photoTarget: {
      noUrutTahun: noTahunFormatted,
      tahun: tahunNum,
      label: noSttppStr
    },
    uploadToken: uploadToken,
    header: {
      noSttpp: noSttppStr,
      tanggal: tanggalIndoStr,
      noSjn: noSjn,
      noKontrak: noKontrak,
      proyek: proyek,
      pic: pic
    },
    groups: [
      {
        noSttpp: noSttppStr,
        tanggal: tanggalIndoStr,
        noSjn: noSjn,
        noKontrak: noKontrak,
        proyek: proyek,
        batches: [
          {
            totalBatch: 1,
            batchNo: 1,
            material: materialList
          }
        ]
      }
    ]
  };
}

// ============================================
// QUICK NAVIGATION & CLEANUP HELPERS
// ============================================

/**
 * Returns the 1-indexed sheet row of the last populated STTPP data row, or 0 if no data rows exist.
 */
function findLastPopulatedSttpRow_(sheet, schema) {
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) return 0;

  var numRows = lastRow - STTP_START_ROW + 1;
  var values = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    var rNoT = String(values[i][schema.COL_NO_TAHUN - 1] || "").trim();
    var rKode = schema.COL_KODE ? String(values[i][schema.COL_KODE - 1] || "").trim() : "";
    var rDesc = String(values[i][schema.COL_DESKRIPSI - 1] || "").trim();
    if (rNoT || rKode || rDesc) {
      return STTP_START_ROW + i;
    }
  }
  return 0;
}

function navigateToSttpBottomRow_(offsetAfterLast, toastMessage, toastTitle) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss) || ss.getActiveSheet();
  var schema = (typeof ensureFotoColumnExists_ === "function")
    ? ensureFotoColumnExists_(sheet)
    : getSttpColumnSchema(sheet);
  repairColASequentialNumbers(sheet, schema);

  var lastPopulated = findLastPopulatedSttpRow_(sheet, schema);
  var targetRow = lastPopulated > 0 ? (lastPopulated + offsetAfterLast) : STTP_START_ROW;

  var focusCol = schema.COL_ITEM || schema.COL_DESKRIPSI;
  var targetCell = sheet.getRange(targetRow, focusCol);
  sheet.setActiveRange(targetCell);
  ss.toast(toastMessage + targetRow, toastTitle, 3);
}

function goToLatestRow() {
  navigateToSttpBottomRow_(0, "Berada di baris data terakhir: Baris ", "Navigasi Cepat");
}

function goToNextEmptyRow() {
  navigateToSttpBottomRow_(1, "Siap input data baru di Baris ", "Input Baru");
}

function cleanOrphanedRows() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) return;

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) return;

  var schema = (typeof ensureFotoColumnExists_ === "function")
    ? ensureFotoColumnExists_(sheet)
    : getSttpColumnSchema(sheet);
  repairColASequentialNumbers(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) return;

  var numRows = lastRow - STTP_START_ROW + 1;
  var range = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS);
  var allRows = range.getValues();
  var allFormulas = range.getFormulas();

  for (var fr = 0; fr < allRows.length; fr++) {
    for (var fc = 0; fc < schema.TOTAL_COLS; fc++) {
      if (allFormulas[fr][fc]) {
        allRows[fr][fc] = allFormulas[fr][fc];
      }
    }
  }

  var retainedRows = [];
  var cleanedCount = 0;

  for (var i = 0; i < allRows.length; i++) {
    var rowData = allRows[i];
    var kode = schema.COL_KODE ? String(rowData[schema.COL_KODE - 1] || "").trim() : "";
    var desc = String(rowData[schema.COL_DESKRIPSI - 1] || "").trim();
    var noTahun = String(rowData[schema.COL_NO_TAHUN - 1] || "").trim();

    if (kode === "" && desc === "" && noTahun === "") {
      continue;
    }
    if (kode === "" && desc === "") {
      cleanedCount++;
      continue;
    }
    retainedRows.push(rowData);
  }

  var writeBack = [];
  for (var r = 0; r < retainedRows.length; r++) {
    retainedRows[r][schema.COL_NO - 1] = r + 1;
    writeBack.push(retainedRows[r]);
  }
  while (writeBack.length < allRows.length) {
    var emptyRow = new Array(schema.TOTAL_COLS);
    for (var col = 0; col < schema.TOTAL_COLS; col++) emptyRow[col] = "";
    writeBack.push(emptyRow);
  }

  range.setValues(writeBack);

  var msg = "Pembersihan Selesai: " + cleanedCount + " baris tanpa deskripsi/material telah dibersihkan.";
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
  return { success: true, cleanedCount: cleanedCount, message: msg };
}
