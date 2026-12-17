// Gera os ícones do app (halter branco) em cada cor de Configurações > Cor do app,
// e um manifesto por cor. As cores são as mesmas de CORES (c) em web/js/app.js.
import { deflateSync } from 'node:zlib';
import { writeFileSync, readFileSync } from 'node:fs';

const CORES = {
  laranja: '#c2410c', vermelho: '#c92a2a', rosa: '#c2255c', roxo: '#7048e8',
  azul: '#1864ab', verde: '#237a36', grafite: '#495057',
};

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(tipo, dados) {
  const len = Buffer.alloc(4); len.writeUInt32BE(dados.length);
  const td = Buffer.concat([Buffer.from(tipo), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(tam, pixel) {
  const raw = Buffer.alloc((tam * 4 + 1) * tam);
  for (let y = 0; y < tam; y++) {
    raw[y * (tam * 4 + 1)] = 0;
    for (let x = 0; x < tam; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      const o = y * (tam * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0); ihdr.writeUInt32BE(tam, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const BRANCO = [255, 255, 255, 255], NADA = [0, 0, 0, 0];
let FUNDO = [217, 72, 15, 255];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255);
function dentroRet(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
// iOS arredonda o ícone sozinho: o apple-touch-icon vai quadrado e cheio.
function icone(tam, mascaravel, cheio = mascaravel) {
  const S = tam;
  const escala = mascaravel ? 0.62 : 0.8; // área segura do ícone maskable
  return png(S, (x, y) => {
    const fundo = cheio || dentroRet(x, y, 0, 0, S, S, S * 0.22);
    if (!fundo) return NADA;
    const u = (v) => S / 2 + (v - 0.5) * S * escala;
    const r = S * escala * 0.03;
    const partes = [
      [0.22, 0.47, 0.78, 0.53],   // barra
      [0.14, 0.30, 0.24, 0.70],   // anilha grande esq.
      [0.76, 0.30, 0.86, 0.70],   // anilha grande dir.
      [0.06, 0.38, 0.13, 0.62],   // anilha pequena esq.
      [0.87, 0.38, 0.94, 0.62],   // anilha pequena dir.
    ];
    for (const [x0, y0, x1, y1] of partes) {
      if (dentroRet(x, y, u(x0), u(y0), u(x1), u(y1), r)) return BRANCO;
    }
    return FUNDO;
  });
}
const base = JSON.parse(readFileSync('web/manifest.webmanifest', 'utf8'));
for (const [id, hex] of Object.entries(CORES)) {
  FUNDO = rgb(hex);
  writeFileSync(`web/icons/${id}-180.png`, icone(180, false, true));
  writeFileSync(`web/icons/${id}-192.png`, icone(192, false));
  writeFileSync(`web/icons/${id}-512.png`, icone(512, false));
  writeFileSync(`web/icons/${id}-maskable-512.png`, icone(512, true));
  const m = {
    ...base,
    icons: [
      { src: `icons/${id}-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `icons/${id}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `icons/${id}-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: base.shortcuts.map((x) => ({ ...x, icons: [{ src: `icons/${id}-192.png`, sizes: '192x192' }] })),
  };
  writeFileSync(`web/${id === 'laranja' ? 'manifest' : `manifest-${id}`}.webmanifest`, JSON.stringify(m, null, 2) + '\n');
  if (id === 'laranja') {
    // Nomes antigos (favicon e quem já instalou) continuam existindo, em laranja.
    writeFileSync('web/icons/icon-192.png', icone(192, false));
    writeFileSync('web/icons/icon-512.png', icone(512, false));
    writeFileSync('web/icons/icon-maskable-512.png', icone(512, true));
  }
}
console.log('ícones e manifestos gerados:', Object.keys(CORES).join(', '));
