// ============================================
// PHOTO DOCUMENTATION & MOBILE UPLOAD ENGINE (Photo.gs)
// ============================================
// Enables warehouse workers to take/upload item handover photos from their phone browser
// directly to Google Drive, attaches them to Column U ("FOTO DOKUMENTASI") of STTP 2026,
// and embeds them into the KETERANGAN column of PrintSTTPP.html.
// ============================================

var STTPP_PHOTO_TOKEN_PROP_KEY = "STTPP_PHOTO_TOKEN";
var STTPP_WEBAPP_URL_PROP_KEY = "STTPP_WEBAPP_URL";
var STTPP_DEFAULT_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbyqlj_fBmOsjS_laYNAknIFU68ASIEAbCGsId4fnTLBMSqcaijzy9wE-qcFNzyGgJq8/exec";
var STTPP_MAX_PRINT_PHOTOS = 10;
var STTPP_MAX_UPLOAD_BATCH = 10;
var STTPP_MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB max per image

/**
 * Returns true if a single line of text is purely an image/Drive URL (and not an item note).
 */
function isPhotoUrlLine_(line) {
  var clean = String(line || "").trim();
  if (!clean) return false;
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(clean)) return true;
  var parts = clean.split(",");
  var foundAny = false;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i].trim();
    if (!p) continue;
    if (/^https?:\/\/\S+$/i.test(p) || /^drive\.google\.com\/\S+$/i.test(p)) {
      foundAny = true;
    } else {
      return false;
    }
  }
  return foundAny;
}

/**
 * Extracts a Google Drive file ID from a Drive URL or returns "" if not a Drive link.
 */
function extractDriveFileId_(urlOrId) {
  var s = String(urlOrId || "").trim();
  if (!s || /^data:image\//i.test(s)) return "";

  var mFile = s.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
  if (mFile) return mFile[1];

  var mId = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (mId) return mId[1];

  var mDoc = s.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
  if (mDoc) return mDoc[1];

  if (/^[a-zA-Z0-9_-]{25,50}$/.test(s) && s.indexOf("/") === -1 && s.indexOf(":") === -1) {
    return s;
  }
  return "";
}

/**
 * Normalizes a photo reference key for deduplication (by Drive file ID when available).
 */
function getPhotoRefDedupKey_(ref) {
  var clean = String(ref || "").trim();
  if (!clean) return "";
  var driveId = extractDriveFileId_(clean);
  if (driveId) return "drive:" + driveId;
  return clean;
}

/**
 * Splits a cell value into clean, deduplicated photo URL references.
 */
function splitPhotoRefs_(rawCellVal) {
  if (rawCellVal === null || rawCellVal === undefined) return [];
  var rawLines = String(rawCellVal).split(/[\r\n]+/);
  var tokens = [];
  for (var r = 0; r < rawLines.length; r++) {
    var rawLine = rawLines[r].trim();
    if (!rawLine) continue;
    if (/^data:image\//i.test(rawLine)) {
      tokens.push(rawLine);
    } else {
      var commaParts = rawLine.split(",");
      for (var c = 0; c < commaParts.length; c++) {
        tokens.push(commaParts[c].trim());
      }
    }
  }

  var refs = [];
  var seen = {};
  for (var i = 0; i < tokens.length; i++) {
    var line = tokens[i].trim();
    if (!line || line === "-" || line === "—") continue;
    if (isPhotoUrlLine_(line) || extractDriveFileId_(line)) {
      var normalized = line;
      if (/^drive\.google\.com\//i.test(normalized)) {
        normalized = "https://" + normalized;
      }
      var key = getPhotoRefDedupKey_(normalized);
      if (key && !seen[key]) {
        seen[key] = true;
        refs.push(normalized);
      }
    }
  }
  return refs;
}

/**
 * Collects all photo references from a row:
 * - Primary: Column U (schema.COL_FOTO)
 * - Secondary fallback: Any URL-only lines pasted into Column T (schema.COL_KETERANGAN)
 */
function extractPhotoRefsFromRow_(rowArray, schema) {
  if (!rowArray || !schema) return [];
  var combined = [];
  var seen = {};

  function addRefs(list) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var k = getPhotoRefDedupKey_(r);
      if (k && !seen[k]) {
        seen[k] = true;
        combined.push(r);
      }
    }
  }

  if (schema.COL_FOTO && rowArray.length >= schema.COL_FOTO) {
    addRefs(splitPhotoRefs_(rowArray[schema.COL_FOTO - 1]));
  }

  if (schema.COL_KETERANGAN && rowArray.length >= schema.COL_KETERANGAN) {
    var ketVal = String(rowArray[schema.COL_KETERANGAN - 1] || "");
    if (ketVal) {
      var ketLines = ketVal.split(/\r?\n/);
      for (var j = 0; j < ketLines.length; j++) {
        var line = ketLines[j].trim();
        if (isPhotoUrlLine_(line)) {
          addRefs(splitPhotoRefs_(line));
        }
      }
    }
  }

  return combined;
}

