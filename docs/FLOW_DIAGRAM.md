---
title: STTPP 2026 — System Flow Diagrams
tags:
  - sttp
  - flowchart
  - mermaid
  - architecture
  - google-apps-script
updated: 2026-12-22
---

# STTPP 2026 — System Flow Diagrams

| # | Diagram | Type | Scope |
| :---: | :--- | :--- | :--- |
| 1 | [[#1. Master End-to-End System Architecture]] | `flowchart TD` | Full ecosystem: UI surfaces, HTML modals, GAS V8 engine, Sheets, Drive, Caches |
| 2 | [[#2. Startup, Integrity Gate & Menu Dispatch]] | `flowchart TD` | `onOpen()`, SHA-256 `verifyAppSignature()`, menu tree, sheet self-check |
| 3 | [[#3. Dynamic Column Schema Detection & Self-Healing Migration]] | `flowchart TD` | `getSttpColumnSchema()`, `cleanupDuplicateColumns()`, hybrid/foto migration, Col U guard |
| 4 | [[#4. Real-Time onEdit(e) In-Memory Engine]] | `flowchart TD` | Multi-row & single-row triggers, Cases A–F, auto-collapse/expand, group sync |
| 5 | [[#5. Segmented Auto-Numbering, Period Reset & Master Template]] | `flowchart TD` | `MasterSTTPP.html`, `PropertiesService`, year/month reset rules, `formatSttppNumber()` |
| 6 | [[#6. STTPP Row Lifecycle State Machine]] | `stateDiagram-v2` | Empty, Single-Item, Expanded Multi-Row, and Collapsed Multiline transitions |
| 7 | [[#7. Multi-Tier Material & Log Kedatangan Lookup Engine]] | `flowchart TD` | 5-tier cascade: RAM -> ScriptCache -> DataBase/CSV -> Log Kedatangan -> STTP History |
| 8 | [[#8. Multi-Item Input Form Workflow]] | `sequenceDiagram` | `SttpForm.html` -> `Code.gs` -> `STTPn.gs` -> `'STTP 2026'` -> `PrintSTTPP.html` |
| 9 | [[#9. Photo Documentation Pipeline]] | `flowchart TD` | QR/Token auth, Phone Web App, In-Sheet Dialog, PC Paste, `LockService`, Drive & Col U |
| 10 | [[#10. Print Engine, Smart Chip Resolution & Landscape Rendering]] | `flowchart TD` | `printSttpM`/`printSttpBlank`, 4-stage Smart Chip extraction, Base64/thumb, A4 print |
| 11 | [[#11. Maintenance, Migration & Editor-Only Admin Flows]] | `flowchart TD` | `fixFormat()`, `migrateAndSplitMultilineSttp()`, `expandActiveSttpRow()`, `DummyData.gs`, `ClearData.gs` |
| 12 | [[#12. Local Dev, Integrity Sealing, Testing & Clasp Deployment]] | `flowchart LR` | `seal_integrity.mjs`, local VM & HTML tests, `clasp push`, GAS V8 runtime config |

## 1. Master End-to-End System Architecture

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef html fill:#0f766e,stroke:#5eead4,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef cache fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef ext fill:#475569,stroke:#cbd5e1,color:#ffffff,stroke-width:1.5px

    subgraph SG_SURFACES["User Surfaces & Entry Points"]
        U_SHEET["Google Sheets UI<br/>Manual Cell Edit & Custom Menus"]:::ui
        U_PHONE["Warehouse Worker Phone Browser<br/>Web App GET /exec?k=TOKEN"]:::ui
        U_PC["PC Office Print Preview<br/>Ctrl+V / Drag-Drop / Print"]:::ui
        U_ADMIN["Apps Script Editor Toolbar<br/>Manual Admin Run Only"]:::ui
        U_DEV["Local Developer CLI<br/>npm scripts & sync-gas.ps1"]:::ui
    end

    subgraph SG_HTML["HTML Interfaces (gas/*.html)"]
        H_FORM["SttpForm.html<br/>780x680 Multi-Item Modal"]:::html
        H_MASTER["MasterSTTPP.html<br/>580x560 Number Format Modal"]:::html
        H_PRINT["PrintSTTPP.html<br/>1200x840 A4 Landscape Print Modal"]:::html
        H_QR["MobileQrDialog.html<br/>560x660 QR & Share Modal"]:::html
        H_MOBILE["MobileUpload.html<br/>Camera / Gallery / Paste Uploader"]:::html
        H_ABOUT["AboutDialog.html<br/>580x620 Author & Seal Modal"]:::html
        H_TUTORIAL["SpreadsheetTutorialDialog.html<br/>860x650 Handbook Modal"]:::html
    end

    subgraph SG_ENGINE["Google Apps Script V8 Engine (gas/*.gs)"]
        G_ABOUT["About.gs<br/>verifyAppSignature() SHA-256 Gate"]:::gas
        G_CODE["Code.gs<br/>onOpen(), Settings, Lookup, Logo, openPrintView()"]:::gas
        G_STTPN["STTPn.gs<br/>onEdit(e), Schema, Numbering, Pack/Parse, Print, Submit"]:::gas
        G_PHOTO["Photo.gs<br/>doGet(e), Token Auth, Smart Chip & Drive Upload"]:::gas
        G_FIX["FixFormat.gs<br/>fixFormat(), migrateAndSplit(), expandActiveSttpRow()"]:::gas
        G_DUMMY["DummyData.gs<br/>generateDummySttpData() Vocabulary Harvester"]:::gas
        G_CLEAR["ClearData.gs<br/>clearAllSttpData() & clearAllSttpPhotosOnly()"]:::gas
    end

    subgraph SG_DATA["Storage, Cache & External Services"]
        D_STTP[("Sheet 'STTP 2026'<br/>Row 10+, Dynamic 18-21 Cols A-U")]:::data
        D_DB[("Sheet 'DataBase'<br/>Row 5+, Cols B-E via IMPORTRANGE")]:::data
        D_LOG[("Sheet 'Log Kedatangan'<br/>Row 3+, Cols A-N via IMPORTRANGE")]:::data
        D_EXT[("External Master Sheet '1NJZ6D...'<br/>IMPORTRANGE + Public CSV Fallback")]:::ext
        D_PROPS[("PropertiesService<br/>DocProps: Master Settings<br/>ScriptProps: Token, URL, Folder, Logo")]:::cache
        D_CACHE[("CacheService.getScriptCache()<br/>Material Chunks, Chips, Photo B64, Logos")]:::cache
        D_LOCK["LockService.getScriptLock()<br/>25s Mutex for Photo Writes"]:::cache
        D_DRIVE[("Google DriveApp<br/>Foto_STTPP/'year' + Logo Assets")]:::data
        D_SAPI["Google Sheets API v4<br/>chipRuns & textFormatRuns"]:::ext
        D_WEB["External Web Helpers<br/>api.qrserver.com & wa.me"]:::ext
    end

    U_SHEET -->|"onOpen / Menu Click"| G_CODE
    U_SHEET -->|"Cell Edit Trigger"| G_STTPN
    U_PHONE -->|"HTTPS ?k=TOKEN"| G_PHOTO
    U_ADMIN --> G_DUMMY
    U_ADMIN --> G_CLEAR
    U_DEV -->|"clasp push"| SG_ENGINE

    G_CODE -->|"Verify Gate"| G_ABOUT
    G_STTPN -->|"Verify Gate"| G_ABOUT
    G_PHOTO -->|"Verify Gate"| G_ABOUT
    G_FIX -->|"Verify Gate"| G_ABOUT

    G_CODE --> H_FORM
    G_CODE --> H_MASTER
    G_CODE --> H_PRINT
    G_CODE --> H_ABOUT
    G_CODE --> H_TUTORIAL
    G_PHOTO --> H_QR
    G_PHOTO --> H_MOBILE

    H_FORM -->|"google.script.run"| G_CODE
    H_FORM -->|"submitSttpForm()"| G_STTPN
    H_MASTER -->|"get/saveMasterSettings()"| G_CODE
    H_QR -->|"getMobileUploadConfig() / reset"| G_PHOTO
    H_MOBILE -->|"getSttpListForMobile() / uploadSttpPhotos()"| G_PHOTO
    U_PC --> H_PRINT
    H_PRINT -->|"uploadSttpPhotos() PC Paste/Drop"| G_PHOTO

    G_STTPN <-->|"Batch Read/Write Cols A-T"| D_STTP
    G_FIX <-->|"Collapse / Split / Format"| D_STTP
    G_DUMMY -->|"Append Test Rows (Excl. Col U)"| D_STTP
    G_CLEAR -->|"Clear Rows 10+ / Col U"| D_STTP
    G_CLEAR -->|"Trash Files"| D_DRIVE

    G_CODE <-->|"Read/Write"| D_PROPS
    G_PHOTO <-->|"Token, URL, Folder IDs"| D_PROPS
    G_CODE <-->|"6h TTL Chunks"| D_CACHE
    G_PHOTO <-->|"Chips, Filenames, Photo B64"| D_CACHE

    G_CODE --> D_DB
    G_CODE --> D_LOG
    D_DB -.->|"IMPORTRANGE"| D_EXT
    D_LOG -.->|"IMPORTRANGE"| D_EXT
    G_CODE -.->|"UrlFetch CSV Fallback"| D_EXT

    G_PHOTO -->|"Acquire Lock"| D_LOCK
    G_PHOTO <-->|"Create & Read Photos"| D_DRIVE
    G_PHOTO <-->|"Update Col U Links"| D_STTP
    G_PHOTO -->|"Resolve Smart Chips"| D_SAPI
    H_QR -.->|"QR Image & Share"| D_WEB
```

## 2. Startup, Integrity Gate & Menu Dispatch

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#991b1b,stroke:#fca5a5,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    E_OPEN(["Spreadsheet Open<br/>onOpen() in Code.gs"]):::ui --> V_START["verifyAppSignature()<br/>in About.gs"]:::gas

    V_START --> V_RAM{"_cachedIntegrityVerified<br/>!== null?"}:::decision
    V_RAM -->|"Yes (Cached Result)"| V_RET{"Cached Value<br/>=== true?"}:::decision
    V_RAM -->|"No"| V_CFG{"typeof ABOUT_CONFIG<br/>!== 'undefined'?"}:::decision

    V_CFG -->|"No"| V_FAIL["Cache false & Log<br/>'ABOUT_CONFIG undefined'"]:::guard
    V_CFG -->|"Yes"| V_SEED["_decodeSeedChunks(_SYSTEM_SEAL._M_SEED)<br/>13 Hex Chunks -> Salt String"]:::gas
    V_SEED --> V_PAY["Build Normalized Payload:<br/>secret::AUTHOR|INSTITUTION|FACULTY|APP_NAME|YEAR::secret"]:::gas
    V_PAY --> V_HASH["_computeSha256Hex(metaPayload)<br/>Utilities.DigestAlgorithm.SHA_256"]:::gas
    V_HASH --> V_CMP{"metaHash ===<br/>EXPECTED_META_SEAL?"}:::decision
    V_CMP -->|"No"| V_FAIL2["Cache false & Log<br/>'Metadata integrity mismatch'"]:::guard
    V_CMP -->|"Yes"| V_TPL{"HtmlService.createTemplateFromFile<br/>('AboutDialog') succeeds?"}:::decision
    V_TPL -->|"No / Throws"| V_FAIL3["Cache false & Log<br/>'AboutDialog template missing'"]:::guard
    V_TPL -->|"Yes"| V_OK["Set _cachedIntegrityVerified = true"]:::gas

    V_FAIL --> G_ABORT(["Abort onOpen()<br/>Menus Not Created"])
    V_FAIL2 --> G_ABORT
    V_FAIL3 --> G_ABORT
    V_RET -->|"No"| G_ABORT
    V_RET -->|"Yes"| M_BUILD
    V_OK --> M_BUILD

    M_BUILD["Build UI Menus via SpreadsheetApp.getUi()"]:::gas --> M_MAIN & M_QUICK & S_CHECK

    subgraph SG_MENUS["Custom Spreadsheet Menus"]
        M_MAIN["Menu: 'Menu STTPP'"]:::ui
        M_MAIN --> A_PRINT["Cetak Dokumen STTPP -> printSttpM()"]:::gas
        M_MAIN --> A_FORM["Buat / Input STTPP Baru -> openSttpForm()"]:::gas
        M_MAIN --> A_BLANK["Cetak Lembar STTPP Kosong -> printSttpBlank()"]:::gas
        M_MAIN --> A_UP_SH["Upload Foto di Sheet -> openSheetPhotoUploadDialog()"]:::gas
        M_MAIN --> A_QR["Link / QR Kamera HP -> openMobileUploadQrDialog()"]:::gas
        M_MAIN --> A_RST["Reset Link Kamera -> resetPhotoUploadToken()"]:::gas

        M_MAIN --> SM_MASTER["Submenu: Master Data & Konfigurasi"]:::ui
        SM_MASTER --> A_MNUM["Pengaturan Format Nomor -> openMasterSttp()"]:::gas
        SM_MASTER --> A_IMP_DB["Setup IMPORTRANGE DataBase -> setupMaterialDatabaseImportRange()"]:::gas
        SM_MASTER --> A_IMP_LOG["Setup IMPORTRANGE Log Kedatangan -> setupLogKedatanganImportRange()"]:::gas

        M_MAIN --> SM_MAINT["Submenu: Pemeliharaan & Format"]:::ui
        SM_MAINT --> A_LAST["Loncat ke Baris Terakhir -> goToLatestRow()"]:::gas
        SM_MAINT --> A_NEXT["Loncat ke Baris Kosong -> goToNextEmptyRow()"]:::gas
        SM_MAINT --> A_FIX["Fix Format (Collapse Multiline) -> fixFormat()"]:::gas
        SM_MAINT --> A_EXP["Pecah Baris Aktif -> expandActiveSttpRow()"]:::gas
        SM_MAINT --> A_MIG["Bulk Split Multiline -> migrateAndSplitMultilineSttp()"]:::gas
        SM_MAINT --> A_CLN["Bersihkan Baris Kosong -> cleanOrphanedRows()"]:::gas
        SM_MAINT --> A_DUP["Bersihkan Kolom Duplikat -> runCleanupDuplicateColumnsUi()"]:::gas
        SM_MAINT --> A_SMP["Generate Data Uji -> generateSampleSttpDataUi()"]:::gas

        M_MAIN --> SM_HELP["Submenu: Bantuan & Informasi"]:::ui
        SM_HELP --> A_TUT["Panduan Penggunaan -> openSpreadsheetTutorialDialog()"]:::gas
        SM_HELP --> A_ABT["Tentang Sistem & Developer -> openAboutDialog()"]:::gas

        M_QUICK["Standalone Menu: 'Baris Terakhir'"]:::ui
        M_QUICK --> Q_LAST["Loncat ke Baris Terakhir -> goToLatestRow()"]:::gas
        M_QUICK --> Q_NEXT["Loncat ke Baris Baru Kosong -> goToNextEmptyRow()"]:::gas
        M_QUICK --> Q_EXP["Pecah / Edit Ulang STTPP Terakhir -> expandActiveSttpRow()"]:::gas
    end

    subgraph SG_STARTUP_REPAIR["Automatic Sheet Self-Check on Open"]
        S_CHECK["getSttpSheet()"]:::gas --> S_HAS{"Sheet found?"}:::decision
        S_HAS -->|"No"| S_END(["Skip Self-Check"])
        S_HAS -->|"Yes"| S_FOTO["ensureFotoColumnExists_(sheet)<br/>Ensure ITEM, KODE & Col U Exist"]:::data
        S_FOTO --> S_COLA["repairColASequentialNumbers(sheet, schema)<br/>Fix Sequential Ints 1, 2, 3... & Blank Empty Rows"]:::data
        S_COLA --> S_ROW3{"STTP_COLNUM_ROW > 0?"}:::decision
        S_ROW3 -->|"No (0 = Disabled)"| S_DONE(["Rows 1-9 Left Untouched"])
        S_ROW3 -->|"Yes"| S_R3EXEC["repairRow3ColumnNumbers(sheet, schema)"]:::data
    end
```

## 3. Dynamic Column Schema Detection & Self-Healing Migration

```mermaid
flowchart TD
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#991b1b,stroke:#fca5a5,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    START(["getSttpColumnSchema(sheet)"]):::gas --> HAS_SH{"sheet != null?"}:::decision
    HAS_SH -->|"No"| FALLBACK["Return legacyFallbackSchema<br/>18 Cols (A-R), isMigrated: false"]:::data
    HAS_SH -->|"Yes"| SCAN["Scan Rows 1..(STTP_START_ROW - 1)<br/>Up to min(max(lastCol, 18), 30) Columns"]:::gas

    SCAN --> JOIN["Join Non-Empty Texts per Column<br/>Convert to UPPERCASE"]:::gas
    JOIN --> MATCH["Keyword Matching per Column Index:<br/>NO -> COL_NO | TANGGAL/DATE -> COL_TANGGAL<br/>URUT TAHUN -> COL_NO_TAHUN | URUT BULAN -> COL_NO_BULAN<br/>PEJABAT -> COL_PEJABAT | TYPE/TIPE -> COL_TYPE<br/>UNIT (excl COMMUNITY) -> COL_UNIT | BULAN -> COL_BULAN<br/>TAHUN -> COL_TAHUN | PROYEK -> COL_PROYEK<br/>KET (excl KETERANGAN/PAKET) -> COL_KET | PIC -> COL_PIC<br/>ITEM -> COL_ITEM | KODE (excl PEJABAT/TYPE) -> COL_KODE<br/>DESKRIPSI/NAMA BARANG -> COL_DESKRIPSI<br/>KERETA/TRAINSET -> COL_KERETA | QTY/JUMLAH -> COL_QTY<br/>TOTAL -> COL_TOTAL | SATUAN/UOM -> COL_SATUAN<br/>KETERANGAN/REMARK/NOTE -> COL_KETERANGAN<br/>FOTO/DOKUMENTASI/PHOTO -> COL_FOTO"]:::gas

    MATCH --> FOUND_KEY{"COL_DESKRIPSI or<br/>COL_NO_TAHUN found?"}:::decision
    FOUND_KEY -->|"No"| FALLBACK
    FOUND_KEY -->|"Yes"| CALC["Compute Flags:<br/>isMigrated = Boolean(COL_ITEM && COL_KODE)<br/>hasKet = Boolean(COL_KET)<br/>picBeforeItem = COL_PIC < COL_DESKRIPSI<br/>TOTAL_COLS = maxFoundCol or (21/20/18)"]:::gas

    CALC --> SCHEMA_OUT(["Return Dynamic Schema Object"])

    subgraph SG_HYBRID["ensureHybridColumnsExist(sheet)"]
        EH_START(["Entry"]) --> EH_DUP["cleanupDuplicateColumns(sheet)<br/>Scan Header for Multiple ITEM/KODE Cols"]:::gas
        EH_DUP --> EH_DUP_CHK{"itemCols >= 2 AND<br/>kodeCols >= 2?"}:::decision
        EH_DUP_CHK -->|"Yes (Cols 12-15 or 13-14)"| EH_DEL["sheet.deleteColumns(13, 2)<br/>Normalize Col 12 Header to 'ITEM'<br/>Merge Row 1-2 Vertically"]:::data
        EH_DUP_CHK -->|"No"| EH_GET["schema = getSttpColumnSchema(sheet)"]:::gas
        EH_DEL --> EH_GET
        EH_GET --> EH_MIG{"schema.isMigrated or<br/>(COL_ITEM > 0 && COL_KODE > 0)?"}:::decision
        EH_MIG -->|"Yes"| EH_RET(["Return Existing Schema"])
        EH_MIG -->|"No"| EH_RESCAN{"foundItem OR foundKode<br/>anywhere in headers?"}:::decision
        EH_RESCAN -->|"Yes (Safety Guard)"| EH_RET
        EH_RESCAN -->|"No (Both Absent)"| EH_INS["insertPos = COL_DESKRIPSI or 12<br/>sheet.insertColumnsBefore(insertPos, 2)<br/>Headers: 'ITEM' (55px) & 'KODE MATERIAL' (150px)<br/>Merge Row 1-2, Center/Bold/Solid Borders"]:::data
        EH_INS --> EH_REBUILD(["Return Updated Schema"])
    end

    subgraph SG_FOTO["ensureFotoColumnExists_(sheet) & Write Guard"]
        EF_START(["Entry"]) --> EF_HYB["schema = ensureHybridColumnsExist(sheet)"]:::gas
        EF_HYB --> EF_CHK{"schema.COL_FOTO > 0?"}:::decision
        EF_CHK -->|"Yes"| EF_DONE(["Return Schema with COL_FOTO"])
        EF_CHK -->|"No"| EF_POS["targetFotoCol = max(KETERANGAN, PIC, SATUAN) + 1<br/>or 21"]:::gas
        EF_POS --> EF_ADD["Insert Column if maxCols < targetFotoCol<br/>Write 'FOTO DOKUMENTASI' in Row 9<br/>Center/Bold/Border, Width 180px"]:::data
        EF_ADD --> EF_DONE

        WG_START(["getWriteColsWithoutFoto_(schema)"]) --> WG_CHK{"COL_FOTO === TOTAL_COLS<br/>&& TOTAL_COLS > 1?"}:::decision
        WG_CHK -->|"Yes (Col U is Last Col)"| WG_MINUS["Return TOTAL_COLS - 1<br/>Protects Col U Smart Chips & URLs"]:::guard
        WG_CHK -->|"No"| WG_ALL["Return TOTAL_COLS"]:::data
    end
```

## 4. Real-Time onEdit(e) In-Memory Engine

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#991b1b,stroke:#fca5a5,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    TRIG(["onEdit(e) Trigger in STTPn.gs"]):::ui --> G_SIG{"verifyAppSignature()<br/>&& e && e.range?"}:::decision
    G_SIG -->|"No"| EXIT_EARLY(["Return Immediately"])
    G_SIG -->|"Yes"| G_SH{"Sheet matches STTP_SHEET_ALIASES<br/>or contains 'sttp'?"}:::decision
    G_SH -->|"No"| EXIT_EARLY
    G_SH -->|"Yes"| G_ROW{"startRow + numRows - 1<br/>>= STTP_START_ROW (10)?"}:::decision
    G_ROW -->|"No (Header Area Rows 1-9)"| EXIT_EARLY
    G_ROW -->|"Yes"| INIT["Resolve schema & writeCols<br/>= getWriteColsWithoutFoto_(schema)"]:::gas

    INIT --> IS_MULTI{"effectiveRowCount > 1?"}:::decision

    IS_MULTI -->|"Yes: Multi-Row Paste/Delete"| M_READ["Batch Read Values & Formulas<br/>range(effectiveStartRow, 1, count, writeCols)"]:::data
    M_READ --> M_LOOP["Preserve Formulas;<br/>If KODE == '' && DESC == '':<br/>clearSttpRowInMemory(rowData)"]:::gas
    M_LOOP --> M_WRITE{"hasModifications?"}:::decision
    M_WRITE -->|"Yes"| M_SET["Single Batch range.setValues(allRows)"]:::data
    M_WRITE -->|"No"| EXIT_EARLY
    M_SET --> EXIT_EARLY

    IS_MULTI -->|"No: Single-Row Edit"| S_READ["Batch Read 1 Row + Formulas<br/>(Cols 1..writeCols)"]:::data
    S_READ --> S_CLR{"cellStr == '' AND<br/>!isMultilineRow AND<br/>Primary Field Cleared?"}:::decision
    S_CLR -->|"Yes (ITEM/NO_TAHUN/KODE/DESC wiped)"| S_WIPE["clearSttpRowInMemory(rowData)<br/>rowRange.setValues(singleRowMatrix)"]:::data
    S_WIPE --> EXIT_EARLY

    S_CLR -->|"No"| CASE_A{"Case A:<br/>Edited COL_ITEM?"}:::decision
    CASE_A -->|"Yes (Valid Int > 0)"| A_PREV["prev = getPreviousActiveSttpRow()<br/>(60-row lookback)"]:::gas
    A_PREV --> A_VAL{"itemVal === 1?"}:::decision
    A_VAL -->|"Yes: New STTPP"| A_NEW["Clear NO_TAHUN/NO_BULAN<br/>applySttpGroupMetadataInMemory(isNewGroup=true)"]:::gas
    A_NEW --> A_COLP{"prev.groupRowCount > 1<br/>&& prev.anchorRow < row?"}:::decision
    A_COLP -->|"Yes"| A_DOCOL["collapseSttpGroupRangeAndShiftTrailingRow_()<br/>Collapse Prev Group + Shift Row + Focus KODE/DESC"]:::data
    A_COLP -->|"No"| CASE_B
    A_DOCOL --> EXIT_EARLY

    A_VAL -->|"No: Item > 1"| A_INH["Inherit NO_TAHUN & NO_BULAN<br/>applySttpGroupMetadataInMemory(isNewGroup=false)"]:::gas
    A_INH --> A_EXPP{"prev.isAlreadyCollapsed<br/>&& prev.anchorRow < row?"}:::decision
    A_EXPP -->|"Yes"| A_DOEXP["expandCollapsedSttpRowAndAppendTrailingRow_()<br/>Unpack Prev Row + Append Current + Focus KODE/DESC"]:::data
    A_EXPP -->|"No"| CASE_B
    A_DOEXP --> EXIT_EARLY

    CASE_A -->|"No"| CASE_B{"Case B:<br/>Edited COL_KODE<br/>(non-empty)?"}:::decision
    CASE_B -->|"Yes"| B_LKP["mat = getMaterialByKode(cellStr)<br/>Auto-fill DESKRIPSI & SATUAN"]:::gas
    B_LKP --> B_ITM{"Check Current ITEM:<br/>empty / 1 / >1"}:::decision
    B_ITM -->|"Empty & prev exists"| B_AUTO["Set ITEM = prev.item + 1<br/>Inherit Group Meta<br/>(Auto-Expand if prev collapsed, Focus QTY)"]:::gas
    B_ITM -->|"Empty & no prev, or === 1"| B_NEW["Set ITEM = 1, isNewGroup = true<br/>(Auto-Collapse prev multi-row group, Focus QTY)"]:::gas
    B_ITM -->|"ITEM > 1"| B_CONT["Inherit Group Meta<br/>(Auto-Expand if prev collapsed, Focus QTY)"]:::gas
    B_AUTO --> CASE_C
    B_NEW --> CASE_C
    B_CONT --> CASE_C

    CASE_B -->|"No"| CASE_C{"Case C:<br/>Edited COL_DESKRIPSI<br/>(non-empty)?"}:::decision
    CASE_C -->|"Yes"| C_EXT{"!currentKode &&<br/>single-line text?"}:::decision
    C_EXT -->|"Yes"| C_PARSE["extractInlineKodeAndDeskripsi(cellStr)<br/>If Komat found: split KODE & DESC<br/>+ getMaterialByKode() for SATUAN"]:::gas
    C_EXT -->|"No"| C_GRP
    C_PARSE --> C_GRP["Resolve ITEM (1 / prev+1 / >1)<br/>New Group (+ Collapse Prev) OR<br/>Inherit Group (+ Expand Collapsed Prev)"]:::gas
    C_GRP --> CASE_D

    CASE_C -->|"No"| CASE_D{"Case D:<br/>Edited COL_NO_TAHUN<br/>(non-empty)?"}:::decision
    CASE_D -->|"Yes"| D_EXEC["Set ITEM = 1 if empty<br/>applySttpGroupMetadataInMemory(isNewGroup=true)<br/>Auto-Collapse prev multi-row group if > 1 row"]:::gas
    D_EXEC --> CASE_E

    CASE_D -->|"No"| CASE_E{"Case E:<br/>Edited Group Metadata?<br/>(TANGGAL, PROYEK, PIC,<br/>PEJABAT, TYPE, UNIT,<br/>BULAN, TAHUN, KET)"}:::decision
    CASE_E -->|"Yes"| E_DT{"COL_TANGGAL &&<br/>isValidDateObj?"}:::decision
    E_DT -->|"Yes"| E_SETDT["Derive Roman BULAN (I-XII)<br/>& 4-Digit TAHUN"]:::gas
    E_DT -->|"No"| E_RECALC
    E_SETDT --> E_RECALC{"TANGGAL/BULAN/TAHUN<br/>changed on ITEM === 1?"}:::decision
    E_RECALC -->|"Yes"| E_SEQ["Recalc NO_TAHUN & NO_BULAN via<br/>computeNextSttpNumbersFromPrev_()<br/>Batch syncDownstreamSttpColumns_() (max 30 rows)"]:::gas
    E_RECALC -->|"No"| E_SYNC["syncDownstreamSttpGroupMetadata()<br/>Sync Edited Col to Downstream Same-Group Rows"]:::gas
    E_SEQ --> CASE_F
    E_SYNC --> CASE_F

    CASE_E -->|"No"| CASE_F{"Case F:<br/>Edited COL_QTY &&<br/>COL_TOTAL exists?"}:::decision
    CASE_F -->|"Yes"| F_SUM["Split QTY lines, parseFloat (',' -> '.')<br/>Sum numeric values (round 4 decimals)<br/>Write COL_TOTAL (or '' if blank)"]:::gas
    CASE_F -->|"No"| CHECK_MOD
    F_SUM --> CHECK_MOD{"modified === true?"}:::decision

    CHECK_MOD -->|"Yes"| WRITE_ROW["Single Batch Write:<br/>rowRange.setValues(singleRowMatrix)"]:::data
    CHECK_MOD -->|"No"| EXIT_DONE(["Done"])
    WRITE_ROW --> EXIT_DONE
```

## 5. Segmented Auto-Numbering, Period Reset & Master Template

```mermaid
flowchart TD
    classDef html fill:#0f766e,stroke:#5eead4,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef cache fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    subgraph SG_MASTER["Master Settings Lifecycle (MasterSTTPP.html & Code.gs)"]
        UI_M["MasterSTTPP.html<br/>580x560 Settings Dialog"]:::html -->|"On Load"| FN_GET["getMasterSettings()"]:::gas
        FN_GET --> CHK_CACHE{"_masterSettingsCache<br/>populated?"}:::decision
        CHK_CACHE -->|"Yes"| RET_SET["Return Cached Settings"]:::gas
        CHK_CACHE -->|"No"| PROPS_R[("PropertiesService.getDocumentProperties()<br/>STTP_TEMPLATE, STTP_PEJABAT, STTP_KODE_TYPE,<br/>STTP_UNIT, STTP_KET, STTP_DEFAULT_PROYEK,<br/>STTP_DEFAULT_PIC, STTP_START_NO_TAHUN,<br/>STTP_START_NO_BULAN")]:::cache
        PROPS_R --> STRIP_PIC["Legacy Migration Guard:<br/>If savedPic === 'Aang' -> reset to ''"]:::gas
        STRIP_PIC --> RET_SET

        UI_M -->|"Live Input"| PREVIEW["updateLivePreview()<br/>Shows Real-Time Formatted Example"]:::html
        UI_M -->|"Click Simpan"| FN_SAVE["saveMasterSettings(payload)<br/>Trim Strings -> Persist DocProps<br/>Update _masterSettingsCache"]:::gas
    end

    subgraph SG_SEQ["Sequence Resolution (getNextSttpSequenceInfo & onEdit)"]
        CALLER(["Called by getGeneratedSttpNumbers(),<br/>submitSttpForm(), DummyData.gs,<br/>or applySttpGroupMetadataInMemory()"]):::gas --> SCAN["Scan Sheet Bottom-Up (Row 10..lastRow)<br/>Find Last Populated Row with NO_TAHUN"]:::data
        SCAN --> FOUND_PREV{"Previous Valid<br/>Row Found?"}:::decision
        FOUND_PREV -->|"No (Empty Sheet)"| USE_DEF["Use Master Defaults:<br/>nextNoTahun = startNoTahun (1)<br/>nextNoBulan = startNoBulan (1)"]:::gas
        FOUND_PREV -->|"Yes"| EXTRACT_PREV["Extract prevNoTahunInt, prevNoBulanInt,<br/>prevMonthRoman = resolveRowMonthRoman_(),<br/>prevYearInt = resolveRowYear_()"]:::gas
        EXTRACT_PREV --> COMPUTE["computeNextSttpNumbersFromPrev_()"]:::gas

        COMPUTE --> CHK_VALID{"prevNoTahunInt > 0?"}:::decision
        CHK_VALID -->|"No"| USE_DEF
        CHK_VALID -->|"Yes"| CHK_YR{"prevYearInt ===<br/>targetYearInt?"}:::decision
        CHK_YR -->|"No (New Year Transition)"| RST_YR["Reset Both Counters:<br/>nextNoTahun = 1<br/>nextNoBulan = 1"]:::data
        CHK_YR -->|"Yes (Same Year)"| INC_YR["nextNoTahun = prevNoTahunInt + 1"]:::gas
        INC_YR --> CHK_MO{"prevMonthRoman ===<br/>targetMonthRoman?"}:::decision
        CHK_MO -->|"No (New Month Transition)"| RST_MO["Reset Monthly Counter:<br/>nextNoBulan = 1"]:::data
        CHK_MO -->|"Yes (Same Month)"| INC_MO["Increment Monthly Counter:<br/>nextNoBulan = prevNoBulanInt + 1"]:::data
    end

    subgraph SG_FORMAT["Number Assembly: formatSttppNumber(meta)"]
        USE_DEF --> FMT_START
        RST_YR --> FMT_START
        RST_MO --> FMT_START
        INC_MO --> FMT_START

        FMT_START["formatSttppNumber(meta)"]:::gas --> PAD["Pad & Resolve Segments:<br/>{noTahun}: 3-digit padStart(3, '0') -> '598'<br/>{noBulan}: 2-digit padStart(2, '0') -> '04'<br/>{pejabat}: 'REKA' | {type}: 'GEN' | {ket}: 'STTP'<br/>{unit}: 'PPO' | {month}: 'XI' | {year}: '2026'"]:::gas
        RET_SET -->|"Template String"| APPLY_TPL["Replace Placeholders in Template:<br/>'{noTahun}.{noBulan}/{pejabat}/{ket}/{unit}/{month}/{year}'"]:::gas
        PAD --> APPLY_TPL
        APPLY_TPL --> RESULT(["Output: '598.04/REKA/STTP/PPO/XI/2026'"])
    end
```

## 6. STTPP Row Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> EmptyRow: Sheet initialized at Row 10+

    EmptyRow --> SingleItemRow: onEdit ITEM=1 / KODE / DESKRIPSI / NO_TAHUN<br/>or SttpForm submit with 1 item
    EmptyRow --> CollapsedMultilineRow: submitSttpForm with N > 1 items<br/>or DummyData / SampleData multiline pattern

    SingleItemRow --> ExpandedMultiRowGroup: onEdit next row (ITEM > 1 / KODE / DESKRIPSI)<br/>inherits NO_TAHUN, NO_BULAN & header metadata
    SingleItemRow --> EmptyRow: onEdit deletes primary field<br/>or cleanOrphanedRows() removes blank item row

    ExpandedMultiRowGroup --> CollapsedMultilineRow: onEdit starts new STTPP (ITEM=1)<br/>via collapseSttpGroupRangeAndShiftTrailingRow_()<br/>or submitSttpForm() bottom collapse<br/>or manual fixFormat()

    CollapsedMultilineRow --> ExpandedMultiRowGroup: onEdit appends ITEM > 1 below<br/>via expandCollapsedSttpRowAndAppendTrailingRow_()<br/>or manual expandActiveSttpRow()<br/>or bulk migrateAndSplitMultilineSttp()

    CollapsedMultilineRow --> [*]: clearAllSttpData() (Apps Script Editor)
    SingleItemRow --> [*]: clearAllSttpData() (Apps Script Editor)
    ExpandedMultiRowGroup --> [*]: clearAllSttpData() (Apps Script Editor)

    note right of SingleItemRow
        1 row = 1 STTPP doc with 1 item
        Cols A-L & M-T single-line values
        COL_FOTO (Col U) holds Drive URLs or Smart Chips
    end note

    note right of ExpandedMultiRowGroup
        N contiguous rows sharing NO_TAHUN & YEAR
        Metadata edits sync downstream up to 30 rows
        Photos live across group rows -> merged on collapse
    end note

    note right of CollapsedMultilineRow
        1 row = 1 STTPP doc with N items
        Headers A-L remain single values
        ITEM, KODE, DESKRIPSI, QTY, SATUAN, KET joined by LF
        TOTAL holds sum of numeric QTYs
        COL_FOTO holds deduplicated comma-separated photo refs
    end note
```

## 7. Multi-Tier Material & Log Kedatangan Lookup Engine

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef cache fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef ext fill:#475569,stroke:#cbd5e1,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    CALL(["getMaterialByKode(kode)<br/>Called by onEdit(e) & SttpForm.html"]):::ui --> NORM["Trim & UPPERCASE(kode)<br/>Empty -> Return null"]:::gas
    NORM --> MAP["getMaterialDatabaseMap()"]:::gas

    MAP --> T1{"Tier 1: RAM Cache<br/>_materialsLoadedInRam &&<br/>keys > 0?"}:::decision
    T1 -->|"Hit"| RET_MAP(["Return Material Entry for kodeUpper"])

    T1 -->|"Miss"| T2["Tier 2: ScriptCache Lookup<br/>Read 'ALL_MATS_STTP_V1_count'"]:::cache
    T2 --> T2_CHK{"All chunks<br/>'ALL_MATS_STTP_V1_0..N'<br/>present & valid JSON?"}:::decision
    T2_CHK -->|"Hit"| HYDRATE["Hydrate _materialMemoryCache<br/>Set _materialsLoadedInRam = true"]:::cache
    HYDRATE --> RET_MAP

    T2_CHK -->|"Miss"| T3_LOCAL["Tier 3 (Primary): Read Local Sheet 'DataBase'<br/>Row 5+, Cols B-E (Kode, Nama, -, Satuan)"]:::data
    T3_LOCAL --> T3_CHK{"Valid data &<br/>no '#REF!' error?"}:::decision
    T3_CHK -->|"Yes"| T3_SET["Populate Map (source: 'database')<br/>loadedPrimaryCatalog = true"]:::gas
    T3_CHK -->|"No / Sheet Missing"| T3_CSV["Tier 3 Fallback: UrlFetchApp.fetch()<br/>External Master CSV (gid=1881214309)<br/>Parse Row 5+ Cols B, C, E"]:::ext
    T3_CSV --> T3_SET

    T3_SET --> T4["Tier 4 (Secondary): getAllLogKedatanganRows()"]:::gas
    T4 --> T4_RAM{"_logKedatanganLoadedInRam?"}:::decision
    T4_RAM -->|"Yes"| T4_MERGE
    T4_RAM -->|"No"| T4_LOCAL["Read Local Sheet 'Log Kedatangan'<br/>Row 3+, Cols A-N"]:::data
    T4_LOCAL --> T4_CHK{"Valid data &<br/>no '#' error?"}:::decision
    T4_CHK -->|"No"| T4_CSV["UrlFetchApp.fetch() External CSV<br/>(gid=745488400) Row 3+"]:::ext
    T4_CHK -->|"Yes"| T4_CACHE
    T4_CSV --> T4_CACHE["Cache _logKedatanganMemoryCache in RAM"]:::cache
    T4_CACHE --> T4_MERGE["Merge Unseen Komat (Col G) + Deskripsi (Col H)<br/>Default Satuan: 'Pcs', source: 'log_kedatangan'"]:::gas

    T4_MERGE --> T5["Tier 5 (Tertiary): harvestSttpSheetMaterialsIntoMap()<br/>Scan 'STTP 2026' Row 10+ via parseRowIntoMaterialItems()"]:::data
    T5 --> T5_ADD["Add Unseen Historical Komat -> Nama + Satuan<br/>source: 'sttp_history'"]:::gas

    T5_ADD --> CACHE_OK{"loadedPrimaryCatalog &&<br/>_materialsLoadedInRam?"}:::decision
    CACHE_OK -->|"Yes"| WRITE_SC["JSON.stringify -> Split into 90,000-char Chunks<br/>ScriptCache.putAll(batch, 21600s / 6h)"]:::cache
    CACHE_OK -->|"No"| RET_MAP
    WRITE_SC --> RET_MAP

    subgraph SG_SETUP["IMPORTRANGE Setup & Cache Invalidation (Code.gs)"]
        S_DB["setupMaterialDatabaseImportRange()<br/>Write =IMPORTRANGE('1NJZ6D...'; 'DataBase!A:V')<br/>Freeze 4 Rows -> Call clearMaterialCache_()"]:::ui
        S_LOG["setupLogKedatanganImportRange()<br/>Write =IMPORTRANGE('1NJZ6D...'; 'Kedatangan Log 2026!A:N')<br/>Freeze 2 Rows -> Clear RAM & Call clearMaterialCache_()"]:::ui
    end
```

## 8. Multi-Item Input Form Workflow

```mermaid
sequenceDiagram
    autonumber
    participant User as User (Google Sheets)
    participant Form as SttpForm.html (780x680)
    participant Code as Code.gs
    participant Engine as STTPn.gs
    participant Sheet as Sheet 'STTP 2026'
    participant Print as PrintSTTPP.html (1200x840)

    User->>Code: Click Menu -> 'Buat / Input STTPP Baru' (openSttpForm)
    Code->>Code: verifyAppSignature()
    Code-->>User: Show Modal Dialog (SttpForm.html)

    Form->>Code: google.script.run.getGeneratedSttpNumbers()
    Code->>Code: getMasterSettings()
    Code->>Engine: getNextSttpSequenceInfo(now)
    Engine->>Sheet: Scan bottom rows for latest NO_TAHUN, PROYEK, year, month
    Engine-->>Code: {nextNoTahun, nextNoBulan, lastProyek, lastPic}
    Code->>Engine: formatSttppNumber() + formatTanggalIndonesia()
    Code-->>Form: Pre-fill noSttpp, proyek, pic, tanggalIndo

    loop For Each Material Item
        User->>Form: Type Kode Material & Blur Input
        Form->>Code: google.script.run.getMaterialByKode(kode)
        Code-->>Form: {kode, nama, satuan, source} or null
        User->>Form: Edit Deskripsi, Qty, Satuan, Ket -> Click '+ Tambah'
        Form->>Form: Validate (spek required, qty > 0) -> Push to items[] & renderItems()
    end

    User->>Form: Click 'Simpan & Cetak Dokumen STTPP'
    Form->>Engine: google.script.run.submitSttpForm(payload)
    Engine->>Engine: verifyAppSignature() & validate items.length > 0
    Engine->>Engine: ensureFotoColumnExists_(sheet)
    Engine->>Sheet: Check bottom uncollapsed group -> collapseSttpGroupRangeAndShiftTrailingRow_()
    Engine->>Sheet: findLastPopulatedSttpRow_() -> targetStartRow
    Engine->>Engine: packItemsIntoMultilineRowData_() (excludes Col U)
    Engine->>Sheet: Single Batch setValues([packedRow]) + setWrap(true) + autoResizeRows()
    Engine->>Code: getLogoSafe() & getOrCreatePhotoToken_()
    Engine-->>Form: Return printData payload

    Form->>Code: google.script.run.openPrintView(printData)
    Code-->>User: Show PrintSTTPP.html Modal (1200x840)
    Form->>Form: google.script.host.close()
    User->>Print: Review / Paste Photos / Click 'PRINT DOKUMEN'
```

## 9. Photo Documentation Pipeline

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef html fill:#0f766e,stroke:#5eead4,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef cache fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#991b1b,stroke:#fca5a5,color:#ffffff,stroke-width:1.5px
    classDef ext fill:#475569,stroke:#cbd5e1,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    subgraph SG_SETUP["1. QR, Token & URL Management (MobileQrDialog.html + Photo.gs)"]
        Q_MENU(["Menu: Link / QR Kamera HP Pekerja"]) --> Q_OPEN["openMobileUploadQrDialog()<br/>ensureFotoColumnExists_()"]:::gas
        Q_OPEN --> Q_CFG["getMobileUploadConfig()"]:::gas
        Q_CFG --> Q_TOK["getOrCreatePhotoToken_()<br/>20-char UUID in ScriptProp 'STTPP_PHOTO_TOKEN'"]:::cache
        Q_CFG --> Q_URL["getEffectiveWebAppBaseUrl_():<br/>1. ScriptProp 'STTPP_WEBAPP_URL'<br/>2. ScriptApp.getService().getUrl()<br/>3. STTPP_DEFAULT_WEBAPP_URL"]:::cache
        Q_TOK & Q_URL --> Q_DLG["Render MobileQrDialog.html (560x660)<br/>Full URL = baseUrl + '?k=' + token"]:::html
        Q_DLG -.->|"QR Image"| Q_API["api.qrserver.com/v1/create-qr-code/"]:::ext
        Q_DLG -.->|"Share Link"| Q_WA["wa.me/?text=..."]:::ext
        Q_DLG -->|"Save URL"| Q_SAVE["saveCustomWebAppUrl()"]:::gas
        Q_DLG -->|"Rotate Key"| Q_RST["resetPhotoUploadTokenDirect() / resetPhotoUploadToken()<br/>Invalidates All Old Links/QR Immediately"]:::guard
    end

    subgraph SG_SURFACES["2. Three Capture Entry Surfaces"]
        S_PHONE["Phone Browser:<br/>GET /exec?k=TOKEN&no=...&th=..."]:::ui --> S_DOGET["doGet(e) in Photo.gs"]:::gas
        S_DOGET --> S_AUTH{"providedKey ===<br/>expectedKey?"}:::decision
        S_AUTH -->|"No"| S_DENY["Return Lock HTML Page:<br/>'Link Kamera Tidak Valid / Kedaluwarsa'"]:::guard
        S_AUTH -->|"Yes"| H_MOB

        S_SHEET(["Menu: Upload Foto di Sheet"]) --> S_ACT["openSheetPhotoUploadDialog()<br/>resolveActiveRowSttpForUpload_()"]:::gas
        S_ACT -->|"Pre-select Active Row no & th"| H_MOB["MobileUpload.html<br/>(Phone Web App OR 1120x840 Sheet Modal)"]:::html

        S_PRINT["PC Print Preview:<br/>PrintSTTPP.html"]:::html -->|"Ctrl+V / Drag-Drop / File Picker"| P_COMP["compressPcImage(file, 1200, 0.75)<br/>JPEG Canvas Resize -> Auto saveNewPhotosToDrive()"]:::html
        P_COMP --> U_ENTRY
    end

    subgraph SG_MOBILE["3. Mobile Client Processing (MobileUpload.html)"]
        H_MOB --> M_INIT["initApp(): Load workerName from localStorage<br/>Call getSttpListForMobile(token, query)"]:::gas
        M_INIT --> M_LIST["Scan 'STTP 2026' Row 10+ -> Skip Headers<br/>Group by noUrutTahun + tahun<br/>Return Latest <= 40 Documents"]:::data
        M_LIST --> M_CAP["Worker Picks STTPP & Adds Photos:<br/>Camera (capture=environment) / Gallery / Paste / Drop"]:::ui
        M_CAP --> M_COMP["handleFilesSelected() -> Max 10 Queued<br/>compressImageFile(file, 1600, 0.80)<br/>Canvas White BG + JPEG Base64"]:::html
        M_COMP -->|"Click Kirim Foto"| U_ENTRY
    end

    subgraph SG_UPLOAD["4. Atomic Server Upload (uploadSttpPhotos in Photo.gs)"]
        U_ENTRY(["uploadSttpPhotos(k, payload)"]) --> U_VAL["assertPhotoToken_(k)<br/>Validate noUrutTahun & 1..10 Photos"]:::guard
        U_VAL --> U_LOCK["LockService.getScriptLock().waitLock(25000)"]:::cache
        U_LOCK --> U_ANCHOR["ensureFotoColumnExists_(sheet)<br/>findSttpAnchorRow_(noUrutTahun, tahun)<br/>Walk up contiguous group rows to anchor"]:::gas
        U_ANCHOR --> U_FLD["getPhotoFolder_(anchor.tahun)<br/>Check ScriptProp 'STTPP_PHOTO_FOLDER_' + year<br/>Locate/Create 'Foto_STTPP/' + year beside Sheet or Root"]:::data
        U_FLD --> U_LOOP["Loop Photos:<br/>1. buildPhotoFileName_('STTPP_NO_YR_STAMP_SEQ.jpg')<br/>2. dataUrlToBlob_() (Reject if > 8 MB)<br/>3. folder.createFile(blob)<br/>4. setDescription() & setSharing(ANYONE_WITH_LINK, VIEW)"]:::data
        U_LOOP --> U_MERGE["Read Current Col U cell -> splitPhotoRefs_()<br/>Deduplicate by Drive fileId (getPhotoRefDedupKey_)<br/>cell.setValue(merged.join(', ')).setWrap(true)"]:::data
        U_MERGE --> U_FLUSH["SpreadsheetApp.flush()<br/>finally: lock.releaseLock()"]:::cache
    end
```

## 10. Print Engine, Smart Chip Resolution & Landscape Rendering

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef html fill:#0f766e,stroke:#5eead4,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef cache fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef ext fill:#475569,stroke:#cbd5e1,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    E_PRINT(["Menu: Cetak Dokumen STTPP -> printSttpM()"]) --> E_CHK{"verifyAppSignature() &<br/>STTP Sheet valid?"}:::decision
    E_CHK -->|"Yes"| E_DEF["Detect Cursor Row or Latest NO_TAHUN<br/>Show ui.prompt() -> targetQuery"]:::ui
    E_DEF --> BUILD["buildSttpPrintPayloadFromRows_(allRows, schema, targetQuery, preferredYear, sheet)"]:::gas

    E_BLANK(["Menu: Cetak Lembar Kosong -> printSttpBlank()"]) --> B_GEN["Generate 15 Empty Items (isBlank: true)<br/>getLogoSafe()"]:::gas
    B_GEN --> MODAL

    BUILD --> B_MATCH["Match Rows by NO_TAHUN, NO_TAHUN.NO_BULAN, or Full STTPP<br/>Prefer preferredYear or Latest Matching Year"]:::gas
    B_MATCH --> B_UNPACK["parseRowIntoMaterialItems() per Matched Row<br/>Split LF, Extract Inline Komat, Fix TOTAL->SATUAN Anomaly,<br/>Strip Photo URLs from KETERANGAN"]:::gas
    B_UNPACK --> B_SJN["If any item has Kode:<br/>Lookup Latest nomerSjn in getAllLogKedatanganRows()"]:::gas
    B_SJN --> B_LOGO["getLogoSafe():<br/>RAM -> ScriptCache -> DriveApp -> DEFAULT_REKA_LOGO_DATA_URL"]:::cache
    B_LOGO --> CHIP_PIPE

    subgraph SG_CHIPS["4-Stage Smart Chip & Photo Extraction (mergePhotoRefsFromRows_)"]
        CHIP_PIPE["Inspect Matched Rows in Col U & Col T"] --> ST0["Stage 0: Plain getValues()<br/>Extract Direct URLs/Drive IDs + URL lines in Col T<br/>Flag Rows with Non-URL Labels / Chips"]:::data
        ST0 --> ST_NEED{"Any Unresolved<br/>Chip Rows?"}:::decision
        ST_NEED -->|"No"| RES_P
        ST_NEED -->|"Yes"| ST1["Stage 1: getRichTextValues()<br/>Extract getLinkUrl() & run.getLinkUrl()"]:::gas
        ST1 --> ST1_REM{"Still Unresolved<br/>Rows?"}:::decision
        ST1_REM -->|"No"| RES_P
        ST1_REM -->|"Yes"| ST2["Stage 2: Check ScriptCache 'STTPP_CHIP_*'<br/>On Miss -> extractSmartChipUrisFromRange_()<br/>1. Sheets.Spreadsheets.get (v4 Advanced Service)<br/>2. Fallback: UrlFetchApp REST + OAuth Token<br/>Parse chipRuns & textFormatRuns -> Cache 6h"]:::ext
        ST2 --> ST3{"Resolved URIs<br/>Empty?"}:::decision
        ST3 -->|"Yes"| ST3_FB["Stage 3 Fallback: Keep Display Labels<br/>findDriveFileByName_() -> Cache -> DriveApp Search<br/>& 'Foto_STTPP' + .jpg/.png/.jpeg/.webp"]:::data
        ST3 -->|"No"| RES_P
        ST3_FB --> RES_P
    end

    subgraph SG_RESOLVE["Print Photo Embedding: resolvePhotosForPrint_(refs, max 10)"]
        RES_P["Deduplicate by Drive fileId & src (Cap 10)"] --> RP_LOOP{"Already B64<br/>data:image/?"}:::decision
        RP_LOOP -->|"Yes"| RP_PUSH["Push Photo to resolved List"]:::gas
        RP_LOOP -->|"No -> Extract/Find fileId"| RP_CACHE{"Hit ScriptCache<br/>'STTPP_PHOTO_B64_' + fileId<br/>(Single or <= 4 Chunks)?"}:::decision
        RP_CACHE -->|"Hit"| RP_PUSH
        RP_CACHE -->|"Miss"| RP_DRV["DriveApp.getFileById(fileId)<br/>Check file.getSize()"]:::data
        RP_DRV --> RP_SZ{"size <= 4 MB?"}:::decision
        RP_SZ -->|"Yes"| RP_B64["Base64 Encode -> dataUrl<br/>putCachedPhotoDataUrl_() if <= 360,000 chars (6h TTL)"]:::cache
        RP_SZ -->|"No / Drive Error"| RP_THM["Fallback URL:<br/>drive.google.com/thumbnail?id=FILE_ID&sz=w1200"]:::ext
        RP_B64 --> RP_PUSH
        RP_THM --> RP_PUSH
    end

    RP_PUSH --> MODAL["openPrintView(data) -> PrintSTTPP.html (1200x840)"]:::html
    MODAL --> R_PAGE["Paginate: ceil(material.length / 15) Pages<br/>A4 Landscape, 5mm Margin, Pad Empty Rows to 15"]:::html
    R_PAGE --> R_KET["Merge KETERANGAN Column (rowspan='15'):<br/>1. Adaptive Grid (.photo-grid.count-1..10)<br/>2. Overflow Badge (+N foto lainnya)<br/>3. No-Print Dropzone + Ctrl+V / File Upload<br/>4. Numbered Item Notes below Photos"]:::html
    R_KET --> R_EDIT["Screen Toolbar & contenteditable Live Sync:<br/>Tanggal, No. SJN, No. Kontrak, No. STTPP, Proyek"]:::html
    R_EDIT --> R_PRT["Click 'PRINT DOKUMEN' -> printDocument()<br/>Wait for All img.complete (2000ms Failsafe) -> window.print()"]:::ui
```

## 11. Maintenance, Migration & Editor-Only Admin Flows

```mermaid
flowchart TD
    classDef ui fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef gas fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef data fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#991b1b,stroke:#fca5a5,color:#ffffff,stroke-width:1.5px
    classDef decision fill:#1e293b,stroke:#38bdf8,color:#f8fafc,stroke-width:1.5px

    subgraph SG_MAINT["Menu Maintenance & Formatting (FixFormat.gs & STTPn.gs)"]
        M_FIX(["fixFormat()"]):::ui --> F_STEP1["Confirm UI -> ensureFotoColumnExists_(sheet)<br/>Read Rows 10..lastRow"]:::gas
        F_STEP1 --> F_STEP2["collapseAndStandardizeSttpRowsInMemory_():<br/>• Group contiguous rows by NO_TAHUN + YEAR<br/>• 3-digit pad NO_TAHUN & fix invalid years<br/>• Extract inline Komat & normalize SATUAN casing<br/>• Merge & deduplicate photo refs<br/>• Pack 1 multiline row per STTPP doc"]:::gas
        F_STEP2 --> F_WRITE["Batch setValues() -> applySttpVisualFormatting_():<br/>Roboto 10pt, Center/Left Align, dd/MM/yyyy, '@', #D1D5DB Borders, autoResizeRows"]:::data

        M_MIG(["migrateAndSplitMultilineSttp()"]):::ui --> S_STEP1["Confirm UI -> ensureFotoColumnExists_(sheet)<br/>splitMultilineSttpRowsInMemory_():<br/>Unpack LF rows to 1 item/row; keep photos on Item 1 only"]:::gas
        S_STEP1 --> S_STEP2["standardizeSttpRowsInMemory_():<br/>Col A seq, 3-digit NO_TAHUN, sequential ITEM,<br/>sync group meta, extract Komat, fix TOTAL->SATUAN, UOM"]:::gas
        S_STEP2 --> S_WRITE["Expand Sheet Rows if Needed -> Batch setValues()<br/>applySttpVisualFormatting_()"]:::data

        M_EXP(["expandActiveSttpRow()"]):::ui --> E_CHK["Check activeRow; if blank/draft row,<br/>fallback to nearest preceding collapsed row"]:::gas
        E_CHK --> E_ACT{"items.length > 1?"}:::decision
        E_ACT -->|"No"| E_TOAST["Toast: Single item, no split needed"]:::ui
        E_ACT -->|"Yes"| E_INS["insertRowsAfter ONLY if populated rows exist below<br/>Unpack items with photos on Item 1 only<br/>Write slice + repairColASequentialNumbers + autoResizeRows"]:::data

        M_CLN(["cleanOrphanedRows()"]) --> C_OP["Preserve formulas; drop rows where<br/>KODE == '' && DESKRIPSI == ''; renumber Col A"]:::data
        M_DUP(["runCleanupDuplicateColumnsUi()"]) --> D_OP["cleanupDuplicateColumns(sheet)"]:::data
        M_NAV(["goToLatestRow() / goToNextEmptyRow()"]) --> N_OP["navigateToSttpBottomRow_():<br/>repairColASequentialNumbers -> focus Col ITEM/DESC"]:::ui
        M_SMP(["generateSampleSttpDataUi()"]) --> P_OP["generateSampleSttpData(count <= 50):<br/>Cycle Multi-row, Multiline, Single-item (Col U blank)"]:::data
    end

    subgraph SG_EDITOR["Apps Script Editor-Only Admin Tools (Not in Spreadsheet Menu)"]
        ED_DUM(["generateDummySttpData(opts) in DummyData.gs"]):::guard --> DUM_CTX["dummySttpContext_(sheet, opts):<br/>Read last <= 500 rows to harvest Projects, PICs,<br/>Kets, Pejabats, Units, Types, Catalog<br/>(Fallback to dummySttpFallbackCatalog_ if empty)"]:::gas
        DUM_CTX --> DUM_BLD["buildDummySttpRows_():<br/>Deterministic PRNG (dummyMulberry32_)<br/>Build single / multi / multiline patterns"]:::gas
        DUM_BLD --> DUM_DRY{"opts.dryRun === true?"}:::decision
        DUM_DRY -->|"Yes"| DUM_RET(["Return previewRows without writing"])
        DUM_DRY -->|"No"| DUM_WR["Batch setValues (Excl. Col U)<br/>repairColASequentialNumbers + applySttpVisualFormatting_"]:::data

        ED_CLR1(["clearAllSttpData() in ClearData.gs"]) --> CLR_D["Clear Content & Notes from Row 10..lastRow"]:::guard
        ED_CLR2(["clearAllSttpPhotosOnly() in ClearData.gs"]) --> CLR_P["Clear Col U Content & Move All Files in<br/>Drive 'Foto_STTPP' + Year Subfolders to Trash"]:::guard
        ED_CLR3(["clearAllSttpDataAndDrivePhotos()"]) --> CLR_P & CLR_D
    end
```

## 12. Local Dev, Integrity Sealing, Testing & Clasp Deployment

```mermaid
flowchart LR
    classDef dev fill:#1e40af,stroke:#93c5fd,color:#ffffff,stroke-width:1.5px
    classDef script fill:#3730a3,stroke:#a5b4fc,color:#ffffff,stroke-width:1.5px
    classDef test fill:#0f766e,stroke:#5eead4,color:#ffffff,stroke-width:1.5px
    classDef guard fill:#92400e,stroke:#fcd34d,color:#ffffff,stroke-width:1.5px
    classDef cloud fill:#065f46,stroke:#6ee7b7,color:#ffffff,stroke-width:1.5px

    subgraph SG_EDIT["1. Local Source Authoring"]
        SRC_GS["gas/*.gs<br/>Code.gs, STTPn.gs, Photo.gs,<br/>FixFormat.gs, About.gs, ClearData.gs, DummyData.gs"]:::dev
        SRC_HTML["gas/*.html<br/>SttpForm, MasterSTTPP, PrintSTTPP,<br/>MobileQrDialog, MobileUpload, AboutDialog, Tutorial"]:::dev
        SRC_CFG["gas/appsscript.json<br/>V8, Asia/Jakarta, Sheets API v4,<br/>WebApp: USER_DEPLOYING + ANYONE_ANONYMOUS"]:::dev
    end

    subgraph SG_SEAL["2. Cryptographic Integrity Seal"]
        CMD_SEAL["npm run seal<br/>node scripts/seal_integrity.mjs"]:::guard
        SEAL_HASH["Compute SHA-256 over<br/>SALT_META_RAW + Normalized Author/App Metadata<br/>Patch EXPECTED_META_SEAL in gas/About.gs"]:::guard
        CMD_SEAL --> SEAL_HASH
    end

    subgraph SG_TEST["3. Local Automated Verification"]
        CMD_TP["npm run test:parser<br/>node tests/test_sttp_parser.mjs"]:::test
        TP_VM["Node vm Sandbox (24 Suites)<br/>Photo.gs + STTPn.gs + FixFormat.gs<br/>Tests Schema, Numbering, Split/Collapse, Chips"]:::test
        CMD_TR["npm run test:render<br/>node tests/test_render_printsttp.mjs"]:::test
        TR_OUT["Compile GAS Scriptlet Templates<br/>Assert Print Layout Rules -> scratch/rendered_sttpp.html"]:::test
        TR_MOB["npm run test:mobile<br/>node tests/test_render_mobile.mjs<br/>Compile MobileUpload + Mock RPC -> scratch/rendered_mobile.html"]:::test

        CMD_TP --> TP_VM
        CMD_TR --> TR_OUT
        TR_MOB -.->|"Manual Render Check"| TR_OUT
    end

    subgraph SG_DEPLOY["4. Clasp Push & GAS Cloud Runtime"]
        CMD_PUSH["npm run gas:push / gas:watch<br/>or scripts/sync-gas.ps1<br/>Reads .clasp.json (rootDir: 'gas')"]:::script
        GAS_CLOUD["Google Apps Script Cloud<br/>scriptId: 1Tlhe6K...<br/>Bound to Spreadsheet 'STTP 2026' + Web App /exec"]:::cloud
        CMD_PUSH --> GAS_CLOUD
    end

    SRC_GS & SRC_HTML & SRC_CFG --> CMD_SEAL
    SEAL_HASH --> CMD_TP & CMD_TR
    TP_VM & TR_OUT --> CMD_PUSH
```
