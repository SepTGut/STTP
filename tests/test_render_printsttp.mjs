import fs from 'fs';
import path from 'path';
import vm from 'vm';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const htmlTemplatePath = path.join(rootDir, 'gas', 'PrintSTTPP.html');
const codeGsPath = path.join(rootDir, 'gas', 'Code.gs');

const template = fs.readFileSync(htmlTemplatePath, 'utf8');
const codeGs = fs.readFileSync(codeGsPath, 'utf8');
const logoMatch = codeGs.match(/var DEFAULT_REKA_LOGO_DATA_URL = "([^"]+)";/);
const rekaLogo = logoMatch ? logoMatch[1] : '';

// Sample SVG data URLs simulating warehouse item photos in the KETERANGAN column
const samplePhoto1 = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 320 400">
    <rect width="320" height="400" fill="#cbd5e1"/>
    <rect x="24" y="28" width="272" height="344" rx="8" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
    <rect x="52" y="60" width="216" height="140" rx="6" fill="#e2e8f0"/>
    <circle cx="110" cy="130" r="28" fill="#1e293b"/>
    <circle cx="210" cy="130" r="28" fill="#1e293b"/>
    <rect x="64" y="230" width="192" height="90" rx="6" fill="#fef08a" stroke="#ca8a04" stroke-width="2"/>
    <text x="160" y="270" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#1e293b">FOTO DOKUMENTASI</text>
    <text x="160" y="295" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#334155">Kipas Fan 5x5cm 24V</text>
  </svg>`
);

const samplePhoto2 = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 320 400">
    <rect width="320" height="400" fill="#dbeafe"/>
    <rect x="28" y="28" width="264" height="344" rx="8" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
    <rect x="48" y="54" width="224" height="40" rx="4" fill="#ef4444"/>
    <text x="160" y="80" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="bold" fill="#ffffff">OPERATION LAMP</text>
    <rect x="48" y="114" width="224" height="170" rx="4" fill="#f1f5f9" stroke="#cbd5e1"/>
    <text x="160" y="190" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#0f172a">FOTO DOKUMENTASI</text>
    <text x="160" y="218" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#475569">Sticker A3 Glossy</text>
  </svg>`
);

// Exact data from Row 604 of STTP 2026 matching user's reference screenshot + 10 photos
const testPhotos = Array.from({ length: 10 }, (_, i) => ({
  src: (i % 2 === 0) ? samplePhoto1 : samplePhoto2,
  name: `STTPP_598_${i + 1}.jpg`
}));

const testData = {
  isBlank: false,
  logo: rekaLogo,
  tanggalCetak: "05/11/2026",
  totalPage: 1,
  pageSize: 15,
  photos: testPhotos,
  photoTotal: testPhotos.length,
  photoTarget: {
    noUrutTahun: "598",
    tahun: 2026,
    label: "598.04/REKA/STTP/PPO/XI/2026"
  },
  uploadToken: "previewtoken123",
  header: {
    noSttpp: "598.04/REKA/STTP/PPO/XI/2026",
    tanggal: "5 November 2026",
    noSjn: "",
    noKontrak: "",
    proyek: "All",
    pic: "Aang"
  },
  groups: [
    {
      noSttpp: "598.04/REKA/STTP/PPO/XI/2026",
      tanggal: "5 November 2026",
      noSjn: "",
      noKontrak: "",
      proyek: "All",
      batches: [
        {
          totalBatch: 1,
          batchNo: 1,
          material: [
            { kode: "", deskripsiSpesifikasi: "hydrogen peroxida", qty: 1, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "sticker A3 glosy operation lamp", qty: 1, satuan: "Lbr", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "mata bor nachi 5mm", qty: 2, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "autosol", qty: 1, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "velcrow 2cm", qty: 1, satuan: "Roll Set", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "resistor 1,5k ohm", qty: 10, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "led hijau", qty: 6, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "led merah", qty: 4, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "housing led", qty: 10, satuan: "Pcs", keterangan: "" },
            { kode: "", deskripsiSpesifikasi: "Kipas Fan 5x5cm 24V", qty: 2, satuan: "Pcs", keterangan: "" }
          ]
        }
      ]
    }
  ]
};

