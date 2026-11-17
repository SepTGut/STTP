// ============================================
// FORMAT STANDARDIZATION, MIGRATION & MULTILINE SPLITTER (FixFormat.gs)
// ============================================
// Uses NO URUT TAHUN as the PRIMARY ANCHOR to:
// 1. Insert ITEM (Col M) & KODE MATERIAL (Col N) before DESKRIPSI BARANG
// 2. Unpack legacy multiline (Alt+Enter / \n) cells into clean 1-item-per-row records
// 3. Extract inline Material Codes ("22B58...\tDeskripsi") into KODE MATERIAL column
// 4. Repair sequential ITEM numbering (1, 2, 3... per NO URUT TAHUN group)
// 5. Fix 3-digit NO URUT TAHUN, typo years (202 -> 2026), and SATUAN casing
// 6. Apply Roboto 10pt typography, Middle/Center/Left alignment, and borders
// ============================================

/**
 * 1-Click Migration & Multiline Splitter:
 * Ensures ITEM & KODE MATERIAL columns exist, unpacks all Alt+Enter (\n) multiline rows
 * into individual item rows (1, 2, 3...), extracts inline Kode Material, and formats the sheet.
 */
function migrateAndSplitMultilineSttp() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    Logger.log("Sistem dinonaktifkan: Modul About.gs tidak valid atau telah diubah.");
    return;
  }

  var ui = null;
  try {
    ui = SpreadsheetApp.getUi();
  } catch (e) { }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) {
    if (ui) ui.alert("Error", "Sheet '" + STTP_SHEET_NAME + "' tidak ditemukan.", ui.ButtonSet.OK);
    return;
  }

  if (ui) {
    var resp = ui.alert(
      "Konfirmasi Migrasi Kolom & Pecah Baris Multiline",
      "Tindakan ini akan:\n" +
      "1. Menambahkan kolom 'ITEM' (Kolom M) dan 'KODE MATERIAL' (Kolom N) sebelum 'DESKRIPSI BARANG' (jika belum ada)\n" +
      "2. Memecah sel yang berisi banyak barang (Alt+Enter / multiline) menjadi 1 baris per barang (Item 1, 2, 3...)\n" +
      "3. Memisahkan Kode Material (Komat) yang menyatu di dalam Deskripsi ke kolom 'KODE MATERIAL'\n" +
      "4. Menstandardisasi format nomor, tahun, satuan, alignment, dan garis tabel.\n\n" +
      "Lanjutkan proses migrasi?",
      ui.ButtonSet.YES_NO
    );
    if (resp !== ui.Button.YES) return;
  }

  if (ui) ss.toast("Memigrasikan kolom & memecah baris multiline STTPP...", "Migrasi STTPP", 6);

  var schema = (typeof ensureFotoColumnExists_ === "function")
    ? ensureFotoColumnExists_(sheet)
    : ensureHybridColumnsExist(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) {
    if (ui) ss.toast("Tidak ada baris data untuk dimigrasikan.", "Migrasi STTPP", 3);
    return;
  }

  var numRows = lastRow - STTP_START_ROW + 1;
  var rawValues = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();

  var splitResult = splitMultilineSttpRowsInMemory_(rawValues, schema);
  var expandedRows = splitResult.expandedRows;
  var splitDocsCount = splitResult.splitDocsCount;
  var extractedKodeCount = splitResult.extractedKodeCount;

  // Standardize sequential anchor & numbering across expandedRows in RAM
  standardizeSttpRowsInMemory_(expandedRows, schema);

  // Ensure sheet has enough rows to accommodate expandedRows
  var requiredTotalSheetRows = STTP_START_ROW + expandedRows.length + 20;
  if (sheet.getMaxRows() < requiredTotalSheetRows) {
    sheet.insertRowsAfter(sheet.getMaxRows(), requiredTotalSheetRows - sheet.getMaxRows());
  }

  // Clear existing data range and write expanded rows in 1 batch
  var totalCols = schema.TOTAL_COLS;
  var clearCount = Math.max(numRows, expandedRows.length);
  var writeMatrix = [];
  for (var wr = 0; wr < expandedRows.length; wr++) {
    writeMatrix.push(expandedRows[wr].slice(0, totalCols));
  }
  while (writeMatrix.length < clearCount) {
    var emptyRow = new Array(totalCols);
    for (var ec = 0; ec < totalCols; ec++) emptyRow[ec] = "";
    writeMatrix.push(emptyRow);
  }

  var targetRange = sheet.getRange(STTP_START_ROW, 1, writeMatrix.length, totalCols);
  targetRange.setValues(writeMatrix);

  applySttpVisualFormatting_(sheet, expandedRows.length, schema);
  SpreadsheetApp.flush();

  var msg = "✓ Migrasi & Pemecahan Multiline Selesai!\n" +
    "- Total baris item STTPP: " + expandedRows.length + " baris.\n" +
    "- Dokumen multiline yang dipecah: " + splitDocsCount + " dokumen.\n" +
    "- Kode Material (Komat) yang diekstrak otomatis: " + extractedKodeCount + " item.";

  Logger.log(msg);
  if (ui) {
    ui.alert("Migrasi & Split Selesai", msg, ui.ButtonSet.OK);
  }
  return {
    success: true,
    totalItemRows: expandedRows.length,
    splitDocsCount: splitDocsCount,
    extractedKodeCount: extractedKodeCount
  };
}

/**
 * Main manual & automatic entrypoint: Normalizes, collapses multi-row STTPP groups into
 * 1 single multiline (\n) row per STTPP, extracts inline Kode Material into COL_KODE,
 * populates aligned ITEM (1\n2\n3...), and formats the STTP 2026 sheet.
 * Accessible from: ⚡ Menu STTPP > 🛠️ Pemeliharaan & Format > 📐 Perbaiki & Gabungkan Format Multiline (Fix Format)
 */