/**
 * Merges and deduplicates photo references across multiple rows of an STTPP group.
 */
function mergePhotoRefsFromRows_(rowsArray, schema) {
  if (!rowsArray || !rowsArray.length || !schema) return [];
  var allRefs = [];
  var seen = {};

  for (var r = 0; r < rowsArray.length; r++) {
    var rowRefs = extractPhotoRefsFromRow_(rowsArray[r], schema);
    for (var i = 0; i < rowRefs.length; i++) {
      var ref = rowRefs[i];
      var key = getPhotoRefDedupKey_(ref);
      if (key && !seen[key]) {
        seen[key] = true;
        allRefs.push(ref);
      }
    }
  }
  return allRefs;
}

/**
 * Ensures Column U (Col 21 = "FOTO DOKUMENTASI") exists on the STTP 2026 sheet.
 * Safe to call repeatedly; only writes to the sheet if Column U is not yet configured.
 */
function ensureFotoColumnExists_(sheet) {
  if (!sheet) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return null;
    sheet = getSttpSheet(ss);
  }
  if (!sheet) return null;

  var schema = ensureHybridColumnsExist(sheet);
  if (schema && schema.COL_FOTO > 0) {
    return schema;
  }

  try {
    var lastDataCol = Math.max((schema && schema.COL_KETERANGAN) || 0, (schema && schema.COL_PIC) || 0, (schema && schema.COL_SATUAN) || 0);
    var targetFotoCol = lastDataCol ? (lastDataCol + 1) : 21;
    if (sheet.getMaxColumns() < targetFotoCol) {
      sheet.insertColumnAfter(sheet.getMaxColumns());
    }

    var colHeader = "";
    var scanLimit = Math.max((typeof STTP_START_ROW !== "undefined" ? STTP_START_ROW - 1 : 9), 1);
    var checkVals = sheet.getRange(1, targetFotoCol, scanLimit, 1).getValues();
    for (var cv = 0; cv < checkVals.length; cv++) {
      var cellVal = String(checkVals[cv][0] || "").trim().toUpperCase();
      if (cellVal.indexOf("FOTO") !== -1 || cellVal.indexOf("DOKUMENTASI") !== -1) {
        colHeader = cellVal;
        break;
      }
    }

    if (colHeader === "") {
      var targetHeaderRow = Math.max((typeof STTP_START_ROW !== "undefined" ? STTP_START_ROW - 1 : 9), 1);
      sheet.getRange(targetHeaderRow, targetFotoCol).setValue("FOTO DOKUMENTASI");
      var hRange = sheet.getRange(targetHeaderRow, targetFotoCol, 1, 1);
      hRange.setHorizontalAlignment("center");
      hRange.setVerticalAlignment("middle");
      hRange.setFontWeight("bold");
      hRange.setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID);
      sheet.setColumnWidth(targetFotoCol, 180);
    }
  } catch (e) {
    Logger.log("ensureFotoColumnExists_ note: " + e.message);
  }

  return getSttpColumnSchema(sheet);
}

// ============================================
// SECRET TOKEN & WEB APP URL MANAGEMENT
// ============================================

function getOrCreatePhotoToken_() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(STTPP_PHOTO_TOKEN_PROP_KEY);
  if (!token || String(token).trim() === "") {
    token = Utilities.getUuid().replace(/-/g, "").slice(0, 20);
    props.setProperty(STTPP_PHOTO_TOKEN_PROP_KEY, token);
  }
  return String(token).trim();
}

