// Testa a leitura do extrato CSV e o cruzamento com o que já está na planilha.
import assert from 'node:assert/strict';
import { lerExtrato, cruzar } from '../web/js/extrato.js';

const csv = `Data,Valor,Identificador,Descrição
01/11/2026,-5.90,aaa,Compra no débito - PADARIA BOA
04/11/2026,-20.09,bbb,Transferência enviada pelo Pix - 99 FOOD LTDA - 60.112.920/0001-23 - 99PAY IP S.A. (0769) Agência: 1 Conta: 1
04/11/2026,28.12,ccc,Transferência recebida pelo Pix - FULANO DE TAL - •••.429.031-•• - MERCADO PAGO IP LTDA. (0323) Agência: 1 Conta: 2
08/11/2026,12.00,ddd,Valor adicionado na conta por cartão de crédito - Valor adicionado para Pix no Crédito
08/11/2026,-12.00,ddd,Transferência enviada pelo Pix - BELTRANO - •••.550.861-•• - NU PAGAMENTOS - IP (0260) Agência: 1 Conta: 3
10/11/2026,-450.17,eee,Pagamento de fatura
13/11/2026,-300.00,fff,Transferência enviada pelo Pix - FULANO DE TAL - •••.429.031-•• - MERCADO PAGO IP LTDA. (0323) Agência: 1 Conta: 2
23/11/2026,-12.00,ggg,Compra no débito - 54.973.254 JOAO PEDRO`;

const { banco, itens } = lerExtrato(csv);
assert.equal(banco, 'Nubank (conta)');
const por = Object.fromEntries(itens.map((x) => [x.id + (x.saida ? '' : '+'), x]));
assert.equal(por['nu-aaa'].forma, 'Débito');
assert.equal(por['nu-aaa'].nome, 'Padaria Boa');
assert.equal(por['nu-bbb'].nome, '99 Food');
assert.equal(por['nu-bbb'].forma, 'Pix');
assert.equal(por['nu-ddd'].forma, 'Crédito Nubank', 'Pix no crédito vai para o cartão');
assert.ok(por['nu-ddd+'].ignorar);
assert.ok(por['nu-eee'].ignorar, 'pagamento de fatura ignorado');
assert.ok(por['nu-fff'].ignorar, 'mesmo nome envia e recebe: entre contas');
assert.equal(por['nu-ggg'].nome, 'Joao Pedro');

const cruz = cruzar(itens, [
  { valor: 5.9, data: '2026-11-02', descricao: 'Pão', onde: 'Out' },
  { valor: 12, data: '2026-11-23', descricao: 'Lanche', onde: 'Nov' },
]);
const c = Object.fromEntries(cruz.filter((x) => x.saida).map((x) => [x.id, x]));
assert.ok(c['nu-aaa'].lancado, '1 dia de diferença casa');
assert.ok(c['nu-ggg'].lancado, 'o 12 do dia 23 casa com o lançamento do dia 23');
assert.equal(c['nu-ddd'].lancado, null, 'o 12 do dia 08 fica livre (cada lançamento casa uma vez)');

const cartao = lerExtrato('date,title,amount\n2026-11-05,Loja X - Parcela 2/3,59.90\n2026-11-10,Pagamento recebido,-500');
assert.equal(cartao.itens[0].forma, 'Crédito Nubank');
assert.equal(cartao.itens[0].nome, 'Loja X');
assert.ok(cartao.itens[1].ignorar);

assert.throws(() => lerExtrato('a,b\n1,2'), /não reconhecido/);
console.log('extrato: ok');