function fixFormat() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    Logger.log("Sistem dinonaktifkan: Modul About.gs tidak valid atau telah diubah.");
    return;
  }

  var ui = null;
  try {
    ui = SpreadsheetApp.getUi();
  } catch (e) { }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) {
    if (ui) ui.alert("Error", "Sheet '" + STTP_SHEET_NAME + "' tidak ditemukan.", ui.ButtonSet.OK);
    return;
  }

  var schema = (typeof ensureFotoColumnExists_ === "function")
    ? ensureFotoColumnExists_(sheet)
    : ensureHybridColumnsExist(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) {
    if (ui) ss.toast("Tidak ada baris data untuk diperbaiki.", "Fix Format", 3);
    return;
  }

  var numRows = lastRow - STTP_START_ROW + 1;
  if (ui) {
    var response = ui.alert(
      "Konfirmasi Perbaikan & Penggabungan Multiline STTPP",
      "Apakah Anda ingin menstandardisasi " + numRows + " baris data di sheet '" + sheet.getName() + "'?\n\n" +
      "Tindakan ini akan:\n" +
      "1. Menambahkan kolom 'ITEM' & 'KODE MATERIAL' (jika belum ada)\n" +
      "2. Menggabungkan (collapse) grup STTPP multi-baris menjadi 1 baris multiline (\\n) per STTPP:\n" +
      "   - Kolom Header (NO s/d PIC) tetap 1 nilai tunggal\n" +
      "   - Kolom Item (ITEM, KODE MATERIAL, DESKRIPSI, QTY, SATUAN, KETERANGAN) sejajar per baris (\\n)\n" +
      "3. Memisahkan Kode Material (Komat) dari awal Deskripsi ke kolom KODE MATERIAL\n" +
      "4. Memperbaiki format 3-digit NO URUT TAHUN (001..999) & tahun salah ketik (202 -> 2026).",
      ui.ButtonSet.YES_NO
    );
    if (response !== ui.Button.YES) return;
  }

  if (ui) ss.toast("Menggabungkan & menstandardisasi baris STTPP...", "Fix Format", 5);

  var totalCols = schema.TOTAL_COLS;
  var fullRange = sheet.getRange(STTP_START_ROW, 1, numRows, totalCols);
  var rawValues = fullRange.getValues();

  var stats = collapseAndStandardizeSttpRowsInMemory_(rawValues, schema);
  var collapsedRows = stats.collapsedRows;

  var writeMatrix = [];
  for (var cr = 0; cr < collapsedRows.length; cr++) {
    writeMatrix.push(collapsedRows[cr].slice(0, totalCols));
  }
  while (writeMatrix.length < numRows) {
    var emptyRow = new Array(totalCols);
    for (var ec = 0; ec < totalCols; ec++) emptyRow[ec] = "";
    writeMatrix.push(emptyRow);
  }

  fullRange.setValues(writeMatrix);
  applySttpVisualFormatting_(sheet, Math.max(collapsedRows.length, 1), schema);
  SpreadsheetApp.flush();

  var summaryMsg = "✓ Selesai! Berhasil menstandardisasi " + stats.totalDocs + " dokumen STTPP (1 baris multiline per STTPP).\n" +
    "- Grup multi-baris yang digabungkan ke 1 baris multiline: " + stats.collapsedGroupsCount + " grup.\n" +
    "- Kode Material (Komat) diekstrak ke kolom KODE MATERIAL: " + stats.extractedKodeCount + " item.\n" +
    "- Nomor Urut Tahun (3-digit) & Tahun diperbaiki: " + stats.fixedNoCount + " baris.";

  Logger.log(summaryMsg);
  if (ui) {
    ui.alert("Format Berhasil Diperbaiki", summaryMsg, ui.ButtonSet.OK);
  }
  return stats;
}

/**
 * Collapses multi-row STTPP groups into 1 single multiline (\n) row per STTPP in memory,
 * while keeping header columns (Cols A–L) single-value and aligning ITEM, KODE MATERIAL,
 * DESKRIPSI BARANG, QTY, SATUAN, and KETERANGAN line-by-line with \n.
 */
function collapseAndStandardizeSttpRowsInMemory_(rawValues, schema) {
  var groups = [];
  var currentGroup = null;
  var lastValidDate = null;
  var fixedNoCount = 0;
  var extractedKodeCount = 0;
  var collapsedGroupsCount = 0;

  for (var r = 0; r < rawValues.length; r++) {
    var row = rawValues[r];
    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    var rawKode = schema.COL_KODE ? String(row[schema.COL_KODE - 1] || "").trim() : "";
    var rawDesc = String(row[schema.COL_DESKRIPSI - 1] || "").trim();
    var rawQty = String(row[schema.COL_QTY - 1] || "").trim();

    if (!rawNoTahun && !rawKode && !rawDesc && !rawQty) {
      continue;
    }

    if (isValidDateObj(row[schema.COL_TANGGAL - 1])) {
      lastValidDate = row[schema.COL_TANGGAL - 1];
    }

    var normNoTahun = "";
    if (rawNoTahun) {
      var mT = rawNoTahun.match(/\d+/);
      if (mT) {
        normNoTahun = String(parseInt(mT[0], 10)).padStart(3, '0');
        if (normNoTahun !== rawNoTahun) fixedNoCount++;
      } else {
        normNoTahun = rawNoTahun;
      }
    }

    var yrVal = parseInt(row[schema.COL_TAHUN - 1], 10);
    var fallbackYr = isValidDateObj(row[schema.COL_TANGGAL - 1])
      ? row[schema.COL_TANGGAL - 1].getFullYear()
      : (isValidDateObj(lastValidDate) ? lastValidDate.getFullYear() : new Date().getFullYear());
    var normYear = (!isNaN(yrVal) && yrVal >= 2020 && yrVal <= 2100) ? yrVal : fallbackYr;
    if (isNaN(yrVal) || yrVal < 2024 || yrVal > 2100) {
      fixedNoCount++;
    }

    var rowItems = parseRowIntoMaterialItems(row, schema);
    for (var m = 0; m < rowItems.length; m++) {
      rowItems[m].satuan = normalizeSttpUomString(rowItems[m].satuan || "Pcs");
      if (rowItems[m].kode && !rawKode) {
        extractedKodeCount++;
      }
    }

    var isSameGroupAsPrev = false;
    if (currentGroup) {
      if (!normNoTahun) {
        isSameGroupAsPrev = true;
      } else if (normNoTahun === currentGroup.noTahun && normYear === currentGroup.year) {
        isSameGroupAsPrev = true;
      }
    }

    if (isSameGroupAsPrev) {
      currentGroup.rowCount++;
      currentGroup.rows.push(row);
      for (var k = 0; k < rowItems.length; k++) {
        currentGroup.items.push(rowItems[k]);
      }
    } else {
      var anchorCopy = row.slice(0, schema.TOTAL_COLS);
      anchorCopy[schema.COL_TANGGAL - 1] = row[schema.COL_TANGGAL - 1] || lastValidDate || "";
      anchorCopy[schema.COL_NO_TAHUN - 1] = normNoTahun || (currentGroup ? currentGroup.noTahun : "001");
      anchorCopy[schema.COL_PEJABAT - 1] = row[schema.COL_PEJABAT - 1] || "REKA";
      anchorCopy[schema.COL_TYPE - 1] = row[schema.COL_TYPE - 1] || "GEN";
      anchorCopy[schema.COL_UNIT - 1] = row[schema.COL_UNIT - 1] || "PPO";
      anchorCopy[schema.COL_TAHUN - 1] = normYear;
      anchorCopy[schema.COL_PROYEK - 1] = (row[schema.COL_PROYEK - 1] !== "" && row[schema.COL_PROYEK - 1] !== null)
        ? row[schema.COL_PROYEK - 1]
        : "All";
      if (schema.COL_KET) {
        anchorCopy[schema.COL_KET - 1] = row[schema.COL_KET - 1] || "STTP";
      }

      // Clear any shifted text in TOTAL column
      var totRaw = anchorCopy[schema.COL_TOTAL - 1];
      if (totRaw && /[A-Za-z]/.test(String(totRaw))) {
        anchorCopy[schema.COL_TOTAL - 1] = "";
      }

      currentGroup = {
        noTahun: anchorCopy[schema.COL_NO_TAHUN - 1],
        year: normYear,
        anchorRow: anchorCopy,
        rows: [row],
        items: rowItems,
        rowCount: 1
      };
      groups.push(currentGroup);
    }
  }

  var collapsedRows = [];
  for (var g = 0; g < groups.length; g++) {
    var grp = groups[g];
    if (grp.rowCount > 1) {
      collapsedGroupsCount++;
    }
    var targetSheetRow = STTP_START_ROW + g;
    var mergedPhotos = (typeof mergePhotoRefsFromRows_ === "function")
      ? mergePhotoRefsFromRows_(grp.rows, schema)
      : [];
    var packed = packItemsIntoMultilineRowData_(grp.anchorRow, grp.items, targetSheetRow, schema, mergedPhotos);
    collapsedRows.push(packed);
  }

  return {
    collapsedRows: collapsedRows,
    totalDocs: collapsedRows.length,
    collapsedGroupsCount: collapsedGroupsCount,
    extractedKodeCount: extractedKodeCount,
    fixedNoCount: fixedNoCount
  };
}