function sanitizePhotoToken_(raw) {
  return String(raw || "").replace(/^["'\\]+|["'\\]+$/g, "").trim();
}

function assertPhotoToken_(k) {
  var expected = getOrCreatePhotoToken_();
  var provided = sanitizePhotoToken_(k);
  if (!provided || provided !== expected) {
    throw new Error("Link kamera tidak valid atau telah di-reset. Silakan scan QR / minta link terbaru dari spreadsheet STTPP.");
  }
}

function getEffectiveWebAppBaseUrl_() {
  var props = PropertiesService.getScriptProperties();
  var customUrl = String(props.getProperty(STTPP_WEBAPP_URL_PROP_KEY) || "").trim();
  if (customUrl) {
    return customUrl.split("?")[0];
  }
  try {
    var serviceUrl = ScriptApp.getService().getUrl();
    if (serviceUrl) {
      return String(serviceUrl).trim().split("?")[0];
    }
  } catch (e) { }
  return STTPP_DEFAULT_WEBAPP_URL;
}

function getMobileUploadConfig() {
  var token = getOrCreatePhotoToken_();
  var baseUrl = getEffectiveWebAppBaseUrl_();
  var fullUrl = baseUrl ? (baseUrl + "?k=" + encodeURIComponent(token)) : "";
  return {
    token: token,
    baseUrl: baseUrl,
    fullUrl: fullUrl
  };
}

function saveCustomWebAppUrl(customUrl) {
  var clean = String(customUrl || "").trim().split("?")[0];
  var props = PropertiesService.getScriptProperties();
  if (clean) {
    props.setProperty(STTPP_WEBAPP_URL_PROP_KEY, clean);
  } else {
    props.deleteProperty(STTPP_WEBAPP_URL_PROP_KEY);
  }
  return getMobileUploadConfig();
}

function resetPhotoUploadTokenDirect() {
  var props = PropertiesService.getScriptProperties();
  var newToken = Utilities.getUuid().replace(/-/g, "").slice(0, 20);
  props.setProperty(STTPP_PHOTO_TOKEN_PROP_KEY, newToken);
  return getMobileUploadConfig();
}

function resetPhotoUploadToken() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) return;
  var ui = SpreadsheetApp.getUi();
  var resp = ui.alert(
    "🔁 Reset Link & QR Kamera HP Pekerja",
    "Tindakan ini akan mengganti kunci rahasia link kamera HP.\n" +
    "Link atau QR code lama tidak akan bisa digunakan lagi sampai pekerja men-scan QR baru.\n\n" +
    "Lanjutkan reset link kamera?",
    ui.ButtonSet.YES_NO
  );
  if (resp !== ui.Button.YES) return;

  resetPhotoUploadTokenDirect();
  openMobileUploadQrDialog();
}

/**
 * Resolves the NO URUT TAHUN and TAHUN of the currently active cursor row on the STTP sheet
 * so the in-sheet photo upload dialog automatically pre-selects that STTPP document.
 */
function resolveActiveRowSttpForUpload_(sheet, schema) {
  var result = { noUrutTahun: "", tahun: "" };
  if (!sheet || !schema) return result;
  try {
    var lastRow = sheet.getLastRow();
    if (lastRow < STTP_START_ROW) return result;
    var activeCell = sheet.getActiveCell ? sheet.getActiveCell() : null;
    var activeRow = activeCell ? activeCell.getRow() : 0;
    if (activeRow < STTP_START_ROW || activeRow > lastRow) return result;

    var rowVals = sheet.getRange(activeRow, 1, 1, schema.TOTAL_COLS).getValues()[0];
    if (isHeaderOrColnumRow_(rowVals, schema)) return result;

    var rawNoT = String(rowVals[schema.COL_NO_TAHUN - 1] || "").trim();
    var yrVal = resolveRowYear_(rowVals, schema, new Date().getFullYear());
    if (!rawNoT && typeof getPreviousActiveSttpRow === "function") {
      var prev = getPreviousActiveSttpRow(sheet, activeRow + 1, schema);
      if (prev && prev.noUrutTahun) {
        rawNoT = prev.noUrutTahun;
        if (prev.anchorData) {
          yrVal = resolveRowYear_(prev.anchorData, schema, yrVal);
        }
      }
    }
    var mT = rawNoT.match(/^\d+$/);
    if (mT) {
      result.noUrutTahun = String(parseInt(mT[0], 10)).padStart(3, '0');
      result.tahun = String(yrVal || "");
    }
  } catch (e) { }
  return result;
}

/**
 * Opens the STTPP Photo Upload dialog directly inside the Google Spreadsheet UI
 * (same workflow as the phone Web App, pre-selecting the active row's STTPP).
 */
