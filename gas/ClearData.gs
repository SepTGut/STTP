// ============================================
// STANDALONE ADMIN DATA CLEAR FUNCTIONS (ClearData.gs)
// ============================================
// IMPORTANT:
// - These functions are intentionally NOT attached to any Spreadsheet menu or HTML button.
// - They can ONLY be executed manually from inside the Google Apps Script Editor
//   by selecting the function name in the top toolbar dropdown and clicking "Run".
// ============================================

/**
 * 1. CLEAR ALL STTPP ROWS (Keeps Header Rows 1–3 intact)
 * Clears all data rows starting from Row 4 downward on "STTP 2026".
 * Run this directly from the Apps Script Editor toolbar when you want to reset the sheet data.
 */
function clearAllSttpData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = (typeof getSttpSheet === 'function') ? getSttpSheet(ss) : ss.getSheetByName("STTP 2026");
  if (!sheet) {
    throw new Error('Sheet "STTP 2026" tidak ditemukan.');
  }

  var startRow = (typeof STTP_START_ROW !== "undefined") ? STTP_START_ROW : 10;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getMaxColumns();

  if (lastRow < startRow) {
    Logger.log("Sheet STTP 2026 sudah kosong (tidak ada data di bawah Baris " + (startRow - 1) + ").");
    return { clearedRows: 0 };
  }

  var numRows = lastRow - startRow + 1;
  var dataRange = sheet.getRange(startRow, 1, numRows, lastCol);
  dataRange.clearContent();
  dataRange.clearNote();

  SpreadsheetApp.flush();
  Logger.log("✓ Berhasil menghapus " + numRows + " baris data pada sheet '" + sheet.getName() + "' (Baris " + startRow + " s/d " + lastRow + ").");
  return { clearedRows: numRows };
}

/**
 * 2. CLEAR ALL PHOTO LINKS IN COLUMN U + MOVE DRIVE PHOTOS TO TRASH
 * Clears all photo links in Column U ("FOTO DOKUMENTASI") of "STTP 2026"
 * and moves uploaded photo files inside the "Foto_STTPP" Google Drive folder to Trash.
 */
function clearAllSttpPhotosOnly() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = (typeof getSttpSheet === 'function') ? getSttpSheet(ss) : ss.getSheetByName("STTP 2026");
  if (!sheet) {
    throw new Error('Sheet "STTP 2026" tidak ditemukan.');
  }

  var startRow = (typeof STTP_START_ROW !== "undefined") ? STTP_START_ROW : 10;
  var lastRow = sheet.getLastRow();
  var schema = (typeof getSttpColumnSchema === 'function') ? getSttpColumnSchema(sheet) : null;
  var fotoCol = (schema && schema.COL_FOTO) ? schema.COL_FOTO : (sheet.getMaxColumns() >= 21 ? 21 : 20);
  var clearedCells = 0;

  if (lastRow >= startRow && sheet.getMaxColumns() >= fotoCol) {
    var numRows = lastRow - startRow + 1;
    sheet.getRange(startRow, fotoCol, numRows, 1).clearContent();
    clearedCells = numRows;
  }

  var trashedFiles = 0;
  try {
    var folders = DriveApp.getFoldersByName("Foto_STTPP");
    while (folders.hasNext()) {
      var rootFolder = folders.next();
      var rootFiles = rootFolder.getFiles();
      while (rootFiles.hasNext()) {
        rootFiles.next().setTrashed(true);
        trashedFiles++;
      }
      var subFolders = rootFolder.getFolders();
      while (subFolders.hasNext()) {
        var yrFolder = subFolders.next();
        var yrFiles = yrFolder.getFiles();
        while (yrFiles.hasNext()) {
          yrFiles.next().setTrashed(true);
          trashedFiles++;
        }
      }
    }
  } catch (e) {
    Logger.log("Drive trash note: " + e.message);
  }

  SpreadsheetApp.flush();
  Logger.log("✓ Berhasil membersihkan Kolom U (" + clearedCells + " baris) dan memindahkan " + trashedFiles + " file foto di Drive ke Sampah (Trash).");
  return { clearedCells: clearedCells, trashedFiles: trashedFiles };
}

/**
 * 3. CLEAR BOTH STTPP SHEET DATA AND DRIVE PHOTOS
 * Runs both clearAllSttpData() and clearAllSttpPhotosOnly().
 */
function clearAllSttpDataAndDrivePhotos() {
  var photoRes = clearAllSttpPhotosOnly();
  var dataRes = clearAllSttpData();
  Logger.log("✓ Reset penuh selesai: " + dataRes.clearedRows + " baris data STTPP & " + photoRes.trashedFiles + " file foto Drive dibersihkan.");
  return {
    clearedRows: dataRes.clearedRows,
    trashedFiles: photoRes.trashedFiles
  };
}