/**
 * Unpacks multiline STTPP rows into individual 1-item-per-row arrays in memory,
 * keeping any photo URLs (COL_FOTO / URL lines in COL_KETERANGAN) on Item 1's row only.
 */
function splitMultilineSttpRowsInMemory_(rawValues, schema) {
  var expandedRows = [];
  var splitDocsCount = 0;
  var extractedKodeCount = 0;
  var lastValidDate = null;

  for (var r = 0; r < rawValues.length; r++) {
    var row = rawValues[r];
    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    var rawKode = schema.COL_KODE ? String(row[schema.COL_KODE - 1] || "").trim() : "";
    var rawDesc = String(row[schema.COL_DESKRIPSI - 1] || "").trim();

    if (!rawNoTahun && !rawKode && !rawDesc) {
      continue;
    }

    if (isValidDateObj(row[schema.COL_TANGGAL - 1])) {
      lastValidDate = row[schema.COL_TANGGAL - 1];
    }

    var rowPhotos = (typeof extractPhotoRefsFromRow_ === "function")
      ? extractPhotoRefsFromRow_(row, schema)
      : [];

    var items = parseRowIntoMaterialItems(row, schema);
    if (items.length === 0) {
      if (rawNoTahun) {
        var singleEmpty = row.slice(0, schema.TOTAL_COLS);
        if (schema.COL_ITEM) singleEmpty[schema.COL_ITEM - 1] = 1;
        if (schema.COL_FOTO) singleEmpty[schema.COL_FOTO - 1] = rowPhotos.join(", ");
        expandedRows.push(singleEmpty);
      }
      continue;
    }

    if (items.length > 1) {
      splitDocsCount++;
    }

    for (var i = 0; i < items.length; i++) {
      var itm = items[i];
      if (itm.kode && !rawKode) {
        extractedKodeCount++;
      }

      var newRow = new Array(schema.TOTAL_COLS);
      for (var c = 0; c < schema.TOTAL_COLS; c++) newRow[c] = "";

      newRow[schema.COL_TANGGAL - 1] = row[schema.COL_TANGGAL - 1] || lastValidDate || "";
      newRow[schema.COL_NO_TAHUN - 1] = rawNoTahun;
      newRow[schema.COL_NO_BULAN - 1] = row[schema.COL_NO_BULAN - 1];
      newRow[schema.COL_PEJABAT - 1] = row[schema.COL_PEJABAT - 1] || "REKA";
      newRow[schema.COL_TYPE - 1] = row[schema.COL_TYPE - 1] || "GEN";
      newRow[schema.COL_UNIT - 1] = row[schema.COL_UNIT - 1] || "PPO";
      newRow[schema.COL_BULAN - 1] = row[schema.COL_BULAN - 1];
      newRow[schema.COL_TAHUN - 1] = resolveRowYear_(row, schema, isValidDateObj(lastValidDate) ? lastValidDate.getFullYear() : new Date().getFullYear());
      newRow[schema.COL_PROYEK - 1] = row[schema.COL_PROYEK - 1] !== "" && row[schema.COL_PROYEK - 1] !== null ? row[schema.COL_PROYEK - 1] : "All";
      if (schema.COL_KET) {
        newRow[schema.COL_KET - 1] = row[schema.COL_KET - 1] || "STTP";
      }
      if (schema.COL_PIC) {
        newRow[schema.COL_PIC - 1] = (itm.pic !== undefined && itm.pic !== "")
          ? itm.pic
          : (row[schema.COL_PIC - 1] || "");
      }
      if (schema.COL_ITEM) newRow[schema.COL_ITEM - 1] = i + 1;
      if (schema.COL_KODE) newRow[schema.COL_KODE - 1] = itm.kode || "";
      newRow[schema.COL_DESKRIPSI - 1] = itm.deskripsiSpesifikasi || "";
      if (schema.COL_KERETA) {
        newRow[schema.COL_KERETA - 1] = (itm.kereta !== undefined && itm.kereta !== "")
          ? itm.kereta
          : (items.length === 1 ? (row[schema.COL_KERETA - 1] || "") : "");
      }

      var qNum = Number(String(itm.qty || "").replace(",", "."));
      var cleanQty = (itm.qty !== "" && !isNaN(qNum)) ? qNum : (itm.qty || "");
      newRow[schema.COL_QTY - 1] = cleanQty;
      if (schema.COL_TOTAL) {
        newRow[schema.COL_TOTAL - 1] = cleanQty;
      }
      newRow[schema.COL_SATUAN - 1] = normalizeSttpUomString(itm.satuan || "");
      newRow[schema.COL_KETERANGAN - 1] = itm.keterangan || "";

      // Keep photos only on Item 1's row so they are never duplicated across split rows
      if (schema.COL_FOTO) {
        newRow[schema.COL_FOTO - 1] = (i === 0) ? rowPhotos.join(", ") : "";
      }

      expandedRows.push(newRow);
    }
  }

  return {
    expandedRows: expandedRows,
    splitDocsCount: splitDocsCount,
    extractedKodeCount: extractedKodeCount
  };
}

