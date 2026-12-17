// Servidor local: serve web/ e simula o Apps Script em POST /api (dados de teste).
process.env.SO_FIXTURE = '1';
const { createServer } = await import('node:http');
const { readFile } = await import('node:fs/promises');
const { extname, join, normalize } = await import('node:path');
const { carregarGas } = await import('./gas-mock.mjs');
const { montarAbas } = await import('./api.test.mjs');

const { Aba } = await import('./gas-mock.mjs');
const abas = montarAbas();
// Cria Dez no layout novo (cópia de Nov) para o mês corrente ter dados.
abas.Dez = Object.assign(new Aba('Dez', 12), { cel: new Map(abas.Nov.cel) });
const PrepararMes = { preparar: () => 'simulado' };
const { chamar } = carregarGas(abas, 'apps-script/Api.gs', { PrepararMes });
// DEV_ARQUIVO=1: simula que 2026 já foi arquivado (para testar o seletor de ano).
if (process.env.DEV_ARQUIVO) console.log('virada simulada:', JSON.stringify(chamar('virarAno', { confirmar: 'SIM', forcar: true })));
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const raiz = (await import('node:url')).fileURLToPath(new URL('../web/', import.meta.url));
const porta = Number(process.env.PORT || 5173);

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/api')) {
    let corpo = '';
    for await (const c of req) corpo += c;
    const { acao, dados, token } = JSON.parse(corpo);
    await new Promise((r) => setTimeout(r, 150));
    const r = token === 'segredo' ? chamar(acao, dados) : { ok: false, erro: 'Token inválido.' };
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
