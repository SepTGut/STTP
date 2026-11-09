import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const htmlTemplatePath = path.join(rootDir, 'gas', 'PrintSTTPP.html');
const codeGsPath = path.join(rootDir, 'gas', 'Code.gs');

let template = fs.readFileSync(htmlTemplatePath, 'utf8');
const codeGs = fs.readFileSync(codeGsPath, 'utf8');
const logoMatch = codeGs.match(/var DEFAULT_REKA_LOGO_DATA_URL = "([^"]+)";/);
const rekaLogo = logoMatch ? logoMatch[1] : '';

// Exact data from Row 604 of STTP 2026 matching user's reference screenshot
const testData = {
  isBlank: false,
  logo: rekaLogo,
  tanggalCetak: "05/11/2026",
  totalPage: 1,
  pageSize: 15,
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

let evaluated = template;
evaluated = evaluated.replace(/<\?=\s*\(data && data\.isBlank\)\s*\?\s*'Lembar STTPP Kosong'\s*:\s*\('Cetak STTPP - '\s*\+\s*\(\(data && data\.header && data\.header\.noSttpp\) \|\| ''\)\)\s*\?>/g, 'Cetak STTPP - ' + testData.header.noSttpp);
evaluated = evaluated.replace(/<\?\s*if\s*\(!data \|\| !data\.isBlank\)\s*\{\s*\?>/g, '');
evaluated = evaluated.replace(/<\?\s*\}\s*else\s*\{\s*\?>[\s\S]*?<\?\s*\}\s*\?>/g, '');
evaluated = evaluated.replace(/<\?=\s*\(data && data\.header && data\.header\.tanggal\)\s*\|\|\s*''\s*\?>/g, testData.header.tanggal);
evaluated = evaluated.replace(/<\?=\s*\(data && data\.header && data\.header\.noSjn\)\s*\|\|\s*''\s*\?>/g, testData.header.noSjn);
evaluated = evaluated.replace(/<\?=\s*\(data && data\.header && data\.header\.noKontrak\)\s*\|\|\s*''\s*\?>/g, testData.header.noKontrak);
evaluated = evaluated.replace(/<\?!=\s*data\.logo\s*\?>/g, testData.logo);

const group = testData.groups[0];
const material = group.batches[0].material;
const pageSize = 15;
const pageMaterial = material.slice(0, pageSize);
const blankRows = Math.max(0, pageSize - pageMaterial.length);

evaluated = evaluated.replace(/<\?[\s\S]*?var groups = \(data && data\.groups\)[\s\S]*?\?>/g, '');
evaluated = evaluated.replace(/<\?=\s*group\.noSttpp[^?]*\?>/g, group.noSttpp);
evaluated = evaluated.replace(/<\?=\s*group\.tanggal[^?]*\?>/g, group.tanggal);
evaluated = evaluated.replace(/<\?=\s*group\.noSjn[^?]*\?>/g, group.noSjn);
evaluated = evaluated.replace(/<\?=\s*group\.noKontrak[^?]*\?>/g, group.noKontrak);
evaluated = evaluated.replace(/<\?=\s*group\.proyek[^?]*\?>/g, group.proyek);

let rowsHtml = '';
for (let i = 0; i < pageMaterial.length; i++) {
  const m = pageMaterial[i];
  rowsHtml += `          <tr>
            <td class="center">${i + 1}</td>
            <td class="center">${m.kode || ""}</td>
            <td>${m.deskripsiSpesifikasi || ""}</td>
            <td class="center">${m.qty}</td>
            <td class="center">${m.satuan || ""}</td>
            <td>${m.keterangan || ""}</td>
          </tr>\n`;
}
for (let b = 0; b < blankRows; b++) {
  rowsHtml += `          <tr>
            <td class="center">&nbsp;</td>
            <td class="center">&nbsp;</td>
            <td>&nbsp;</td>
            <td class="center">&nbsp;</td>
            <td class="center">&nbsp;</td>
            <td>&nbsp;</td>
          </tr>\n`;
}

evaluated = evaluated.replace(/<\?\s*for\s*\(var i = 0; i < pageMaterial\.length; i\+\+\)[\s\S]*?<\?\s*\}\s*\?>\s*<\?\s*for\s*\(var blank = 0;[\s\S]*?<\?\s*\}\s*\?>/g, rowsHtml);
evaluated = evaluated.replace(/<\?\s*\}\s*\}\s*\}\s*\?>/g, '');
evaluated = evaluated.replace('function triggerAutoPrint() {', 'function triggerAutoPrint() { return;');

const scratchDir = path.join(rootDir, 'scratch');
fs.mkdirSync(scratchDir, { recursive: true });
const outPath = path.join(scratchDir, 'rendered_sttpp.html');
fs.writeFileSync(outPath, evaluated, 'utf8');
console.log('✓ Rendered STTPP preview to:', outPath);