/**
 * Unpacks the currently selected collapsed multiline STTPP row into separate 1-item-per-row rows
 * so the user can edit items individually (and it will auto-collapse again when printed or when the next STTPP starts).
 */
function expandActiveSttpRow() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) return;

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getActiveSheet();
  var ui = SpreadsheetApp.getUi();
  var schema = (typeof ensureFotoColumnExists_ === "function")
    ? ensureFotoColumnExists_(sheet)
    : ensureHybridColumnsExist(sheet);

  var activeRow = sheet.getActiveCell() ? sheet.getActiveCell().getRow() : STTP_START_ROW;
  var lastRow = sheet.getLastRow();
  if (activeRow < STTP_START_ROW) {
    ui.alert("Pilih baris data STTPP (Baris " + STTP_START_ROW + " ke bawah) yang ingin dipecah menjadi baris per item.");
    return;
  }

  var writeCols = (typeof getWriteColsWithoutFoto_ === "function") ? getWriteColsWithoutFoto_(schema) : schema.TOTAL_COLS;
  var targetRow = activeRow;
  var rowData = (targetRow <= lastRow)
    ? sheet.getRange(targetRow, 1, 1, schema.TOTAL_COLS).getValues()[0]
    : null;
  var items = rowData ? parseRowIntoMaterialItems(rowData, schema) : [];

  // Smart fallback: if cursor is on an empty row or unfinished draft row without items,
  // check the nearest preceding STTPP row and unpack it if collapsed.
  if (items.length <= 1 && typeof getPreviousActiveSttpRow === "function") {
    var rowKode = (rowData && schema.COL_KODE) ? String(rowData[schema.COL_KODE - 1] || "").trim() : "";
    var rowDesc = rowData ? String(rowData[schema.COL_DESKRIPSI - 1] || "").trim() : "";
    if (!rowKode && !rowDesc) {
      var prev = getPreviousActiveSttpRow(sheet, Math.min(targetRow, lastRow + 1), schema);
      if (prev && prev.isAlreadyCollapsed && prev.anchorRow >= STTP_START_ROW) {
        if (targetRow <= lastRow && rowData) {
          var blankSlice = new Array(writeCols);
          for (var bc = 0; bc < writeCols; bc++) blankSlice[bc] = "";
          sheet.getRange(targetRow, 1, 1, writeCols).setValues([blankSlice]);
        }
        targetRow = prev.anchorRow;
        rowData = sheet.getRange(targetRow, 1, 1, schema.TOTAL_COLS).getValues()[0];
        items = parseRowIntoMaterialItems(rowData, schema);
      }
    }
  }

  if (items.length <= 1) {
    ss.toast("Baris ini hanya memiliki 1 item (tidak perlu dipecah).", "Info STTPP", 3);
    return;
  }

  // Only insert rows physically when there are populated rows below targetRow so Col U (FOTO) is not shifted unnecessarily
  var hasRowsBelow = (typeof findLastPopulatedSttpRow_ === "function")
    ? (findLastPopulatedSttpRow_(sheet, schema) > targetRow)
    : (sheet.getLastRow() > targetRow);
  if (hasRowsBelow) {
    sheet.insertRowsAfter(targetRow, items.length - 1);
  } else {
    var neededMax = targetRow + items.length - 1;
    var maxRows = sheet.getMaxRows();
    if (maxRows < neededMax) {
      sheet.insertRowsAfter(maxRows, neededMax - maxRows);
    }
  }

  var rowPhotos = [];
  if (typeof extractPhotoRefsFromSheetCell_ === "function") {
    rowPhotos = extractPhotoRefsFromSheetCell_(sheet, targetRow, schema.COL_FOTO);
  }
  if ((!rowPhotos || rowPhotos.length === 0) && typeof extractPhotoRefsFromRow_ === "function") {
    rowPhotos = extractPhotoRefsFromRow_(rowData, schema);
  }

  var totalCols = schema.TOTAL_COLS;
  var expandedSlice = [];
  for (var i = 0; i < items.length; i++) {
    var rNum = targetRow + i;
    var itm = items[i];
    var singleItemRow = packItemsIntoMultilineRowData_(rowData, [itm], rNum, schema, i === 0 ? rowPhotos : []);
    if (schema.COL_ITEM) singleItemRow[schema.COL_ITEM - 1] = i + 1;
    expandedSlice.push(singleItemRow);
  }

  sheet.getRange(targetRow, 1, expandedSlice.length, totalCols).setValues(expandedSlice);
  if (typeof repairColASequentialNumbers === "function") {
    repairColASequentialNumbers(sheet, schema);
  }
  try {
    sheet.autoResizeRows(targetRow, expandedSlice.length);
  } catch (e) { }
  try {
    sheet.setActiveRange(sheet.getRange(targetRow + items.length - 1, schema.COL_DESKRIPSI || 14));
  } catch (e) { }
  ss.toast("Baris STTPP dipecah menjadi " + items.length + " baris item. Akan otomatis digabung kembali saat membuat STTPP baru.", "Pecah Baris", 4);
}

/**
 * In-memory single-pass standardizer for STTP rows.
 */
