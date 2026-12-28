# Production Readiness & Problem Report — Sistem Otomasi & Cetak Dokumen STTPP 2026

- **Audit Date:** 2026-12-22
- **Repository:** `d:\MyCode\PKL\STTP` (Branch: `beta0`)
- **Status:** 🟢 **Almost Production Ready**
  - Core GAS engine, multi-tier lookup, auto-numbering, A4 Landscape print template, and QR mobile camera upload are implemented and tested locally.
  - Remaining work consists of git cleanup, syncing the latest GAS seal/files, and verifying production Web App URL and `IMPORTRANGE` permissions.

---

## Verified Local Checks (Passing as of 2026-12-22)

- `npm test` — **PASS**:
  - `test:parser` (`tests/test_sttp_parser.mjs`): **24 / 24** suites passed (numbering, monthly/yearly reset, inline code extraction, multiline split/collapse, dynamic 18/20-column schema, Smart Chip extraction, `?k=` upload token enforcement).
  - `test:render` (`tests/test_render_printsttp.mjs`): rendered `scratch/rendered_sttpp.html`.
  - `test:mobile` (`tests/test_render_mobile.mjs`): rendered `scratch/rendered_mobile.html`.

---

## Medium / Pre-Production Checklist

### 1. Uncommitted Repository Reorganization on `beta0`
- **Location:** `git status -sb` in `d:\MyCode\PKL\STTP`:
  - Modified: `.claspignore`, `.gitignore`, `package.json`, `README.md`
  - Moved: `*.png` -> `docs/assets/`, `scripts/test_*.mjs` -> `tests/`
  - Untracked: `docs/FLOW_DIAGRAM.md`
- **Problem:** Structural cleanup and updated test paths are currently uncommitted in the working tree.
- **Remediation:** Review `git status` / `git diff` and commit all changes cleanly on `beta0` (and merge to the production branch if applicable).

### 2. Confirm Cryptographic Seal & Live GAS Sync (`gas/`)
- **Locations:** `scripts/seal_integrity.mjs`, `gas/About.gs:22-25`, `package.json:7, 11`
- **Problem:** Ensuring the deployed Google Apps Script project matches the local `gas/` directory with a valid `EXPECTED_META_SEAL`.
- **Remediation:** Run `npm run seal` followed by `npm run gas:push` before production handover.

### 3. Verify Production Web App URL & Photo Upload Token (`gas/Photo.gs`)
- **Location:** `gas/Photo.gs:10-11, 738-804` (`STTPP_WEBAPP_URL_PROP_KEY`, `STTPP_DEFAULT_WEBAPP_URL`, `getOrCreatePhotoToken_`, `resetPhotoUploadToken`)
- **Problem:** `STTPP_DEFAULT_WEBAPP_URL` points to a specific deployment `/exec` URL (`gas/Photo.gs:11`). If deployed under a new Google account or new Web App deployment, generated mobile camera QR codes will point to the old deployment unless `STTPP_WEBAPP_URL` Script Property is updated.
- **Remediation:**
  1. Verify the Web App deployment on the production spreadsheet uses `Execute as: USER_DEPLOYING` and `Access: ANYONE_ANONYMOUS` (`gas/appsscript.json:14-17`).
  2. Set Script Property `STTPP_WEBAPP_URL` to the production `/exec` URL (or update `STTPP_DEFAULT_WEBAPP_URL` if redeploying permanently).
  3. Optionally run `⚡ Menu STTPP -> 🔁 Reset Link Kamera` (`resetPhotoUploadToken`) prior to warehouse rollout to invalidate any test QR links.

### 4. Verify Production `IMPORTRANGE` Grants & Drive Photo Flow
- **Locations:** `gas/Code.gs:258` (`setupMaterialDatabaseImportRange`), `gas/Code.gs:506` (`setupLogKedatanganImportRange`), `gas/Photo.gs`
- **Problem:** On a fresh or copied production spreadsheet, Google Sheets requires interactive one-time **Allow access** approval for external `IMPORTRANGE` links (`DataBase` and `Log Kedatangan`), and Drive folder creation (`Foto_STTPP/<year>`) requires OAuth authorization by the deploying account.
- **Remediation:**
  1. Open the production `STTP 2026` spreadsheet, verify `DataBase` and `Log Kedatangan` sheets populate without `#REF!` errors.
  2. Perform one end-to-end mobile QR photo upload test and confirm the image saves to `Foto_STTPP/<year>`, populates Column `U`, and renders in `PrintSTTPP.html`.

---

## Low / Housekeeping

### 5. `gas:push` Script Does Not Automatically Run `seal`
- **Location:** `package.json:7` (`"gas:push": "npx @google/clasp push --force"`)
- **Problem:** Unlike `KPM&LineFeeding_scirpt`, `npm run gas:push` pushes directly without running `npm run seal` first, creating a small risk of pushing an out-of-sync `About.gs` if metadata changes.
- **Remediation:** Chain `npm run seal && npx @google/clasp push --force` in `package.json`, or always run `npm run seal` prior to `npm run gas:push`.

---

## Production Go-Live Checklist

- [ ] Commit all reorganization changes on `beta0`.
- [ ] Run `npm test`, `npm run seal`, and `npm run gas:push`.
- [ ] Confirm production GAS Web App URL (`STTPP_WEBAPP_URL`) and reset camera link token (`🔁 Reset Link Kamera`) if used during testing.
- [ ] Confirm `IMPORTRANGE` permissions for `DataBase` and `Log Kedatangan` on the live sheet.
- [ ] Smoke-test 1 mobile QR photo upload + 1 A4 Landscape `PrintSTTPP.html` print preview on live Google Sheets.
