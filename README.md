# Sistem Otomasi & Cetak Dokumen STTPP 2026 📦🖨️

<div align="center">

![Project Version](https://img.shields.io/badge/version-v1P--PROD-2ea44f?style=for-the-badge&logo=semver)
![Google Apps Script](https://img.shields.io/badge/Google_Apps_Script-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?style=for-the-badge&logo=googlesheets&logoColor=white)

<p align="center">
  <b>Sistem Otomasi Penomoran, Lookup Material & Pencetakan Surat Tanda Terima Penyerahan Produk (STTPP)</b><br>
  PT. Rekaindo Global Jasa • High-Speed In-Memory Engine • Multi-Tier Material Lookup • Official Landscape Print Layout
</p>

</div>

---

## Daftar Isi

- [Arsitektur Sistem](#arsitektur-sistem)
- [Struktur Repositori](#struktur-repositori)
- [Fitur Utama](#fitur-utama)
- [Struktur Database Spreadsheet (Kolom A-U)](#struktur-database-spreadsheet-kolom-a-u)
- [Aturan Penomoran Otomatis No. STTPP](#aturan-penomoran-otomatis-no-sttpp)
- [Modul Backend Google Apps Script](#modul-backend-google-apps-script)
- [Panduan Penggunaan & Deployment Clasp](#panduan-penggunaan--deployment-clasp)
- [Dokumentasi Terkait](#dokumentasi-terkait)

---

## Arsitektur Sistem

Sistem ini dibangun di atas **Google Apps Script (V8)** yang terhubung langsung dengan spreadsheet **`STTP 2026`** serta mengintegrasikan katalog material master (**`DataBase`** & **`Log Kedatangan`**) sebagaimana arsitektur **`KPMscirpt`**.

```mermaid
flowchart TD
    subgraph Sheets["📊 Ekosistem Google Sheets"]
        STTP["📋 Sheet: STTP 2026<br/>(Kolom A–U, Baris 4+)"]
        DB["🗄️ Sheet: DataBase<br/>(IMPORTRANGE Katalog Master)"]
        Log["📥 Sheet: Log Kedatangan<br/>(IMPORTRANGE Kedatangan Log 2026)"]
    end

    subgraph Engine["⚙️ Google Apps Script Engine (gas/*.gs)"]
        OnEdit["⚡ Trigger onEdit(e) In-Memory<br/>Auto-Numbering & Group Sync"]
        Lookup["🔍 Multi-Tier Material Lookup<br/>RAM ➔ ScriptCache ➔ DataBase ➔ Log Kedatangan ➔ Riwayat STTP"]
        FixFormat["📐 FixFormat & Multiline Splitter<br/>Pecah Baris Alt+Enter & Ekstrak Komat"]
        PrintCtrl["🖨️ Print Controller<br/>printSttpM() & printSttpBlank()"]
    end

    subgraph Dialogs["🖥️ Antarmuka Modal HTML (gas/*.html)"]
        SttpForm["📝 SttpForm.html<br/>Form Input Multi-Item STTPP"]
        MasterModal["⚙️ MasterSTTPP.html<br/>Konfigurasi Format Nomor"]
        PrintView["📄 PrintSTTPP.html<br/>Dokumen Cetak STTPP Landscape (15 Baris/Hal)"]
    end

    STTP <-->|"1-Batch Read/Write"| OnEdit
    OnEdit -->|"Auto-Fill Deskripsi & Satuan"| Lookup
    DB --> Lookup
    Log --> Lookup
    SttpForm -->|"Lookup & Simpan Batch"| Lookup
    SttpForm -->|"Append Baris Baru"| STTP
    FixFormat <-->|"Migrasi & Standardisasi"| STTP
    STTP -->|"Agregasi per No Urut Tahun"| PrintCtrl
    PrintCtrl -->|"Render & window.print()"| PrintView
    MasterModal -->|"PropertiesService"| PrintCtrl
```

---

## Struktur Repositori

```text
STTP/
├── docs/                                # Dokumentasi Arsitektur & Aset Referensi
│   ├── assets/                          # Tangkapan Layar Referensi Struktur Spreadsheet
│   │   ├── database_tab_screenshot.png
│   │   ├── spreadsheet_screenshot.png
│   │   ├── spreadsheet_screenshot_right.png
│   │   └── spreadsheet_screenshot_far_right.png
│   └── FLOW_DIAGRAM.md                  # 12 Diagram Alur Arsitektur & Pipeline Sistem (Mermaid)
├── gas/                                 # Backend Google Apps Script & Modal HTML (Clasp rootDir: "gas")
│   ├── About.gs                         # Proteksi Segel Digital Kriptografis SHA-256
│   ├── AboutDialog.html                 # Dialog Informasi Pengembang & Instansi
│   ├── ClearData.gs                     # Utilitas Reset Data & Foto Drive (Khusus Editor GAS)
│   ├── Code.gs                          # Menu Kustom, IMPORTRANGE DataBase/Log Kedatangan, & Logo
│   ├── DummyData.gs                     # Generator Data Uji/Presentasi Umum (Khusus Editor GAS)
│   ├── FixFormat.gs                     # Migrasi Kolom ITEM/KODE MATERIAL, Pemecah Multiline & Fix Format
│   ├── MasterSTTPP.html                 # Dialog Pengaturan Format Nomor STTPP
│   ├── MobileQrDialog.html              # Dialog Link & QR Code Kamera HP Pekerja
│   ├── MobileUpload.html                # Web App & Modal Upload Foto Dokumentasi (Kamera/Drag-Drop/Paste)
│   ├── Photo.gs                         # Engine Upload Foto Drive, Token Web App & Ekstraksi Smart Chip
│   ├── PrintSTTPP.html                  # Template Cetak Resmi STTPP (A4 Landscape, 15 Baris/Halaman)
│   ├── SpreadsheetTutorialDialog.html   # Buku Panduan Penggunaan Spreadsheet Interaktif
│   ├── SttpForm.html                    # Form Input Multi-Item STTPP Berbasis Material Design 3
│   ├── STTPn.gs                         # Engine Utama STTP 2026 (onEdit, Grouping, & Print Dispatcher)
│   └── appsscript.json                  # Manifest Google Apps Script
├── scripts/                             # Skrip Build, Segel Integritas & Deployment
│   ├── seal_integrity.mjs               # Generator Segel Integritas Kriptografis SHA-256
│   └── sync-gas.ps1                     # Tool Interaktif Clasp Push & Watch
├── tests/                               # Pengujian Otomatis Lokal (Parser VM & Render HTML)
│   ├── test_render_mobile.mjs           # Pengujian Render HTML Halaman Upload Mobile Lokal
│   ├── test_render_printsttp.mjs        # Pengujian Render HTML Dokumen Cetak STTPP Lokal
│   └── test_sttp_parser.mjs             # Pengujian Parser, Skema Dinamis, Smart Chip & Penomoran (24 Suite)
├── scratch/                             # Output Pratinjau HTML & Screenshot Uji Lokal (diabaikan Git)
│   ├── screenshots/                     # Tangkapan Layar Uji Tata Letak Cetak
│   ├── rendered_mobile.html             # Pratinjau Hasil Render Halaman Upload Mobile
│   └── rendered_sttpp.html              # Pratinjau Hasil Render Dokumen 598.04/REKA/STTP/PPO/XI/2026
├── .clasp.json                          # Konfigurasi Clasp Script ID
├── .claspignore                         # Konfigurasi Berkas yang Diabaikan Clasp
├── .gitignore                           # Konfigurasi Berkas yang Diabaikan Git
├── jsconfig.json                        # Konfigurasi Tipe Google Apps Script untuk Editor
├── package.json                         # Skrip Otomasi NPM
└── README.md                            # Dokumentasi Teknis Sistem
```

---

## Fitur Utama

- 📋 **Penomoran STTPP Tersegmen & Otomatis (`NO URUT TAHUN` & `NO URUT BULAN`)**:
  - Saat mengetik `ITEM = 1` pada baris baru, sistem otomatis menaikkan `NO URUT TAHUN` (`598` ➔ `599`) dan `NO URUT BULAN` (`04` ➔ `05`), serta **mereset `NO URUT BULAN` kembali ke `1` (`01`) secara otomatis saat berganti bulan baru**.
  - Saat dicetak, kolom-kolom segmen dirakit otomatis menjadi nomor resmi: `598.04/REKA/STTP/PPO/XI/2026`.
- 🔍 **Multi-Tier Material Lookup (`DataBase` + `Log Kedatangan` + Riwayat `STTP 2026`)**:
  - Mengetik `KODE MATERIAL` pada Kolom N langsung mengisi `DESKRIPSI BARANG` (Kolom O) dan `SATUAN` (Kolom S) secara otomatis.
- 🔀 **Migrasi 1-Klik & Pemecah Baris Multiline (`Alt+Enter`)**:
  - Menyisipkan kolom `ITEM` (Kolom M) dan `KODE MATERIAL` (Kolom N) sebelum `DESKRIPSI BARANG`.
  - Memecah data lama yang menumpuk banyak item dalam satu sel (`Alt+Enter` / `\n`) menjadi baris-baris item individual (`ITEM 1, 2, 3...`) sekaligus memisahkan Kode Material (`22B58...\tDeskripsi`) ke kolom `KODE MATERIAL`.
- 🖨️ **Modul Cetak Fisik STTPP Presisi (`PrintSTTPP.html`)**:
  - Tata letak identik dengan formulir resmi **SURAT TANDA TERIMA PENYERAHAN PRODUK (STTPP)** PT. Rekaindo Global Jasa (Landscape, 15 baris per halaman, baris kosong otomatis hingga 15 baris, tanggal Bahasa Indonesia penuh, kolom `No. SJN` & `No. Kontrak` yang dapat diedit langsung di layar preview, serta 3 kolom tanda tangan `YANG MENYERAHKAN`, `MENGETAHUI`, dan `PENERIMA`).
  - Kompatibel penuh: dapat mencetak baik baris yang sudah dipecah per item maupun baris yang sudah digabung menjadi 1 baris multiline (`\n`).
- 📸 **Dokumentasi Foto Barang via Kamera HP Pekerja & Layar Cetak (`Photo.gs`, `MobileUpload.html`, `MobileQrDialog.html`)**:
  - Pekerja gudang cukup men-scan QR Code dari menu **`⚡ Menu STTPP ➔ 📱 Link / QR Kamera HP Pekerja`** menggunakan kamera HP (tanpa perlu install aplikasi).
  - Halaman mobile mengompresi foto secara otomatis di HP (`max 1600px` JPEG), menyimpannya ke folder Google Drive `Foto_STTPP/<tahun>`, dan menautkan link foto ke **Kolom U (`FOTO DOKUMENTASI`)** pada baris STTPP terkait.
  - Saat STTPP dicetak, kolom **`KETERANGAN`** otomatis digabung (`rowspan="15"`) dan menampilkan foto dokumentasi secara berdampingan (hingga 4 foto) beserta catatan item di bawahnya.
  - Staf kantor di PC juga dapat langsung menekan **`Ctrl+V`** (paste gambar) atau drag-and-drop foto ke layar pratinjau cetak lalu klik **`💾 Simpan Foto Baru ke Drive`**.
  - Dilengkapi menu **`🔁 Reset Link Kamera`** untuk mengganti kunci rahasia link/QR sewaktu-waktu.

---

## Struktur Database Spreadsheet (Kolom A-U)

Data pada sheet **`STTP 2026`** dimulai dari **Baris 4** (Baris 1–2 adalah Header, Baris 3 adalah Nomor Indeks Kolom):

| Kolom | Indeks | Nama Header | Alignment | Keterangan & Otomasi |
| :---: | :---: | :--- | :---: | :--- |
| **A** | 1 | `No` | Center | Rumus nomor urut baris otomatis (`=IF(C4="","",COUNTA($C$4:C4))`) |
| **B** | 2 | `TANGGAL` | Center | Tanggal STTPP (`dd/MM/yyyy`), otomatis diformat ke Bahasa Indonesia saat cetak |
| **C** | 3 | `NO URUT TAHUN` | Center | Nomor urut tahunan 3-digit (`001` s/d `999`) — **Anchor Utama Dokumen** |
| **D** | 4 | `NO URUT BULAN` | Center | Nomor urut bulanan (diformat 2-digit `01`..`99` saat cetak, reset tiap bulan baru) |
| **E** | 5 | `KODE PEJABAT` | Center | Default otomatis: `REKA` |
| **F** | 6 | `KODE TYPE` | Center | Default otomatis: `GEN` |
| **G** | 7 | `UNIT` | Center | Default otomatis: `PPO` |
| **H** | 8 | `BULAN` | Center | Bulan angka Romawi (`I` s/d `XII`) sesuai tanggal |
| **I** | 9 | `TAHUN` | Center | Tahun 4-digit (`2026`) |
| **J** | 10 | `PROYEK` | Center | Nama/kode proyek (`All`, `612`, `SR`, dll.) — disinkronkan per grup STTPP |
| **K** | 11 | `KET` | Center | Default otomatis: `STTP` |
| **L** | 12 | `PIC` | Center | Nama PIC (`Aang`, `Vany`, `Taufiq`, `Ruli`, dll.) — disinkronkan per grup |
| **M** | 13 | `ITEM` | Center | Urutan item barang dalam 1 dokumen STTPP (`1, 2, 3...`) |
| **N** | 14 | `KODE MATERIAL` | Center | Kode Material (Komat) — memicu auto-fill Deskripsi & Satuan |
| **O** | 15 | `DESKRIPSI BARANG` | Left | Nama & spesifikasi barang (`DESKRIPSI & SPESIFIKASI` pada cetakan) |
| **P** | 16 | `KERETA` | Center | Informasi kereta / trainset (opsional) |
| **Q** | 17 | `QTY` | Center | Jumlah kuantitas barang (`JUMLAH` pada cetakan) |
| **R** | 18 | `TOTAL` | Center | Kolom total (opsional) |
| **S** | 19 | `SATUAN` | Center | Satuan barang (`Pcs`, `Lbr`, `Set`, `Roll Set`, `Pack`, dll.) |
| **T** | 20 | `KETERANGAN` | Left | Catatan tambahan (`KETERANGAN` pada cetakan) |
| **U** | 21 | `FOTO DOKUMENTASI` | Center | Tautan foto Google Drive / Smart Chip dipisahkan `, ` (diisi kamera HP / upload layar cetak) |

---

## Aturan Penomoran Otomatis No. STTPP

Nomor dokumen pada cetakan STTPP dirakit otomatis dengan pola:

```text
{NO URUT TAHUN}.{NO URUT BULAN (2-Digit)}/{KODE PEJABAT}/{KET}/{UNIT}/{BULAN}/{TAHUN}
```

Contoh (Baris 604 pada `STTP 2026`):
- `NO URUT TAHUN` = `598`
- `NO URUT BULAN` = `4` ➔ `04`
- `KODE PEJABAT` = `REKA`
- `KET` = `STTP`
- `UNIT` = `PPO`
- `BULAN` = `XI`
- `TAHUN` = `2026`
- **Hasil `No. STTPP`**: **`598.04/REKA/STTP/PPO/XI/2026`**

---

## Modul Backend Google Apps Script

| File Modul | Peran & Tanggung Jawab |
| :--- | :--- |
| [`Code.gs`](gas/Code.gs) | Pembuatan menu `⚡ Menu STTPP` & `⬇️ Baris Terakhir`, pengaturan Master STTPP, `IMPORTRANGE` & lookup `DataBase` / `Log Kedatangan`, serta manajemen logo `REKA INKA Group`. |
| [`STTPn.gs`](gas/STTPn.gs) | Engine in-memory `onEdit`, deteksi skema dinamis (18/20/21 kolom), ekstraksi kode material inline, pemecah & penggabung baris multiline, `printSttpM`, `printSttpBlank`, dan `submitSttpForm`. |
| [`Photo.gs`](gas/Photo.gs) | Engine upload foto dokumentasi ke Google Drive `Foto_STTPP/<tahun>`, token Web App (`?k=`), ekstraksi Smart Chip (`chipRuns`, `richLinkProperties`), dan pengisian Kolom U. |
| [`FixFormat.gs`](gas/FixFormat.gs) | Utilitas migrasi `migrateAndSplitMultilineSttp` (tambah kolom `ITEM` & `KODE MATERIAL` + pecah baris `Alt+Enter`) dan `fixFormat` (perbaikan urutan item, tahun, satuan, alignment, & border). |
| [`ClearData.gs`](gas/ClearData.gs) | Utilitas pembersihan data uji / reset foto dokumentasi Drive (`clearAllSttpPhotosOnly`, khusus Apps Script Editor). |
| [`DummyData.gs`](gas/DummyData.gs) | Generator data uji/presentasi STTPP terstandarisasi (khusus Apps Script Editor). |
| [`PrintSTTPP.html`](gas/PrintSTTPP.html) | Template HTML cetak dokumen STTPP ukuran A4 Landscape dengan kapasitas 15 baris per halaman, grid foto dokumentasi, dan drag-drop / `Ctrl+V` upload PC. |
| [`SttpForm.html`](gas/SttpForm.html) | Dialog formulir input multi-item STTPP berbasis Material Design 3 dengan pencarian otomatis `Kode Material`. |
| [`MasterSTTPP.html`](gas/MasterSTTPP.html) | Dialog pengaturan template penomoran dan nilai default STTPP. |
| [`MobileUpload.html`](gas/MobileUpload.html) & [`MobileQrDialog.html`](gas/MobileQrDialog.html) | Web App kamera HP pekerja (`max 1600px` JPEG) serta dialog link/QR Code & fitur reset token kamera. |
| [`SpreadsheetTutorialDialog.html`](gas/SpreadsheetTutorialDialog.html) & [`AboutDialog.html`](gas/AboutDialog.html) | Buku panduan penggunaan spreadsheet interaktif dan dialog identitas pengembang/instansi. |
| [`About.gs`](gas/About.gs) | Verifikasi tanda tangan digital kriptografis SHA-256 (`verifyAppSignature`). |

---

## Panduan Penggunaan & Deployment Clasp

```bash
# 1. Perbarui segel integritas kriptografis About.gs
npm run seal

# 2. Unggah seluruh kode ke Google Apps Script (STTP 2026)
npm run gas:push

# 3. Jalankan seluruh pengujian lokal (parser + render cetak + render mobile)
npm test

# Atau jalankan masing-masing pengujian secara terpisah:
npm run test:parser
npm run test:render
npm run test:mobile
```

---

## Dokumentasi Terkait

- [12 Diagram Alur Sistem Lengkap (Mermaid / Obsidian)](docs/FLOW_DIAGRAM.md)
- [Laporan Kesiapan Produksi & Checklist (`problem.md`)](problem.md)