function standardizeSttpRowsInMemory_(values, schema) {
  var activeAnchorNoTahun = "";
  var activeItemCounter = 0;
  var activeGroupMeta = null;

  var fixedNoCount = 0;
  var fixedItemCount = 0;
  var extractedKodeCount = 0;
  var syncedGroupRows = 0;
  var activeRowCount = 0;

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var rowSheetNum = STTP_START_ROW + r;

    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    var rawKode = schema.COL_KODE ? String(row[schema.COL_KODE - 1] || "").trim() : "";
    var rawDesc = String(row[schema.COL_DESKRIPSI - 1] || "").trim();
    var rawQty = String(row[schema.COL_QTY - 1] || "").trim();

    var hasData = (rawNoTahun !== "" || rawKode !== "" || rawDesc !== "" || rawQty !== "");
    if (!hasData) {
      for (var c = 0; c < schema.TOTAL_COLS; c++) row[c] = "";
      continue;
    }

    activeRowCount++;
    row[schema.COL_NO - 1] = activeRowCount;

    // Normalize 3-digit NO URUT TAHUN
    var normNoTahun = rawNoTahun;
    if (rawNoTahun) {
      var mT = rawNoTahun.match(/\d+/);
      if (mT) {
        normNoTahun = String(parseInt(mT[0], 10)).padStart(3, '0');
        if (normNoTahun !== rawNoTahun) {
          fixedNoCount++;
        }
      }
    }

    // Repair corrupted year (e.g. 202 -> derived from TANGGAL or current year)
    var yrVal = parseInt(row[schema.COL_TAHUN - 1], 10);
    if (isNaN(yrVal) || yrVal < 2024 || yrVal > 2100) {
      row[schema.COL_TAHUN - 1] = isValidDateObj(row[schema.COL_TANGGAL - 1])
        ? row[schema.COL_TANGGAL - 1].getFullYear()
        : new Date().getFullYear();
      fixedNoCount++;
    }

    // Anchor grouping logic on NO URUT TAHUN
    if (normNoTahun && normNoTahun !== activeAnchorNoTahun) {
      activeAnchorNoTahun = normNoTahun;
      activeItemCounter = 1;
      activeGroupMeta = {
        tanggal: row[schema.COL_TANGGAL - 1],
        noBulan: row[schema.COL_NO_BULAN - 1],
        pejabat: row[schema.COL_PEJABAT - 1] || "REKA",
        kodeType: row[schema.COL_TYPE - 1] || "GEN",
        unit: row[schema.COL_UNIT - 1] || "PPO",
        bulan: row[schema.COL_BULAN - 1],
        tahun: row[schema.COL_TAHUN - 1] || 2026,
        proyek: (row[schema.COL_PROYEK - 1] !== "" && row[schema.COL_PROYEK - 1] !== null) ? row[schema.COL_PROYEK - 1] : "All",
        ket: schema.COL_KET ? (row[schema.COL_KET - 1] || "STTP") : "STTP",
        pic: row[schema.COL_PIC - 1]
      };
    } else if (activeAnchorNoTahun) {
      activeItemCounter++;
      normNoTahun = activeAnchorNoTahun;
    } else {
      activeItemCounter = 1;
    }

    row[schema.COL_NO_TAHUN - 1] = normNoTahun;

    if (schema.COL_ITEM) {
      if (parseInt(row[schema.COL_ITEM - 1], 10) !== activeItemCounter) {
        row[schema.COL_ITEM - 1] = activeItemCounter;
        fixedItemCount++;
      }
    }

    // Sync group metadata onto sub-rows or missing cells
    if (activeGroupMeta) {
      if (!row[schema.COL_TANGGAL - 1] && activeGroupMeta.tanggal) row[schema.COL_TANGGAL - 1] = activeGroupMeta.tanggal;
      if (!row[schema.COL_NO_BULAN - 1] && activeGroupMeta.noBulan) row[schema.COL_NO_BULAN - 1] = activeGroupMeta.noBulan;
      if (!row[schema.COL_PEJABAT - 1]) row[schema.COL_PEJABAT - 1] = activeGroupMeta.pejabat;
      if (!row[schema.COL_TYPE - 1]) row[schema.COL_TYPE - 1] = activeGroupMeta.kodeType;
      if (!row[schema.COL_UNIT - 1]) row[schema.COL_UNIT - 1] = activeGroupMeta.unit;
      if (!row[schema.COL_BULAN - 1] && activeGroupMeta.bulan) row[schema.COL_BULAN - 1] = activeGroupMeta.bulan;
      if (!row[schema.COL_TAHUN - 1]) row[schema.COL_TAHUN - 1] = activeGroupMeta.tahun;
      if ((row[schema.COL_PROYEK - 1] === "" || row[schema.COL_PROYEK - 1] === null) && activeGroupMeta.proyek) {
        row[schema.COL_PROYEK - 1] = activeGroupMeta.proyek;
      }
      if (schema.COL_KET && !row[schema.COL_KET - 1]) row[schema.COL_KET - 1] = activeGroupMeta.ket;
      if (!row[schema.COL_PIC - 1] && activeGroupMeta.pic) row[schema.COL_PIC - 1] = activeGroupMeta.pic;
      if (activeItemCounter > 1) syncedGroupRows++;
    }

    // Extract inline Kode Material if single-line description starts with Komat
    if (schema.COL_KODE && !rawKode && rawDesc && rawDesc.indexOf("\n") === -1) {
      var parsedInline = extractInlineKodeAndDeskripsi(rawDesc);
      if (parsedInline.kode && parsedInline.deskripsi) {
        row[schema.COL_KODE - 1] = parsedInline.kode;
        row[schema.COL_DESKRIPSI - 1] = parsedInline.deskripsi;
        extractedKodeCount++;
      }
    }

    // Fix shifted TOTAL -> SATUAN anomaly
    var totVal = row[schema.COL_TOTAL - 1];
    var satVal = row[schema.COL_SATUAN - 1];
    if ((!satVal || String(satVal).trim() === "") && totVal && /[A-Za-z]/.test(String(totVal))) {
      row[schema.COL_SATUAN - 1] = String(totVal).trim();
      row[schema.COL_TOTAL - 1] = "";
    }

    // Normalize single-line SATUAN casing
    var finalSat = String(row[schema.COL_SATUAN - 1] || "").trim();
    if (finalSat && finalSat.indexOf("\n") === -1) {
      row[schema.COL_SATUAN - 1] = normalizeSttpUomString(finalSat);
    }
  }

  return {
    activeRowCount: activeRowCount,
    fixedNoCount: fixedNoCount,
    fixedItemCount: fixedItemCount,
    extractedKodeCount: extractedKodeCount,
    syncedGroupRows: syncedGroupRows
  };
}