function openSheetPhotoUploadDialog() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
    return;
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  var activeTarget = { noUrutTahun: "", tahun: "" };
  if (sheet) {
    try {
      var schema = ensureFotoColumnExists_(sheet);
      activeTarget = resolveActiveRowSttpForUpload_(sheet, schema);
    } catch (e) { }
  }

  var template = HtmlService.createTemplateFromFile('MobileUpload');
  template.token = getOrCreatePhotoToken_();
  template.initialNo = activeTarget.noUrutTahun || "";
  template.initialTahun = activeTarget.tahun || "";

  var htmlOutput = template.evaluate()
    .setTitle('🖼️ Upload Foto Dokumentasi STTPP')
    .setWidth(1120)
    .setHeight(840);

  SpreadsheetApp.getUi().showModalDialog(htmlOutput, '🖼️ Upload / Tambah Foto Dokumentasi STTPP');
}

function openMobileUploadQrDialog() {
  if (typeof verifyAppSignature !== 'function' || !verifyAppSignature()) {
    SpreadsheetApp.getUi().alert("Integritas sistem gagal: Modul About.gs tidak ditemukan.");
    return;
  }

  try {
    ensureFotoColumnExists_(getSttpSheet());
  } catch (e) { }

  var html = HtmlService.createHtmlOutputFromFile('MobileQrDialog')
    .setWidth(560)
    .setHeight(660);
  SpreadsheetApp.getUi().showModalDialog(html, '📱 Link & QR Kamera HP Pekerja (Upload Foto STTPP)');
}