/**
 * Compiles a Google Apps Script HTML template (`<? ... ?>`, `<?= ... ?>`, `<?!= ... ?>`)
 * and evaluates it against `contextData`.
 */
function evaluateGasHtmlTemplate(tplSource, contextData) {
  const tokenRegex = /<\?(!=|=)?([\s\S]*?)\?>/g;
  let lastIdx = 0;
  let jsCode = 'let __out = "";\n';
  let match;

  while ((match = tokenRegex.exec(tplSource)) !== null) {
    const literal = tplSource.slice(lastIdx, match.index);
    if (literal) {
      jsCode += `__out += ${JSON.stringify(literal)};\n`;
    }
    const mode = match[1];
    const expr = match[2];
    if (mode === '=') {
      jsCode += `__out += __escapeHtml(${expr.trim()});\n`;
    } else if (mode === '!=') {
      jsCode += `{ const __v = (${expr.trim()}); __out += (__v === null || __v === undefined) ? "" : String(__v); }\n`;
    } else {
      jsCode += `${expr}\n`;
    }
    lastIdx = tokenRegex.lastIndex;
  }

  const tail = tplSource.slice(lastIdx);
  if (tail) {
    jsCode += `__out += ${JSON.stringify(tail)};\n`;
  }
  jsCode += '__out;\n';

  const sandbox = {
    ...contextData,
    __escapeHtml: (val) => {
      if (val === null || val === undefined) return '';
      return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  };
  vm.createContext(sandbox);
  return vm.runInContext(jsCode, sandbox);
}

let evaluated = evaluateGasHtmlTemplate(template, { data: testData });

assert.ok(evaluated.includes('rowspan="15"'), 'Rendered HTML should contain merged KETERANGAN cell with rowspan="15"');
assert.ok(evaluated.includes('id="printPhotoGrid"'), 'Rendered HTML should contain printPhotoGrid container');
assert.ok(evaluated.includes('598.04/REKA/STTP/PPO/XI/2026'), 'Rendered HTML should include formatted STTPP number');
assert.ok(evaluated.includes('initPreviewPage()'), 'Rendered HTML should call initPreviewPage without auto-print');
assert.ok(evaluated.includes('.photo-grid.count-10'), 'Rendered HTML should include responsive style for up to 10 photos');
assert.ok(evaluated.includes('object-fit: contain'), 'Rendered HTML should use object-fit: contain to preserve natural aspect ratio without cropping');
assert.ok(!evaluated.includes('.photo-card img {\n      width: 100%;\n      object-fit: cover;'), 'Rendered HTML must not crop photos with object-fit: cover');
assert.ok(evaluated.includes('border: 1.5px solid #000000'), 'Rendered HTML should include formal 1.5px solid border on .page container');
assert.ok(evaluated.includes('border: 1.5px solid #000000 !important;'), 'Rendered HTML should enforce 1.5px solid border on .page during print');
assert.ok(evaluated.includes('size: A4 landscape;'), 'Rendered HTML should set print page size to A4 landscape');
assert.ok(evaluated.includes('margin: 5mm;'), 'Rendered HTML should set all-round margin to 5mm');
assert.ok(evaluated.includes('style="width: 44%;"'), 'Rendered HTML should use responsive percentage column widths');
assert.ok(evaluated.includes('max-width: 100% !important;'), 'Rendered HTML should enforce max-width: 100% on table to stay strictly inside boundaries');

const scratchDir = path.join(rootDir, 'scratch');
fs.mkdirSync(scratchDir, { recursive: true });
const outPath = path.join(scratchDir, 'rendered_sttpp.html');
fs.writeFileSync(outPath, evaluated, 'utf8');
console.log('✓ Rendered STTPP preview (with merged KETERANGAN & 10 photos) to:', outPath);