/**
 * Applies clean visual alignment, Roboto 10pt font, text wrapping, and grid borders in batch calls.
 */
function applySttpVisualFormatting_(sheet, numRows, schema) {
  if (numRows <= 0) return;
  var fullRange = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS);

  fullRange.setVerticalAlignment("middle");
  fullRange.setHorizontalAlignment("center");
  fullRange.setWrap(true);
  fullRange.setFontFamily("Roboto");
  fullRange.setFontSize(10);

  sheet.getRange(STTP_START_ROW, schema.COL_DESKRIPSI, numRows, 1).setHorizontalAlignment("left");
  sheet.getRange(STTP_START_ROW, schema.COL_KETERANGAN, numRows, 1).setHorizontalAlignment("left");
  if (schema.COL_FOTO) {
    var fotoRange = sheet.getRange(STTP_START_ROW, schema.COL_FOTO, numRows, 1);
    fotoRange.setHorizontalAlignment("left");
    fotoRange.setFontSize(9);
  }

  sheet.getRange(STTP_START_ROW, schema.COL_NO, numRows, 1).setNumberFormat("0");
  sheet.getRange(STTP_START_ROW, schema.COL_TANGGAL, numRows, 1).setNumberFormat("dd/MM/yyyy");
  sheet.getRange(STTP_START_ROW, schema.COL_NO_TAHUN, numRows, 1).setNumberFormat("@");

  fullRange.setBorder(true, true, true, true, true, true, "#D1D5DB", SpreadsheetApp.BorderStyle.SOLID);

  // Keep Row 3 column index numbers sequential (1 to schema.TOTAL_COLS)
  if (typeof repairRow3ColumnNumbers === "function") {
    repairRow3ColumnNumbers(sheet, schema);
  }

  // Auto-resize row heights so multiline text/numbers are fully visible without being cut off
  try {
    sheet.autoResizeRows(STTP_START_ROW, numRows);
  } catch (e) { }
}

/**
 * Normalizes unit of measure (Satuan) strings to clean standard STTPP conventions.
 */
function normalizeSttpUomString(uom) {
  var clean = String(uom || "").trim();
  if (!clean) return "";
  var up = clean.toUpperCase();
  var map = {
    "PCS": "Pcs",
    "PC": "Pcs",
    "BUAH": "Pcs",
    "BH": "Pcs",
    "SET": "Set",
    "ROLL SET": "Roll Set",
    "LBR": "Lbr",
    "LEMBAR": "Lbr",
    "SHEET": "Sheet",
    "PACK": "Pack",
    "PAK": "Pack",
    "UNIT": "Unit",
    "M": "Mtr",
    "MTR": "Mtr",
    "METER": "Mtr",
    "L": "Ltr",
    "LTR": "Ltr",
    "LITER": "Ltr",
    "KG": "Kg",
    "KLNG": "Klng",
    "KALENG": "Klng",
    "ROLL": "Roll",
    "BTG": "Btg",
    "BATANG": "Btg",
    "LOT": "Lot",
    "BOX": "Box",
    "TB": "Tb",
    "CAL": "Cal"
  };
  return map[up] || clean;
}

// ============================================
// RANDOM / SAMPLE TEST DATA GENERATOR
// ============================================

/**
 * UI menu handler: Prompts the user for document count and generates sample test data.
 */
function generateSampleSttpDataUi() {
  var ui = null;
  try {
    ui = SpreadsheetApp.getUi();
  } catch (e) { }

  if (!ui) {
    return generateSampleSttpData(5);
  }

  var promptRes = ui.prompt(
    "🎲 Generate Data Uji STTPP (Random Data)",
    "Masukkan jumlah dokumen STTPP contoh yang ingin dibuat (misal: 3 s/d 10):\n\n" +
    "• Data contoh bervariasi: Single Item, Multi-baris (untuk tes Merge), dan Multiline (untuk tes Split/Cetak).\n" +
    "• Kolom Foto (FOTO DOKUMENTASI) sengaja dikosongkan.",
    ui.ButtonSet.OK_CANCEL
  );

  if (promptRes.getSelectedButton() !== ui.Button.OK) {
    return;
  }

  var textVal = promptRes.getResponseText().trim();
  var count = parseInt(textVal, 10);
  if (isNaN(count) || count <= 0) {
    count = 5;
  }
  if (count > 50) count = 50;

  var res = generateSampleSttpData(count);
  if (res && res.success) {
    ui.alert(
      "Berhasil!",
      "✓ Berhasil menambahkan " + res.docsCreated + " dokumen STTPP contoh (" + res.rowsAdded + " baris data) pada baris " + res.startRow + " s/d " + res.endRow + ".\n\n" +
      "- No. Urut Tahun: " + res.firstNoTahun + " s/d " + res.lastNoTahun + "\n" +
      "- Variasi: Single Item, Multi-baris (siap dites Merge saat mulai STTPP baru), dan Multiline.\n" +
      "- Kolom Foto: Dikosongkan sesuai permintaan.",
      ui.ButtonSet.OK
    );
  } else {
    ui.alert("Gagal", (res && res.error) ? res.error : "Terjadi kesalahan saat membuat data uji.", ui.ButtonSet.OK);
  }
}

/**
 * Generates realistic random/sample STTPP data for testing purposes.
 * Leaves COL_FOTO (Col U) completely blank as requested.
 *
 * @param {number} [optCount=5] Number of STTPP documents to generate.
 * @param {Sheet} [optSheet] Target sheet (defaults to active STTP 2026 sheet).
 * @return {Object} Statistics and generated row details.
 */
