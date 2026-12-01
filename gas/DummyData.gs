// ============================================
// GENERALIZED DUMMY DATA GENERATOR — STTPP (DummyData.gs)
// ============================================
// Standalone generator for temporary presentation / Looker Studio data.
//
// DESIGN NOTES
// 1. NOT wired into any onOpen() menu — call it directly from the Apps Script
//    editor, or from another script.
// 2. This does NOT replace generateSampleSttpData() (FixFormat.gs). That one is
//    menu-driven and hardcoded to real-looking PKL vocabulary. This one is
//    generalized: it HARVESTS vocabulary (projects, PIC, materials, units,
//    office codes) from the sheet it is writing into, so it keeps working after
//    the sheet is duplicated for a presentation copy.
// 3. STTPP FORMAT IS RESPECTED EXACTLY:
//      - Multi-item documents collapse into ONE row with "\n"-joined cells.
//      - Visual formatting is delegated to applySttpVisualFormatting_(), the
//        same routine the rest of the system uses (Roboto 10, centre, wrap,
//        dd/MM/yyyy dates, "@" text for NO URUT TAHUN, #D1D5DB borders).
//      - The FOTO column is excluded from the write range via
//        getWriteColsWithoutFoto_() and is never populated.
//      - repairRow3ColumnNumbers() is intentionally NOT called: STTP_COLNUM_ROW
//        is 0 (disabled), rows 1-9 are user-customizable.
//
// The small pure core (PRNG / pick / blank-row) is intentionally duplicated in
// the KPM project's DummyData.gs. The two GAS projects are independent
// deployments with different scriptIds, and their row models are different
// (STTPP = one multiline row; KPM = N consecutive rows), so sharing a single
// file would be misleading.
// ============================================

// ---------- PURE CORE (no SpreadsheetApp calls) ----------

/**
 * Mulberry32 — tiny deterministic PRNG so a seed reproduces the same rows.
 * @param {number} seed
 * @return {function(): number} generator returning [0,1)
 */
