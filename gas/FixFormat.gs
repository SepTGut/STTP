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
  var clearCount = Math.max(numRows, expandedRows.length);
  var writeMatrix = expandedRows.slice();
  while (writeMatrix.length < clearCount) {
    var emptyRow = new Array(schema.TOTAL_COLS);
    for (var ec = 0; ec < schema.TOTAL_COLS; ec++) emptyRow[ec] = "";
    writeMatrix.push(emptyRow);
  }

  var targetRange = sheet.getRange(STTP_START_ROW, 1, writeMatrix.length, schema.TOTAL_COLS);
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

  var fullRange = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS);
  var rawValues = fullRange.getValues();

  var stats = collapseAndStandardizeSttpRowsInMemory_(rawValues, schema);
  var collapsedRows = stats.collapsedRows;

  var writeMatrix = collapsedRows.slice();
  while (writeMatrix.length < numRows) {
    var emptyRow = new Array(schema.TOTAL_COLS);
    for (var ec = 0; ec < schema.TOTAL_COLS; ec++) emptyRow[ec] = "";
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
    var normYear = (!isNaN(yrVal) && yrVal >= 2020 && yrVal <= 2100) ? yrVal : 2026;
    if (isNaN(yrVal) || yrVal < 2024 || yrVal > 2030) {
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
        if (schema.COL_FOTO) singleEmpty[schema.COL_FOTO - 1] = rowPhotos.join("\n");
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
      newRow[schema.COL_TAHUN - 1] = row[schema.COL_TAHUN - 1] || 2026;
      newRow[schema.COL_PROYEK - 1] = row[schema.COL_PROYEK - 1] !== "" && row[schema.COL_PROYEK - 1] !== null ? row[schema.COL_PROYEK - 1] : "All";
      if (schema.COL_KET) {
        newRow[schema.COL_KET - 1] = row[schema.COL_KET - 1] || "STTP";
      }
      newRow[schema.COL_PIC - 1] = row[schema.COL_PIC - 1];
      if (schema.COL_ITEM) newRow[schema.COL_ITEM - 1] = i + 1;
      if (schema.COL_KODE) newRow[schema.COL_KODE - 1] = itm.kode || "";
      newRow[schema.COL_DESKRIPSI - 1] = itm.deskripsiSpesifikasi || "";
      newRow[schema.COL_KERETA - 1] = row[schema.COL_KERETA - 1] || "";

      var qNum = Number(itm.qty);
      newRow[schema.COL_QTY - 1] = (itm.qty !== "" && !isNaN(qNum)) ? qNum : (itm.qty || "");
      var rawTot = row[schema.COL_TOTAL - 1];
      newRow[schema.COL_TOTAL - 1] = (rawTot !== "" && rawTot !== null && !/[A-Za-z]/.test(String(rawTot))) ? rawTot : "";
      newRow[schema.COL_SATUAN - 1] = normalizeSttpUomString(itm.satuan || "");
      newRow[schema.COL_KETERANGAN - 1] = itm.keterangan || "";

      // Keep photos only on Item 1's row so they are never duplicated across split rows
      if (schema.COL_FOTO) {
        newRow[schema.COL_FOTO - 1] = (i === 0) ? rowPhotos.join("\n") : "";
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
  if (activeRow < STTP_START_ROW || activeRow > sheet.getLastRow()) {
    ui.alert("Pilih baris data STTPP (Baris 4 ke bawah) yang ingin dipecah menjadi baris per item.");
    return;
  }

  var rowData = sheet.getRange(activeRow, 1, 1, schema.TOTAL_COLS).getValues()[0];
  var items = parseRowIntoMaterialItems(rowData, schema);
  if (items.length <= 1) {
    ss.toast("Baris ini hanya memiliki 1 item (tidak perlu dipecah).", "Info STTPP", 3);
    return;
  }

  var rowPhotos = (typeof extractPhotoRefsFromRow_ === "function")
    ? extractPhotoRefsFromRow_(rowData, schema)
    : [];

  // Insert (items.length - 1) rows right below activeRow
  sheet.insertRowsAfter(activeRow, items.length - 1);

  var expandedSlice = [];
  for (var i = 0; i < items.length; i++) {
    var rNum = activeRow + i;
    var itm = items[i];
    var singleItemRow = packItemsIntoMultilineRowData_(rowData, [itm], rNum, schema, i === 0 ? rowPhotos : []);
    if (schema.COL_ITEM) singleItemRow[schema.COL_ITEM - 1] = i + 1;
    expandedSlice.push(singleItemRow);
  }

  sheet.getRange(activeRow, 1, expandedSlice.length, schema.TOTAL_COLS).setValues(expandedSlice);
  ss.toast("Baris STTPP dipecah menjadi " + items.length + " baris item. Akan otomatis digabung kembali saat Cetak / STTPP baru.", "Pecah Baris", 4);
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

    // Repair corrupted year (e.g. 202 -> 2026)
    var yrVal = parseInt(row[schema.COL_TAHUN - 1], 10);
    if (isNaN(yrVal) || yrVal < 2024 || yrVal > 2030) {
      row[schema.COL_TAHUN - 1] = 2026;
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
  fullRange.setFontFamily("Roboto");
  fullRange.setFontSize(10);

  var centerCols = [
    schema.COL_NO,
    schema.COL_TANGGAL,
    schema.COL_NO_TAHUN,
    schema.COL_NO_BULAN,
    schema.COL_PEJABAT,
    schema.COL_TYPE,
    schema.COL_UNIT,
    schema.COL_BULAN,
    schema.COL_TAHUN,
    schema.COL_PROYEK,
    schema.COL_PIC,
    schema.COL_KERETA,
    schema.COL_QTY,
    schema.COL_TOTAL,
    schema.COL_SATUAN
  ];
  if (schema.COL_KET) centerCols.push(schema.COL_KET);
  if (schema.COL_ITEM) centerCols.push(schema.COL_ITEM);
  if (schema.COL_KODE) centerCols.push(schema.COL_KODE);

  for (var i = 0; i < centerCols.length; i++) {
    sheet.getRange(STTP_START_ROW, centerCols[i], numRows, 1).setHorizontalAlignment("center");
  }

  var wrapCols = [
    schema.COL_DESKRIPSI,
    schema.COL_QTY,
    schema.COL_SATUAN,
    schema.COL_KETERANGAN
  ];
  if (schema.COL_ITEM) wrapCols.push(schema.COL_ITEM);
  if (schema.COL_KODE) wrapCols.push(schema.COL_KODE);
  if (schema.COL_FOTO) wrapCols.push(schema.COL_FOTO);

  for (var w = 0; w < wrapCols.length; w++) {
    sheet.getRange(STTP_START_ROW, wrapCols[w], numRows, 1).setWrap(true);
  }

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
  try {
    var colNums = [];
    for (var cn = 1; cn <= schema.TOTAL_COLS; cn++) colNums.push(cn);
    sheet.getRange(3, 1, 1, schema.TOTAL_COLS).setValues([colNums]);
  } catch (cnErr) { }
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

