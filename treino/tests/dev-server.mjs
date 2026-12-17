// Servidor local: serve web/ e simula o Apps Script em POST /api.
// Dados de teste: 12 semanas de treinos inventados (Push/Pull/Legs/Upper/Lower).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarGas } from './gas-mock.mjs';
import { montarAbas, FICHAS } from './fixture.mjs';

function simular() {
  const linhas = [];
  const fichas = Object.values(FICHAS);
  const treinos = ['Push', 'Pull', 'Legs (quad)', 'Upper', 'Lower (post)'];
  const base = { 'LegPress': 160, 'Cadeira Extensora': 80, 'Stiff': 30, 'Hack Machine': 40, 'Pack Dack': 60, 'Supino Máquina': 45 };
  let k = 0, aleat = 7;
  const rnd = () => { aleat = (aleat * 16807) % 2147483647; return aleat / 2147483647; };
  const hoje = new Date();
  for (let d = 84; d >= 1; d--) {
    const dia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - d, 12);
    if (dia.getDay() === 0 || rnd() < 0.3) continue;
    const t = k % treinos.length; k++;
    const prog = 1 + (84 - d) / 84 * 0.15;
    const ds = `${String(dia.getDate()).padStart(2, '0')}/${String(dia.getMonth() + 1).padStart(2, '0')}/${dia.getFullYear()}`;
    for (const ex of fichas[t]) {
      const p0 = base[ex] || 20 + (ex.length % 7) * 5;
      for (let s = 1; s <= 3; s++) {
        linhas.push([ds, treinos[t], ex, s, Math.max(5, 12 - s * 2 + Math.round(rnd() * 2)), Math.round(p0 * prog * (1 + s * 0.08) / 2.5) * 2.5]);
      }
    }
  }
  return linhas;
}

const abas = montarAbas(process.env.VAZIO ? [] : simular());
const { chamar } = carregarGas(abas);
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const raiz = fileURLToPath(new URL('../web/', import.meta.url));
const porta = Number(process.env.PORT || 5174);

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/api')) {
    let corpo = '';
    for await (const c of req) corpo += c;
    const { acao, dados, token } = JSON.parse(corpo);
    await new Promise((r) => setTimeout(r, 200));
    const r = chamar(acao, dados, token);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify(r));
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  try {
    const arq = join(raiz, normalize(p));
    const buf = await readFile(arq);
    res.writeHead(200, { 'Content-Type': tipos[extname(arq)] || 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404); res.end('404'); }
}).listen(porta, () => console.log(`http://localhost:${porta}`));