// ============================================
// GOOGLE APPS SCRIPT WEB APP ENTRYPOINT (doGet)
// ============================================

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var providedKey = sanitizePhotoToken_(params.k);
  var expectedKey = getOrCreatePhotoToken_();

  // Require a valid ?k=... token matching expectedKey so resetting the camera link blocks old/stripped URLs
  if (!providedKey || providedKey !== expectedKey) {
    var deniedHtml = '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Link Kamera Tidak Valid</title>' +
      '<style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f8fafc;color:#1e293b;display:flex;align-items:center;justify-content:center;min-height:92vh;margin:0;padding:16px;}' +
      '.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 22px;max-width:400px;text-align:center;box-shadow:0 4px 16px rgba(15,23,42,0.08);}' +
      '.icon{font-size:44px;margin-bottom:10px;}h1{font-size:18px;margin:0 0 8px 0;color:#dc2626;}p{font-size:14px;line-height:1.5;color:#475569;margin:0;}</style></head>' +
      '<body><div class="card"><div class="icon">🔒</div><h1>Link Kamera Tidak Valid / Kedaluwarsa</h1>' +
      '<p>Silakan minta admin gudang membuka menu <b>⚡ Menu STTPP &rarr; 📱 Link / QR Kamera HP Pekerja</b> di Google Spreadsheet untuk men-scan QR terbaru.</p>' +
      '</div></body></html>';
    return HtmlService.createHtmlOutput(deniedHtml)
      .setTitle("Link Kamera Tidak Valid")
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  var template = HtmlService.createTemplateFromFile('MobileUpload');
  template.token = expectedKey;
  template.initialNo = sanitizePhotoToken_(params.no);
  template.initialTahun = sanitizePhotoToken_(params.th);

  return template.evaluate()
    .setTitle('📸 Kamera Dokumentasi STTPP - PT. Rekaindo Global Jasa')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ============================================
// MOBILE API: LIST RECENT STTPP & UPLOAD PHOTOS
// ============================================

/**
 * Returns true if a sheet row appears to be a table header or sequential column-index row (1, 2, 3...).
 */
function isHeaderOrColnumRow_(row, schema) {
  if (!row || !schema) return false;
  var cNo = String(row[schema.COL_NO - 1] !== undefined && row[schema.COL_NO - 1] !== null ? row[schema.COL_NO - 1] : "").trim();
  var cTgl = String(row[schema.COL_TANGGAL - 1] !== undefined && row[schema.COL_TANGGAL - 1] !== null ? row[schema.COL_TANGGAL - 1] : "").trim();
  var cNoT = String(row[schema.COL_NO_TAHUN - 1] !== undefined && row[schema.COL_NO_TAHUN - 1] !== null ? row[schema.COL_NO_TAHUN - 1] : "").trim();
  var cDesc = String(row[schema.COL_DESKRIPSI - 1] !== undefined && row[schema.COL_DESKRIPSI - 1] !== null ? row[schema.COL_DESKRIPSI - 1] : "").trim();

  // Detect sequential column-index row (1, 2, 3...)
  if (cNo === String(schema.COL_NO) && cTgl === String(schema.COL_TANGGAL) && cNoT === String(schema.COL_NO_TAHUN)) {
    return true;
  }

  var upperNoT = cNoT.toUpperCase();
  var upperDesc = cDesc.toUpperCase();
  if (upperNoT.indexOf("URUT") !== -1 || upperDesc === "DESKRIPSI" || upperDesc.indexOf("DESKRIPSI BARANG") !== -1 || upperDesc.indexOf("NAMA BARANG") !== -1) {
    return true;
  }
  return false;
}

/**
 * Returns the latest STTPP documents (up to 40) for workers to pick on their phones.
 */
function getSttpListForMobile(k, query) {
  assertPhotoToken_(k);

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getSttpSheet(ss);
  if (!sheet) return [];

  var schema = ensureFotoColumnExists_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) return [];

  var numRows = lastRow - STTP_START_ROW + 1;
  var values = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();
  var q = String(query || "").trim().toLowerCase();

  var groups = [];
  var groupMap = {};
  var lastDate = null;
  var currentGroup = null;

  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    if (isHeaderOrColnumRow_(row, schema)) continue;

    if (isValidDateObj(row[schema.COL_TANGGAL - 1])) {
      lastDate = row[schema.COL_TANGGAL - 1];
    }

    var rawNoTahun = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    var rawDesc = String(row[schema.COL_DESKRIPSI - 1] || "").trim();
    var rawKode = schema.COL_KODE ? String(row[schema.COL_KODE - 1] || "").trim() : "";

    if (!rawNoTahun && !rawDesc && !rawKode) continue;

    var rowItems = parseRowIntoMaterialItems(row, schema);
    var rowPhotos = extractPhotoRefsFromRow_(row, schema);

    if (rawNoTahun) {
      var mT = rawNoTahun.match(/^\d+$/);
      if (!mT) continue;
      var normNoT = String(parseInt(mT[0], 10)).padStart(3, '0');
      var yrVal = resolveRowYear_(row, schema, new Date().getFullYear());
      var grpKey = normNoT + "_" + yrVal;

      if (groupMap.hasOwnProperty(grpKey)) {
        currentGroup = groupMap[grpKey];
      } else {
        var meta = {
          tanggalRaw: row[schema.COL_TANGGAL - 1] || lastDate,
          noUrutTahun: normNoT,
          noUrutBulan: row[schema.COL_NO_BULAN - 1],
          kodePejabat: row[schema.COL_PEJABAT - 1],
          kodeType: row[schema.COL_TYPE - 1],
          unit: row[schema.COL_UNIT - 1],
          bulan: row[schema.COL_BULAN - 1],
          tahun: yrVal,
          proyek: row[schema.COL_PROYEK - 1],
          ket: schema.COL_KET ? row[schema.COL_KET - 1] : "STTP",
          pic: row[schema.COL_PIC - 1]
        };
        var label = formatSttppNumber(meta);
        var tglShort = isValidDateObj(meta.tanggalRaw)
          ? Utilities.formatDate(meta.tanggalRaw, getCachedScriptTimeZone(), "dd/MM/yyyy")
          : formatTanggalIndonesia(meta.tanggalRaw, meta.bulan, meta.tahun);

        currentGroup = {
          noUrutTahun: normNoT,
          tahun: yrVal,
          label: label,
          tanggal: tglShort,
          proyek: String(meta.proyek || "All").trim(),
          pic: String(meta.pic || "-").trim(),
          items: [],
          photoRefs: [],
          sheetRow: STTP_START_ROW + r
        };
        groupMap[grpKey] = currentGroup;
        groups.push(currentGroup);
      }
    }

    if (currentGroup) {
      for (var i = 0; i < rowItems.length; i++) {
        currentGroup.items.push(rowItems[i]);
      }
      for (var p = 0; p < rowPhotos.length; p++) {
        if (currentGroup.photoRefs.indexOf(rowPhotos[p]) === -1) {
          currentGroup.photoRefs.push(rowPhotos[p]);
        }
      }
    }
  }

  var results = [];
  for (var g = groups.length - 1; g >= 0; g--) {
    var grp = groups[g];
    if (!grp.items || grp.items.length === 0) continue;

    var previewList = [];
    var allItemSearchText = "";
    for (var m = 0; m < grp.items.length; m++) {
      var itm = grp.items[m];
      var summary = (itm.kode ? (itm.kode + " - ") : "") + (itm.deskripsiSpesifikasi || "") + " (" + (itm.qty || 1) + " " + (itm.satuan || "Pcs") + ")";
      if (previewList.length < 4) previewList.push(summary);
      allItemSearchText += " " + summary.toLowerCase();
    }

    if (q) {
      var hay = (grp.noUrutTahun + " " + parseInt(grp.noUrutTahun, 10) + " " + grp.label + " " + grp.proyek + " " + grp.pic + " " + grp.tanggal + allItemSearchText).toLowerCase();
      if (hay.indexOf(q) === -1) continue;
    }

    results.push({
      noUrutTahun: grp.noUrutTahun,
      tahun: grp.tahun,
      label: grp.label,
      tanggal: grp.tanggal,
      proyek: grp.proyek,
      pic: grp.pic,
      itemCount: grp.items.length,
      itemsPreview: previewList,
      photoCount: grp.photoRefs.length
    });

    if (results.length >= 40) break;
  }

  return results;
}