function dummyMulberry32_(seed) {
  var a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a random generator. When seed is omitted/null, uses Math.random.
 */
function dummyRng_(seed) {
  if (seed === null || seed === undefined || seed === "" || isNaN(Number(seed))) {
    return function () { return Math.random(); };
  }
  return dummyMulberry32_(Number(seed));
}

/** Picks a random element from a non-empty array. */
function dummyPick_(rng, arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

/** Random integer in [min, max] inclusive. */
function dummyInt_(rng, min, max) {
  var lo = Math.ceil(min);
  var hi = Math.floor(max);
  if (hi < lo) hi = lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** Builds an all-empty row of the given width. */
function dummyBlankRow_(width) {
  var row = new Array(width);
  for (var i = 0; i < width; i++) row[i] = "";
  return row;
}

// ---------- SHEET READING / VOCABULARY HARVEST ----------

/**
 * Reads the last `maxRows` data rows once, in a single batch call.
 * @return {Array<Array>} values, or [] when the sheet has no data.
 */
function dummyReadTail_(sheet, startRow, totalCols, maxRows) {
  try {
    var lastRow = sheet.getLastRow ? sheet.getLastRow() : 0;
    if (!lastRow || lastRow < startRow) return [];
    var numRows = lastRow - startRow + 1;
    if (numRows > maxRows) numRows = maxRows;
    var fromRow = lastRow - numRows + 1;
    if (fromRow < startRow) fromRow = startRow;
    var rows = sheet.getRange(fromRow, 1, numRows, totalCols).getValues();
    return rows || [];
  } catch (e) {
    return [];
  }
}

/**
 * Harvests up to `cap` distinct non-empty string values from one column.
 * @return {Array<string>}
 */
function dummyHarvestColumn_(rows, colIdx, cap) {
  var out = [];
  var seen = {};
  if (!rows || !rows.length || !colIdx || colIdx < 1) return out;
  for (var i = 0; i < rows.length; i++) {
    var raw = rows[i] ? rows[i][colIdx - 1] : "";
    if (raw === null || raw === undefined) continue;
    if (raw instanceof Date) continue;
    var s = String(raw).trim();
    if (!s) continue;
    if (s.indexOf("\n") !== -1) continue; // skip multiline cells for vocabulary
    if (seen[s]) continue;
    seen[s] = true;
    out.push(s);
    if (out.length >= cap) break;
  }
  return out;
}

/**
 * Harvests distinct material triples (kode, deskripsi, satuan) from the sheet.
 * @return {Array<{kode:string, desc:string, satuan:string}>}
 */
function dummyHarvestCatalog_(rows, schema, cap) {
  var out = [];
  var seen = {};
  if (!rows || !rows.length) return out;
  var cKode = schema.COL_KODE || 0;
  var cDesc = schema.COL_DESKRIPSI || 0;
  var cSat = schema.COL_SATUAN || 0;
  if (!cDesc) return out;

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r) continue;
    var desc = String(r[cDesc - 1] === null || r[cDesc - 1] === undefined ? "" : r[cDesc - 1]).trim();
    if (!desc || desc.indexOf("\n") !== -1) continue;
    var kode = cKode ? String(r[cKode - 1] === null || r[cKode - 1] === undefined ? "" : r[cKode - 1]).trim() : "";
    var sat = cSat ? String(r[cSat - 1] === null || r[cSat - 1] === undefined ? "" : r[cSat - 1]).trim() : "";
    var key = kode + "|" + desc + "|" + sat;
    if (seen[key]) continue;
    seen[key] = true;
    out.push({ kode: kode, desc: desc, satuan: sat });
    if (out.length >= cap) break;
  }
  return out;
}

// ---------- FALLBACK VOCABULARY (anonymised — no brand names, no real people) ----------

function dummySttpFallbackCatalog_() {
  return [
    { kode: "MAT-001", desc: "Terminal Block", satuan: "Pcs" },
    { kode: "MAT-002", desc: "Miniature Circuit Breaker (MCB) 1P 6A", satuan: "Pcs" },
    { kode: "MAT-003", desc: "Kabel NYAF 1x2.5mm Merah", satuan: "Mtr" },
    { kode: "MAT-004", desc: "Cable Tie 200mm Hitam", satuan: "Pack" },
    { kode: "MAT-005", desc: "Skun Fork non Insulated 1.5mm", satuan: "Pcs" },
    { kode: "MAT-006", desc: "Baut M6x20 Hex Stainless Steel", satuan: "Pcs" },
    { kode: "MAT-007", desc: "Cable Gland PG16 IP68", satuan: "Pcs" },
    { kode: "MAT-008", desc: "Lampu Indikator Panel LED 24VDC", satuan: "Pcs" },
    { kode: "MAT-009", desc: "Glass Fuse 5x20mm 2A", satuan: "Box" },
    { kode: "MAT-010", desc: "Spiral Wrapping Band 10mm", satuan: "Roll" },
    { kode: "MAT-011", desc: "Relay 24VDC with Base", satuan: "Set" },
    { kode: "MAT-012", desc: "Solasi Listrik PVC Tape Hitam", satuan: "Roll" }
  ];
}

// ---------- CONTEXT ----------

/**
 * Builds the generation context: schema, vocabulary, sequence state, target row.
 * @return {Object|null}
 */
function dummySttpContext_(sheet, opts) {
  var schema = (typeof getSttpColumnSchema === "function") ? getSttpColumnSchema(sheet) : null;
  if (!schema) return null;

  var startRow = (typeof STTP_START_ROW !== "undefined") ? STTP_START_ROW : 10;

  // One batched read for all vocabulary harvesting.
  var tail = dummyReadTail_(sheet, startRow, schema.TOTAL_COLS, 500);

  var projects = dummyHarvestColumn_(tail, schema.COL_PROYEK, 50);
  var pics = dummyHarvestColumn_(tail, schema.COL_PIC, 50);
  var kets = dummyHarvestColumn_(tail, schema.COL_KETERANGAN, 50);
  var pejabats = dummyHarvestColumn_(tail, schema.COL_PEJABAT, 10);
  var units = dummyHarvestColumn_(tail, schema.COL_UNIT, 10);
  var types = dummyHarvestColumn_(tail, schema.COL_TYPE, 10);
  var catalog = dummyHarvestCatalog_(tail, schema, 80);

  var catalogOverride = (opts && opts.catalog && opts.catalog.length) ? opts.catalog : null;

  var today = new Date();
  var romanMonths = (typeof ROMAN_MONTHS !== "undefined" && ROMAN_MONTHS.length)
    ? ROMAN_MONTHS
    : ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

  var seqInfo = (typeof getNextSttpSequenceInfo === "function")
    ? getNextSttpSequenceInfo(today, sheet)
    : { nextNoTahun: 1, nextNoBulan: 1 };

  var lastRow = sheet.getLastRow ? sheet.getLastRow() : 0;
  var startWriteRow = Math.max((lastRow || 0) + 1, startRow);

  return {
    sheet: sheet,
    schema: schema,
    startRow: startRow,
    startWriteRow: startWriteRow,
    today: today,
    romanMonth: romanMonths[today.getMonth()],
    year: today.getFullYear(),
    nextNoTahun: (seqInfo && seqInfo.nextNoTahun) ? seqInfo.nextNoTahun : 1,
    nextNoBulan: (seqInfo && seqInfo.nextNoBulan) ? seqInfo.nextNoBulan : 1,
    projects: projects.length ? projects : ["PRJ-A", "PRJ-B", "PRJ-C", "PRJ-D"],
    pics: pics.length ? pics : ["PIC-1", "PIC-2", "PIC-3", "PIC-4"],
    kets: kets.length ? kets : ["Gudang Transit", "Surplus Proyek", "Material Baru", "Kebutuhan Wiring", "Stock Cadangan"],
    pejabat: pejabats.length ? pejabats : ["REKA"],
    unit: units.length ? units : ["PPO"],
    type: types.length ? types : ["GEN"],
    catalog: catalogOverride || (catalog.length ? catalog : dummySttpFallbackCatalog_()),
    ketLabel: "STTP"
  };
}

// ---------- ROW MODEL (pure: builds arrays, writes nothing) ----------

/**
 * Builds all rows for the requested number of STTPP documents.
 * STTPP format: a multi-item document is ONE row with "\n"-joined cells.
 *
 * @param {Object} ctx from dummySttpContext_
 * @param {Object} opts
 * @return {Array<Array>} rows, each of length schema.TOTAL_COLS
 */
function buildDummySttpRows_(ctx, opts) {
  var schema = ctx.schema;
  var rng = dummyRng_(opts.seed);
  var count = opts.count;
  var patterns = opts.patterns;
  var rows = [];

  var noTahun = ctx.nextNoTahun;
  var noBulan = ctx.nextNoBulan;

  // Fill the header/metadata columns shared by every row of a document.
  function baseRow(proyek, pic) {
    var row = dummyBlankRow_(schema.TOTAL_COLS);
    if (schema.COL_NO) row[schema.COL_NO - 1] = "";
    if (schema.COL_TANGGAL) row[schema.COL_TANGGAL - 1] = ctx.today;
    if (schema.COL_NO_TAHUN) row[schema.COL_NO_TAHUN - 1] = String(noTahun).padStart(3, "0");
    if (schema.COL_NO_BULAN) row[schema.COL_NO_BULAN - 1] = noBulan;
    if (schema.COL_PEJABAT) row[schema.COL_PEJABAT - 1] = dummyPick_(rng, ctx.pejabat);
    if (schema.COL_TYPE) row[schema.COL_TYPE - 1] = dummyPick_(rng, ctx.type);
    if (schema.COL_UNIT) row[schema.COL_UNIT - 1] = dummyPick_(rng, ctx.unit);
    if (schema.COL_BULAN) row[schema.COL_BULAN - 1] = ctx.romanMonth;
    if (schema.COL_TAHUN) row[schema.COL_TAHUN - 1] = ctx.year;
    if (schema.COL_PROYEK) row[schema.COL_PROYEK - 1] = proyek;
    if (schema.COL_KET) row[schema.COL_KET - 1] = ctx.ketLabel;
    if (schema.COL_PIC) row[schema.COL_PIC - 1] = pic;
    if (schema.COL_FOTO) row[schema.COL_FOTO - 1] = ""; // never populated
    return row;
  }

  function normalizeUom_(u) {
    if (typeof normalizeSttpUomString === "function") return normalizeSttpUomString(u);
    return String(u || "").trim();
  }

  for (var d = 0; d < count; d++) {
    var pattern = patterns[d % patterns.length];
    var proyek = dummyPick_(rng, ctx.projects);
    var pic = dummyPick_(rng, ctx.pics);

    var itemCount = (pattern === "single") ? 1 : dummyInt_(rng, 2, 3);
    var items = [];
    for (var k = 0; k < itemCount; k++) {
      var mat = dummyPick_(rng, ctx.catalog) || { kode: "", desc: "Material", satuan: "Pcs" };
      items.push({
        kode: mat.kode || "",
        desc: mat.desc || "",
        satuan: normalizeUom_(mat.satuan || "Pcs"),
        qty: dummyInt_(rng, 1, 120),
        ket: dummyPick_(rng, ctx.kets)
      });
    }

    if (pattern === "multi") {
      // One ROW PER ITEM, all sharing the same document number.
      for (var i = 0; i < items.length; i++) {
        var rowM = baseRow(proyek, pic);
        if (schema.COL_ITEM) rowM[schema.COL_ITEM - 1] = i + 1;
        if (schema.COL_KODE) rowM[schema.COL_KODE - 1] = items[i].kode;
        if (schema.COL_DESKRIPSI) rowM[schema.COL_DESKRIPSI - 1] = items[i].desc;
        if (schema.COL_QTY) rowM[schema.COL_QTY - 1] = items[i].qty;
        if (schema.COL_TOTAL) rowM[schema.COL_TOTAL - 1] = items[i].qty;
        if (schema.COL_SATUAN) rowM[schema.COL_SATUAN - 1] = items[i].satuan;
        if (schema.COL_KETERANGAN) rowM[schema.COL_KETERANGAN - 1] = items[i].ket;
        rows.push(rowM);
      }
    } else {
      // 'single' and 'multiline' both produce exactly ONE row.
      var row = baseRow(proyek, pic);
      var isMulti = (pattern === "multiline");

      var itemNums = [];
      var kodes = [];
      var descs = [];
      var qtys = [];
      var satuans = [];
      var ketArr = [];
      var totalQty = 0;

      for (var j = 0; j < items.length; j++) {
        itemNums.push(String(j + 1));
        kodes.push(items[j].kode || "-");
        descs.push(items[j].desc);
        qtys.push(String(items[j].qty));
        satuans.push(items[j].satuan);
        ketArr.push(items[j].ket);
        totalQty += items[j].qty;
      }

      if (schema.COL_ITEM) row[schema.COL_ITEM - 1] = isMulti ? itemNums.join("\n") : Number(itemNums[0]);
      if (schema.COL_KODE) row[schema.COL_KODE - 1] = isMulti ? kodes.join("\n") : kodes[0];
      if (schema.COL_DESKRIPSI) row[schema.COL_DESKRIPSI - 1] = isMulti ? descs.join("\n") : descs[0];
      if (schema.COL_QTY) row[schema.COL_QTY - 1] = isMulti ? qtys.join("\n") : Number(qtys[0]);
      if (schema.COL_TOTAL) row[schema.COL_TOTAL - 1] = isMulti ? totalQty : Number(qtys[0]);
      if (schema.COL_SATUAN) row[schema.COL_SATUAN - 1] = isMulti ? satuans.join("\n") : satuans[0];
      if (schema.COL_KETERANGAN) row[schema.COL_KETERANGAN - 1] = isMulti ? ketArr.join("\n") : ketArr[0];

      rows.push(row);
    }

    noTahun++;
    noBulan++;
  }

  return rows;
}

// ---------- PUBLIC ENTRYPOINT ----------

/**
 * Generates realistic dummy STTPP rows for presentation / dashboard screenshots.
 * Call from the Apps Script editor. NOT exposed in any menu.
 *
 * Example:
 *   generateDummySttpData({ count: 10, seed: 42 });
 *   generateDummySttpData({ count: 3, dryRun: true, seed: 7 }).previewRows;
 *
 * @param {Object} [opts]
 * @param {number}  [opts.count=5]        Number of STTPP documents (1..50).
 * @param {Sheet}   [opts.sheet]          Target sheet; defaults to getSttpSheet().
 * @param {number}  [opts.seed]           Deterministic seed; omit for random.
 * @param {boolean} [opts.dryRun=false]   Build rows but write nothing.
 * @param {Array}   [opts.patterns]       Subset of ['single','multi','multiline'].
 * @param {Array}   [opts.catalog]        Override materials [{kode,desc,satuan}].
 * @return {Object} result summary.
 */
function generateDummySttpData(opts) {
  var o = opts || {};

  var count = parseInt(o.count, 10);
  if (isNaN(count) || count <= 0) count = 5;
  if (count > 50) count = 50;

  var patterns = (o.patterns && o.patterns.length) ? o.patterns : ["single", "multi", "multiline"];

  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }

  var sheet = o.sheet || ((typeof getSttpSheet === "function" && ss) ? getSttpSheet(ss) : null);
  if (!sheet) {
    return { success: false, error: "Sheet STTPP tidak ditemukan (getSttpSheet mengembalikan null)." };
  }

  var ctx = dummySttpContext_(sheet, o);
  if (!ctx) {
    return { success: false, error: "Schema kolom STTPP tidak dapat dideteksi." };
  }

  var rows;
  try {
    rows = buildDummySttpRows_(ctx, { count: count, seed: o.seed, patterns: patterns });
  } catch (e) {
    return { success: false, error: "Gagal membangun baris: " + e.message };
  }

  if (!rows.length) {
    return { success: false, error: "Tidak ada baris yang dihasilkan." };
  }

  var result = {
    success: true,
    dryRun: !!o.dryRun,
    docsCreated: count,
    rowsAdded: rows.length,
    startRow: ctx.startWriteRow,
    endRow: ctx.startWriteRow + rows.length - 1,
    firstNoTahun: String(ctx.nextNoTahun).padStart(3, "0"),
    lastNoTahun: String(ctx.nextNoTahun + count - 1).padStart(3, "0"),
    patterns: patterns,
    previewRows: rows.slice(0, 5)
  };

  if (o.dryRun) return result;

  // Write, excluding the FOTO column entirely.
  var schema = ctx.schema;
  var writeCols = (typeof getWriteColsWithoutFoto_ === "function")
    ? getWriteColsWithoutFoto_(schema)
    : schema.TOTAL_COLS;
  if (!writeCols || writeCols < 1) writeCols = schema.TOTAL_COLS;

  var writeSlice = [];
  for (var w = 0; w < rows.length; w++) writeSlice.push(rows[w].slice(0, writeCols));

  try {
    sheet.getRange(ctx.startWriteRow, 1, writeSlice.length, writeCols).setValues(writeSlice);
  } catch (e) {
    return { success: false, error: "Gagal menulis ke sheet: " + e.message };
  }

  // Repair Col A sequencing across the whole data block.
  if (typeof repairColASequentialNumbers === "function") {
    try { repairColASequentialNumbers(sheet, schema); } catch (e2) { }
  }

  // Reuse the canonical STTPP formatter so appearance is identical to normal entry.
  if (typeof applySttpVisualFormatting_ === "function") {
    try {
      var totalDataRows = ((sheet.getLastRow ? sheet.getLastRow() : 0) - ctx.startRow + 1);
      applySttpVisualFormatting_(sheet, Math.max(totalDataRows, 1), schema);
    } catch (e3) { }
  }

  try { SpreadsheetApp.flush(); } catch (e4) { }

  return result;
}
