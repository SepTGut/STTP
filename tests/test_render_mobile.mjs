import fs from 'fs';
import path from 'path';
import vm from 'vm';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const mobileTemplatePath = path.join(rootDir, 'gas', 'MobileUpload.html');
const template = fs.readFileSync(mobileTemplatePath, 'utf8');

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

let rendered = evaluateGasHtmlTemplate(template, {
  token: 'demotoken123',
  initialNo: '598',
  initialTahun: '2026'
});

// Inject a mock google.script.run so the phone preview renders interactive STTPP cards locally
const mockScriptStub = `<script>
  window.google = {
    script: {
      run: {
        withSuccessHandler: function(onSuccess) {
          return {
            withFailureHandler: function(onFail) {
              return {
                getSttpListForMobile: function(token, q) {
                  setTimeout(function() {
                    onSuccess([
                      {
                        noUrutTahun: "598",
                        tahun: 2026,
                        label: "598.04/REKA/STTP/PPO/XI/2026",
                        tanggal: "05/11/2026",
                        proyek: "All",
                        pic: "Aang",
                        itemCount: 10,
                        itemsPreview: [
                          "hydrogen peroxida (1 Pcs)",
                          "sticker A3 glosy operation lamp (1 Lbr)",
                          "mata bor nachi 5mm (2 Pcs)",
                          "Kipas Fan 5x5cm 24V (2 Pcs)"
                        ],
                        photoCount: 2
                      },
                      {
                        noUrutTahun: "597",
                        tahun: 2026,
                        label: "597.03/REKA/STTP/PPO/XI/2026",
                        tanggal: "04/11/2026",
                        proyek: "612",
                        pic: "Aang",
                        itemCount: 3,
                        itemsPreview: [
                          "22B58SP83101ASX00 - Connector Housing (2 Pcs)",
                          "22D17KU00015GCX00 - Skun Fork (10 Pcs)"
                        ],
                        photoCount: 0
                      }
                    ]);
                  }, 50);
                },
                uploadSttpPhotos: function(token, payload) {
                  setTimeout(function() {
                    onSuccess({
                      success: true,
                      saved: payload.photos.length,
                      totalPhotos: 2 + payload.photos.length,
                      label: "598.04/REKA/STTP/PPO/XI/2026"
                    });
                  }, 200);
                }
              };
            }
          };
        }
      }
    }
  };
</script>`;

rendered = rendered.replace('</head>', mockScriptStub + '\n</head>');
assert.ok(rendered.includes('Kamera Dokumentasi STTPP'), 'Mobile upload page should contain title');
assert.ok(rendered.includes('.thumb-card img {\n      width: 100%;\n      height: 100%;\n      object-fit: contain;'), 'Thumbnails should use object-fit: contain without cropping');

const scratchDir = path.join(rootDir, 'scratch');
fs.mkdirSync(scratchDir, { recursive: true });
const outPath = path.join(scratchDir, 'rendered_mobile.html');
fs.writeFileSync(outPath, rendered, 'utf8');
console.log('✓ Rendered MobileUpload preview to:', outPath);