/**
 * Finds the first spreadsheet row (anchor row) matching (noUrutTahun, tahun).
 */
function findSttpAnchorRow_(sheet, schema, targetNoUrutTahun, targetTahun) {
  var lastRow = sheet.getLastRow();
  if (lastRow < STTP_START_ROW) return null;

  var qNoClean = String(targetNoUrutTahun || "").trim();
  var mTarget = qNoClean.match(/\d+/);
  var targetInt = mTarget ? parseInt(mTarget[0], 10) : NaN;
  var targetYrInt = parseInt(targetTahun, 10);

  var numRows = lastRow - STTP_START_ROW + 1;
  var allValues = sheet.getRange(STTP_START_ROW, 1, numRows, schema.TOTAL_COLS).getValues();

  var fallbackMatch = null;
  for (var r = allValues.length - 1; r >= 0; r--) {
    var row = allValues[r];
    if (isHeaderOrColnumRow_(row, schema)) continue;
    var rawNoT = String(row[schema.COL_NO_TAHUN - 1] || "").trim();
    if (!rawNoT) continue;

    var mRow = rawNoT.match(/\d+/);
    var rowInt = mRow ? parseInt(mRow[0], 10) : NaN;
    var isNoMatch = (rawNoT.toLowerCase() === qNoClean.toLowerCase()) ||
                    (!isNaN(targetInt) && !isNaN(rowInt) && targetInt === rowInt);

    if (!isNoMatch) continue;

    var rowYr = resolveRowYear_(row, schema, new Date().getFullYear());
    // Walk up if multiple contiguous rows share the same NO URUT TAHUN
    var anchorIdx = r;
    while (anchorIdx > 0) {
      var prevNoT = String(allValues[anchorIdx - 1][schema.COL_NO_TAHUN - 1] || "").trim();
      var mPrev = prevNoT.match(/\d+/);
      var prevInt = mPrev ? parseInt(mPrev[0], 10) : NaN;
      var prevYr = resolveRowYear_(allValues[anchorIdx - 1], schema, rowYr);
      if (prevNoT && ((prevNoT === rawNoT) || (!isNaN(rowInt) && prevInt === rowInt)) && prevYr === rowYr) {
        anchorIdx--;
      } else {
        break;
      }
    }

    var anchorRow = allValues[anchorIdx];
    var label = formatSttppNumber({
      noUrutTahun: anchorRow[schema.COL_NO_TAHUN - 1],
      noUrutBulan: anchorRow[schema.COL_NO_BULAN - 1],
      kodePejabat: anchorRow[schema.COL_PEJABAT - 1],
      kodeType: anchorRow[schema.COL_TYPE - 1],
      unit: anchorRow[schema.COL_UNIT - 1],
      bulan: anchorRow[schema.COL_BULAN - 1],
      tahun: rowYr,
      ket: schema.COL_KET ? anchorRow[schema.COL_KET - 1] : "STTP"
    });

    var candidate = {
      row: STTP_START_ROW + anchorIdx,
      noUrutTahun: String(anchorRow[schema.COL_NO_TAHUN - 1]).trim(),
      tahun: rowYr,
      label: label,
      rowData: anchorRow
    };

    if (!isNaN(targetYrInt) && rowYr === targetYrInt) {
      return candidate;
    }
    if (!fallbackMatch) {
      fallbackMatch = candidate;
    }
  }

  return fallbackMatch;
}

