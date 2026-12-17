// Gera os ícones do app: fundo azul com 3 colunas brancas crescentes.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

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
const AZUL = [37, 125, 224, 255], BRANCO = [255, 255, 255, 255], NADA = [0, 0, 0, 0];
function dentroRet(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function icone(tam, mascaravel) {
  const S = tam;
  const escala = mascaravel ? 0.62 : 0.8; // área segura do ícone maskable
  return png(S, (x, y) => {
    const fundo = mascaravel || dentroRet(x, y, 0, 0, S, S, S * 0.22);
    if (!fundo) return NADA;
    const u = (v) => S / 2 + (v - 0.5) * S * escala;
    const colunas = [[0.18, 0.62], [0.42, 0.42], [0.66, 0.2]];
    for (const [cx, topo] of colunas) {
      if (dentroRet(x, y, u(cx), u(topo), u(cx + 0.17), u(0.82), S * escala * 0.035)) return BRANCO;
    }
    return AZUL;
  });
}
writeFileSync('web/icons/icon-192.png', icone(192, false));
writeFileSync('web/icons/icon-512.png', icone(512, false));
writeFileSync('web/icons/icon-maskable-512.png', icone(512, true));
console.log('ícones gerados');