function generateSampleSttpData(optCount, optSheet) {
  var count = (typeof optCount === "number" && optCount > 0) ? Math.min(optCount, 50) : 5;
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) { }

  var sheet = optSheet || ((typeof getSttpSheet === "function") ? getSttpSheet(ss) : null);
  if (!sheet) {
    return { success: false, error: "Sheet STTP tidak ditemukan." };
  }

  var schema = (typeof getSttpColumnSchema === "function") ? getSttpColumnSchema(sheet) : null;
  if (!schema) {
    return { success: false, error: "Schema kolom tidak dapat dideteksi." };
  }

  var sampleCatalog = [
    { kode: "22B58SP83101ASX00", desc: "Connector Housing Harting 09 32 018 3101", satuan: "Pcs", qty: 2, kereta: "TS 1" },
    { kode: "22D17KU00015GCX00", desc: "Skun Fork non Insulated 1.5mm", satuan: "Pcs", qty: 100, kereta: "TS 1" },
    { kode: "22C11PL00001IDX00", desc: "Cable Tie 200mm Hitam UV Resistant", satuan: "Pack", qty: 5, kereta: "-" },
    { kode: "22E04BT00006SSX00", desc: "Baut M6x20 Hex Stainless Steel SUS304", satuan: "Pcs", qty: 50, kereta: "TS 2" },
    { kode: "22F12TB00010PHX00", desc: "Terminal Block Phoenix UK 5N Gray", satuan: "Pcs", qty: 25, kereta: "TS 2" },
    { kode: "22G08RL00002OMN00", desc: "Relay Omron MY4N 24VDC with Base", satuan: "Set", qty: 4, kereta: "TC1" },
    { kode: "22H15MC00001SCH00", desc: "Miniature Circuit Breaker (MCB) 1P 6A Schneider", satuan: "Pcs", qty: 3, kereta: "M1" },
    { kode: "22J02SL00005HVX00", desc: "Spiral Wrapping Band KS-10 Hitam", satuan: "Roll", qty: 2, kereta: "-" },
    { kode: "", desc: "Sticker A3 Glossy Safety Sign Jalur Evakuasi", satuan: "Lbr", qty: 10, kereta: "-" },
    { kode: "", desc: "Solasi Listrik Nitto 21 PVC Tape Hitam", satuan: "Roll", qty: 8, kereta: "TS 1" },
    { kode: "22K09CB00003FDX00", desc: "Kabel NYAF 1x2.5mm Merah 450/750V", satuan: "Mtr", qty: 75, kereta: "TS 2" },
    { kode: "22L05GL00001NPX00", desc: "Cable Gland PG16 IP68 Brass", satuan: "Pcs", qty: 12, kereta: "TS 1" },
    { kode: "22M01LP00004LED00", desc: "Lampu Indikator Panel LED 24VDC Hijau", satuan: "Pcs", qty: 6, kereta: "TC2" },
    { kode: "22N07FS00002GLS00", desc: "Glass Fuse 5x20mm 2A Fast Acting", satuan: "Box", qty: 2, kereta: "-" }
  ];

  var sampleProjects = ["All", "612", "LRT Jabodebek", "KRL INKA"];
  var samplePics = ["Aang", "Budi", "Siti", "Rian", "Dedi"];
  var sampleKets = ["Gudang Transit", "Surplus Proyek", "Material Baru", "Kebutuhan Wiring", "Stock Cadangan", "-"];

  var today = new Date();
  var romanMonth = (typeof ROMAN_MONTHS !== "undefined" && ROMAN_MONTHS[today.getMonth()])
    ? ROMAN_MONTHS[today.getMonth()]
    : "XI";
  var currentYear = today.getFullYear();

  var seqInfo = (typeof getNextSttpSequenceInfo === "function")
    ? getNextSttpSequenceInfo(today, sheet)
    : { nextNoTahun: 1, nextNoBulan: 1 };

  var curNoTahunInt = seqInfo.nextNoTahun || 1;
  var curNoBulanInt = seqInfo.nextNoBulan || 1;

  var lastRow = sheet.getLastRow ? sheet.getLastRow() : 3;
  var startWriteRow = Math.max(lastRow + 1, STTP_START_ROW);

  var newRows = [];
  var firstNoTahunStr = String(curNoTahunInt).padStart(3, '0');
  var lastNoTahunStr = firstNoTahunStr;
  var catalogIdx = Math.floor(Math.random() * sampleCatalog.length);

  for (var d = 0; d < count; d++) {
    var noTahunPadded = String(curNoTahunInt).padStart(3, '0');
    lastNoTahunStr = noTahunPadded;
    var noBulanInt = curNoBulanInt;

    var proyek = sampleProjects[d % sampleProjects.length];
    var pic = samplePics[d % samplePics.length];

    // Cycle through 3 distinct test patterns:
    // 0: Multi-row STTPP (multiple rows sharing 1 STTPP number, Item 1, 2, 3...)
    // 1: Multiline STTPP (1 row with \n in items, pre-collapsed)
    // 2: Single-item STTPP (1 row, 1 item)
    var pattern = d % 3;

    if (pattern === 0) {
      // Pattern 0: Multi-row STTPP
      var numItems = 2 + (d % 2);
      for (var itmIdx = 1; itmIdx <= numItems; itmIdx++) {
        var mat = sampleCatalog[catalogIdx % sampleCatalog.length];
        catalogIdx++;
        var ketNote = sampleKets[catalogIdx % sampleKets.length];

        var row = new Array(schema.TOTAL_COLS);
        for (var c0 = 0; c0 < schema.TOTAL_COLS; c0++) row[c0] = "";

        row[schema.COL_NO - 1] = "";
        row[schema.COL_TANGGAL - 1] = today;
        row[schema.COL_NO_TAHUN - 1] = noTahunPadded;
        row[schema.COL_NO_BULAN - 1] = noBulanInt;
        row[schema.COL_PEJABAT - 1] = "REKA";
        row[schema.COL_TYPE - 1] = "GEN";
        row[schema.COL_UNIT - 1] = "PPO";
        row[schema.COL_BULAN - 1] = romanMonth;
        row[schema.COL_TAHUN - 1] = currentYear;
        row[schema.COL_PROYEK - 1] = proyek;
        if (schema.COL_KET) row[schema.COL_KET - 1] = "STTP";
        row[schema.COL_PIC - 1] = pic;

        if (schema.COL_ITEM) row[schema.COL_ITEM - 1] = itmIdx;
        if (schema.COL_KODE) row[schema.COL_KODE - 1] = mat.kode;
        row[schema.COL_DESKRIPSI - 1] = mat.desc;
        if (schema.COL_KERETA) row[schema.COL_KERETA - 1] = mat.kereta;
        row[schema.COL_QTY - 1] = mat.qty;
        if (schema.COL_TOTAL) row[schema.COL_TOTAL - 1] = mat.qty;
        row[schema.COL_SATUAN - 1] = mat.satuan;
        row[schema.COL_KETERANGAN - 1] = ketNote;
        if (schema.COL_FOTO) row[schema.COL_FOTO - 1] = ""; // NO PHOTO

        newRows.push(row);
      }
    } else if (pattern === 1) {
      // Pattern 1: Multiline STTPP
      var numItemsMl = 2 + ((d + 1) % 2);
      var mlItems = [];
      var mlKodes = [];
      var mlDescs = [];
      var mlKeretas = [];
      var mlQtys = [];
      var mlSatuans = [];
      var mlKets = [];
      var totalQtySum = 0;

      for (var m = 1; m <= numItemsMl; m++) {
        var matMl = sampleCatalog[catalogIdx % sampleCatalog.length];
        catalogIdx++;
        var ketNoteMl = sampleKets[catalogIdx % sampleKets.length];

        mlItems.push(m);
        mlKodes.push(matMl.kode || "-");
        mlDescs.push(matMl.desc);
        mlKeretas.push(matMl.kereta || "-");
        mlQtys.push(matMl.qty);
        totalQtySum += matMl.qty;
        mlSatuans.push(matMl.satuan);
        mlKets.push(ketNoteMl);
      }

      var mlRow = new Array(schema.TOTAL_COLS);
      for (var c1 = 0; c1 < schema.TOTAL_COLS; c1++) mlRow[c1] = "";

      mlRow[schema.COL_NO - 1] = "";
      mlRow[schema.COL_TANGGAL - 1] = today;
      mlRow[schema.COL_NO_TAHUN - 1] = noTahunPadded;
      mlRow[schema.COL_NO_BULAN - 1] = noBulanInt;
      mlRow[schema.COL_PEJABAT - 1] = "REKA";
      mlRow[schema.COL_TYPE - 1] = "GEN";
      mlRow[schema.COL_UNIT - 1] = "PPO";
      mlRow[schema.COL_BULAN - 1] = romanMonth;
      mlRow[schema.COL_TAHUN - 1] = currentYear;
      mlRow[schema.COL_PROYEK - 1] = proyek;
      if (schema.COL_KET) mlRow[schema.COL_KET - 1] = "STTP";
      mlRow[schema.COL_PIC - 1] = pic;

      if (schema.COL_ITEM) mlRow[schema.COL_ITEM - 1] = mlItems.join("\n");
      if (schema.COL_KODE) mlRow[schema.COL_KODE - 1] = mlKodes.join("\n");
      mlRow[schema.COL_DESKRIPSI - 1] = mlDescs.join("\n");
      if (schema.COL_KERETA) mlRow[schema.COL_KERETA - 1] = mlKeretas.join("\n");
      mlRow[schema.COL_QTY - 1] = mlQtys.join("\n");
      if (schema.COL_TOTAL) mlRow[schema.COL_TOTAL - 1] = totalQtySum;
      mlRow[schema.COL_SATUAN - 1] = mlSatuans.join("\n");
      mlRow[schema.COL_KETERANGAN - 1] = mlKets.join("\n");
      if (schema.COL_FOTO) mlRow[schema.COL_FOTO - 1] = ""; // NO PHOTO

      newRows.push(mlRow);
    } else {
      // Pattern 2: Single-item STTPP
      var matS = sampleCatalog[catalogIdx % sampleCatalog.length];
      catalogIdx++;
      var ketNoteS = sampleKets[catalogIdx % sampleKets.length];

      var sRow = new Array(schema.TOTAL_COLS);
      for (var c2 = 0; c2 < schema.TOTAL_COLS; c2++) sRow[c2] = "";

      sRow[schema.COL_NO - 1] = "";
      sRow[schema.COL_TANGGAL - 1] = today;
      sRow[schema.COL_NO_TAHUN - 1] = noTahunPadded;
      sRow[schema.COL_NO_BULAN - 1] = noBulanInt;
      sRow[schema.COL_PEJABAT - 1] = "REKA";
      sRow[schema.COL_TYPE - 1] = "GEN";
      sRow[schema.COL_UNIT - 1] = "PPO";
      sRow[schema.COL_BULAN - 1] = romanMonth;
      sRow[schema.COL_TAHUN - 1] = currentYear;
      sRow[schema.COL_PROYEK - 1] = proyek;
      if (schema.COL_KET) sRow[schema.COL_KET - 1] = "STTP";
      sRow[schema.COL_PIC - 1] = pic;

      if (schema.COL_ITEM) sRow[schema.COL_ITEM - 1] = 1;
      if (schema.COL_KODE) sRow[schema.COL_KODE - 1] = matS.kode;
      sRow[schema.COL_DESKRIPSI - 1] = matS.desc;
      if (schema.COL_KERETA) sRow[schema.COL_KERETA - 1] = matS.kereta;
      sRow[schema.COL_QTY - 1] = matS.qty;
      if (schema.COL_TOTAL) sRow[schema.COL_TOTAL - 1] = matS.qty;
      sRow[schema.COL_SATUAN - 1] = matS.satuan;
      sRow[schema.COL_KETERANGAN - 1] = ketNoteS;
      if (schema.COL_FOTO) sRow[schema.COL_FOTO - 1] = ""; // NO PHOTO

      newRows.push(sRow);
    }

    curNoTahunInt++;
    curNoBulanInt++;
  }

  if (newRows.length === 0) {
    return { success: false, error: "Tidak ada baris yang dibuat." };
  }

  // Write new rows in 1 batch call (without touching or populating COL_FOTO)
  var writeCols = (typeof getWriteColsWithoutFoto_ === "function") ? getWriteColsWithoutFoto_(schema) : schema.TOTAL_COLS;
  var writeSlice = [];
  for (var w = 0; w < newRows.length; w++) {
    writeSlice.push(newRows[w].slice(0, writeCols));
  }

  var targetRange = sheet.getRange(startWriteRow, 1, writeSlice.length, writeCols);
  targetRange.setValues(writeSlice);

  if (typeof repairColASequentialNumbers === "function") {
    repairColASequentialNumbers(sheet, schema);
  }
  if (typeof applySttpVisualFormatting_ === "function") {
    var totalDataRows = (sheet.getLastRow ? sheet.getLastRow() : (startWriteRow + writeSlice.length - 1)) - STTP_START_ROW + 1;
    applySttpVisualFormatting_(sheet, Math.max(totalDataRows, 1), schema);
  }

  try {
    sheet.setActiveRange(sheet.getRange(startWriteRow, schema.COL_ITEM || 12));
  } catch (e) { }

  return {
    success: true,
    docsCreated: count,
    rowsAdded: newRows.length,
    startRow: startWriteRow,
    endRow: startWriteRow + newRows.length - 1,
    firstNoTahun: firstNoTahunStr,
    lastNoTahun: lastNoTahunStr,
    generatedRows: newRows
  };
}