/**
 * Gets or creates the Google Drive folder `Foto_STTPP/<tahun>` next to the spreadsheet (or in Root Drive).
 */
function getPhotoFolder_(tahun) {
  var yrStr = String(parseInt(tahun, 10) || new Date().getFullYear());
  var propKey = "STTPP_PHOTO_FOLDER_" + yrStr;
  var props = PropertiesService.getScriptProperties();
  var cachedFolderId = props.getProperty(propKey);

  if (cachedFolderId) {
    try {
      var existing = DriveApp.getFolderById(cachedFolderId);
      if (existing && !existing.isTrashed()) return existing;
    } catch (e) { }
  }

  var parentFolder = null;
  try {
    var ssId = SpreadsheetApp.getActiveSpreadsheet().getId();
    var ssFile = DriveApp.getFileById(ssId);
    var parents = ssFile.getParents();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
  } catch (e) { }

  if (!parentFolder) {
    parentFolder = DriveApp.getRootFolder();
  }

  var rootPhotoFolder = null;
  var rootIter = parentFolder.getFoldersByName("Foto_STTPP");
  if (rootIter.hasNext()) {
    rootPhotoFolder = rootIter.next();
  } else {
    rootPhotoFolder = parentFolder.createFolder("Foto_STTPP");
  }

  var yearFolder = null;
  var yrIter = rootPhotoFolder.getFoldersByName(yrStr);
  if (yrIter.hasNext()) {
    yearFolder = yrIter.next();
  } else {
    yearFolder = rootPhotoFolder.createFolder(yrStr);
  }

  try {
    props.setProperty(propKey, yearFolder.getId());
  } catch (e) { }

  return yearFolder;
}

/**
 * Converts a base64 dataUrl ("data:image/jpeg;base64,...") into a Google Apps Script Blob.
 */
function dataUrlToBlob_(dataUrl, filename) {
  var str = String(dataUrl || "").trim();
  var match = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) {
    throw new Error("Format data gambar tidak valid (harus berupa image base64).");
  }
  var mimeType = match[1].toLowerCase();
  var b64Data = match[2].replace(/\s/g, "");
  var approxBytes = Math.floor((b64Data.length * 3) / 4);
  if (approxBytes > STTPP_MAX_PHOTO_BYTES) {
    throw new Error("Ukuran foto melebihi batas maksimum 8 MB.");
  }
  var bytes = Utilities.base64Decode(b64Data);
  return Utilities.newBlob(bytes, mimeType, filename);
}

/**
 * Builds a clean filename for Drive storage, e.g. "STTPP_598.04_2026_20261109-151500_1.jpg"
 */
function buildPhotoFileName_(sttppLabel, seqNum) {
  var cleanLabel = String(sttppLabel || "STTPP")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  var stamp = Utilities.formatDate(new Date(), getCachedScriptTimeZone(), "yyyyMMdd-HHmmss");
  return "STTPP_" + cleanLabel + "_" + stamp + "_" + seqNum + ".jpg";
}

/**
 * Uploads 1..6 compressed photos to Google Drive and appends their links to Column U of the target STTPP row.
 * Used by both MobileUpload.html (phone camera) and PrintSTTPP.html (PC Ctrl+V / drag-drop save).
 */
