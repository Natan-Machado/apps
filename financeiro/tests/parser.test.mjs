import { interpretar } from '../web/js/parser.js';
import assert from 'node:assert/strict';

const ctx = {
  hoje: new Date(2026, 11, 3, 12), // quinta-feira, 03/12/2026
  formas: ['Crédito Nubank', 'Crédito Mercado Pago', 'Crédito', 'Débito', 'Dinheiro', 'Pix', 'Debito Automático'],
  categorias: ['Bebidas', 'Ifood', 'Lanche', 'Restaurante', 'Supermercado', 'Uber/99', 'Streaming', 'Igreja/Eventos', 'Combustível'],
  palavras: {
    mercado: 'Supermercado', uber: 'Uber/99', netflix: 'Streaming', coca: 'Bebidas', monster: 'Bebidas',
    ifood: 'Ifood', 'i food': 'Ifood', marmita: 'Restaurante', gasolina: 'Combustível', 'mercado livre': 'Compras Online',
  },
};

const casos = [
  ['pedi um uber de 10 reais no débito', { valor: 10, forma: 'Débito', categoria: 'Uber/99', data: '2026-12-03', tipo: 'variavel' }],
  ['mercado 52,90 pix ontem', { valor: 52.9, forma: 'Pix', categoria: 'Supermercado', data: '2026-12-02' }],
  ['netflix 39,90 crédito nubank', { valor: 39.9, forma: 'Crédito Nubank', categoria: 'Streaming' }],
  ['coca zero no domingo 11.99 no débito', { valor: 11.99, forma: 'Débito', categoria: 'Bebidas', data: '2026-11-29', descricao: 'Coca zero' }],
  ['120 no acampamento da igreja no pix', { valor: 120, forma: 'Pix', categoria: 'Igreja/Eventos' }],
  ['tênis 600 em 3x no mercado pago', { valor: 600, parcelas: 3, forma: 'Crédito Mercado Pago', categoria: '' }],
  ['2 marmita 21,15 pix', { valor: 21.15, categoria: 'Restaurante' }],
  ['gasolina R$ 1.200,50 dia 28', { valor: 1200.5, categoria: 'Combustível', data: '2026-11-28' }],
  ['recebi salário 2800', { tipo: 'entrada', valor: 2800 }],
  ['guardei 300 na caixinha', { tipo: 'investimento', valor: 300 }],
  ['compra no mercado livre 89,90 credito', { categoria: 'Compras Online', forma: 'Crédito', valor: 89.9 }],
  ['lanche 15 19/11', { valor: 15, data: '2026-11-19', categoria: 'Lanche' }],
];

let falhas = 0;
for (const [frase, esperado] of casos) {
  const r = interpretar(frase, ctx);
  try {
    for (const [k, v] of Object.entries(esperado)) assert.equal(r[k], v, `${k}`);
    console.log('ok  ', frase, '->', JSON.stringify(r));
  } catch (e) {
    falhas++;
    console.log('FALHA', frase, '->', JSON.stringify(r), '|', e.message);
  }
}
if (falhas) { console.log(`${falhas} falha(s)`); process.exit(1); }
console.log('todos ok');