function uploadSttpPhotos(k, payload) {
  assertPhotoToken_(k);
  if (!payload || !payload.noUrutTahun) {
    throw new Error("Nomor STTPP tujuan belum dipilih.");
  }
  if (!Array.isArray(payload.photos) || payload.photos.length === 0) {
    throw new Error("Tidak ada foto yang dikirim.");
  }
  if (payload.photos.length > STTPP_MAX_UPLOAD_BATCH) {
    throw new Error("Maksimal " + STTPP_MAX_UPLOAD_BATCH + " foto per pengiriman.");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = getSttpSheet(ss);
    if (!sheet) {
      throw new Error('Sheet "' + STTP_SHEET_NAME + '" tidak ditemukan.');
    }

    var schema = ensureFotoColumnExists_(sheet);
    var anchor = findSttpAnchorRow_(sheet, schema, payload.noUrutTahun, payload.tahun);
    if (!anchor) {
      throw new Error("Dokumen STTPP Nomor " + payload.noUrutTahun + " (" + (payload.tahun || "") + ") tidak ditemukan di spreadsheet.");
    }

    var folder = getPhotoFolder_(anchor.tahun);
    var existingRefs = extractPhotoRefsFromRow_(anchor.rowData, schema);
    var startSeq = existingRefs.length + 1;
    var uploader = String(payload.uploader || "Pekerja").trim() || "Pekerja";
    var newUrls = [];

    for (var i = 0; i < payload.photos.length; i++) {
      var p = payload.photos[i];
      var dUrl = (typeof p === "string") ? p : (p && p.dataUrl ? p.dataUrl : "");
      if (!dUrl) continue;

      var fname = buildPhotoFileName_(anchor.noUrutTahun + "_" + anchor.tahun, startSeq + i);
      var blob = dataUrlToBlob_(dUrl, fname);
      var file = folder.createFile(blob);
      file.setDescription("Dokumentasi STTPP " + anchor.label + " | Diupload oleh: " + uploader);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) { }
      newUrls.push(file.getUrl());
    }

    var cell = sheet.getRange(anchor.row, schema.COL_FOTO);
    var currentCellRefs = splitPhotoRefs_(cell.getValue());
    var merged = currentCellRefs.slice();
    var seen = {};
    for (var c = 0; c < merged.length; c++) {
      seen[getPhotoRefDedupKey_(merged[c])] = true;
    }
    for (var u = 0; u < newUrls.length; u++) {
      var uKey = getPhotoRefDedupKey_(newUrls[u]);
      if (uKey && !seen[uKey]) {
        seen[uKey] = true;
        merged.push(newUrls[u]);
      }
    }

    cell.setValue(merged.join(", ")).setWrap(true);
    SpreadsheetApp.flush();

    return {
      success: true,
      saved: newUrls.length,
      totalPhotos: merged.length,
      row: anchor.row,
      label: anchor.label,
      urls: newUrls
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Resolves up to `maxCount` photo URLs/Drive links into base64 data URLs (or thumbnail URLs)
 * so PrintSTTPP.html renders them reliably without third-party cookie / Drive permission issues.
 */
function resolvePhotosForPrint_(refs, maxCount) {
  if (!refs || !refs.length) return [];
  var limit = maxCount || STTPP_MAX_PRINT_PHOTOS;
  var resolved = [];
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
  } catch (e) { }

  for (var i = 0; i < refs.length && resolved.length < limit; i++) {
    var ref = String(refs[i] || "").trim();
    if (!ref) continue;

    if (/^data:image\//i.test(ref)) {
      resolved.push({
        src: ref,
        driveUrl: "",
        name: "Foto " + (resolved.length + 1)
      });
      continue;
    }

    var fileId = extractDriveFileId_(ref);
    if (fileId) {
      var cacheKey = "STTPP_PHOTO_B64_" + fileId;
      if (cache) {
        try {
          var cachedDataUrl = cache.get(cacheKey);
          if (cachedDataUrl) {
            resolved.push({
              src: cachedDataUrl,
              driveUrl: ref,
              name: "Foto " + (resolved.length + 1)
            });
            continue;
          }
        } catch (ce) { }
      }

      try {
        var file = DriveApp.getFileById(fileId);
        var size = file.getSize();
        if (size <= 4 * 1024 * 1024) {
          var blob = file.getBlob();
          var mime = blob.getContentType() || "image/jpeg";
          var b64 = Utilities.base64Encode(blob.getBytes());
          var dataUrl = "data:" + mime + ";base64," + b64;
          if (cache && dataUrl.length < 95000) {
            try {
              cache.put(cacheKey, dataUrl, 21600);
            } catch (putErr) { }
          }
          resolved.push({
            src: dataUrl,
            driveUrl: ref,
            name: file.getName() || ("Foto " + (resolved.length + 1))
          });
        } else {
          resolved.push({
            src: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1200",
            driveUrl: ref,
            name: file.getName() || ("Foto " + (resolved.length + 1))
          });
        }
      } catch (driveErr) {
        Logger.log("resolvePhotosForPrint_ Drive read note (" + fileId + "): " + driveErr.message);
        resolved.push({
          src: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1200",
          driveUrl: ref,
          name: "Foto " + (resolved.length + 1)
        });
      }
    } else if (/^https?:\/\//i.test(ref)) {
      resolved.push({
        src: ref,
        driveUrl: ref,
        name: "Foto " + (resolved.length + 1)
      });
    }
  }

  return resolved;
}

