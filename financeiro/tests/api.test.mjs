// Testa Api.gs com abas montadas no mesmo layout da planilha real (Nov e Out).
import assert from 'node:assert/strict';
import { Aba, carregarGas } from './gas-mock.mjs';

const d = (s) => { const [dd, mm, yy] = s.split('/').map(Number); return new Date(yy, mm - 1, dd, 12); };

function abaCategorias() {
  const a = new Aba('Categorias', 1);
  a.linha('A1', ['Grupo', 'Categorias', '', 'Grupos', 'Qtd', '', 'Cartões', 'Fecha dia', 'Vence dia', '', 'Formas de pagamento', '', 'Palavra-chave', 'Categoria']);
  const cats = [['Alimentação', 'Bebidas'], ['Alimentação', 'Ifood'], ['Alimentação', 'Supermercado'], ['Transporte', 'Uber/99'],
    ['Veículos', 'Seguro Do Veículo'], ['Financeiro e Outros', 'Assinaturas'], ['Saúde e Bem-estar', 'Academia'],
    ['Espiritual e Doações', 'Deus'], ['Espiritual e Doações', 'Igreja/Eventos'], ['Lazer e Social', 'Hobbies'], ['Veículos', 'Prestação']];
  const formas = ['Crédito Nubank', 'Crédito Mercado Pago', 'Crédito', 'Débito', 'Dinheiro', 'Pix', 'Debito Automático'];
  const cartoes = [['Nubank', 3, 10], ['Mercado Pago', 8, 13]];
  const pal = [['cerveja', 'Bebidas'], ['mercado', 'Supermercado']];
  for (let i = 0; i < 12; i++) {
    const r = i + 2;
    if (cats[i]) a.linha('A' + r, cats[i]);
    if (cartoes[i]) a.linha('G' + r, cartoes[i]);
    if (formas[i]) a.set('K' + r, formas[i]);
    if (pal[i]) a.linha('M' + r, pal[i]);
  }
  return a;
}

/** Layout de Novembro (novo). */
function abaNov() {
  const a = new Aba('Nov', 11);
  a.set('Z1', 'Y').set('B2', 'VOLTAR AO MENU').set('I2', 'NOVEMBRO').set('B6', 'RESUMO');
  a.linha('B7', ['Entradas ', 'Saídas', 'Investido', 'Saldo do mês']);
  a.linha('B10', [2800, 1650.31, 300, 849.69]);
  a.set('B12', 'Entradas');
  a.linha('K12', ['Categoria', 'Data', 'Descrição', 'Forma de pagamento', 'Pago?', 'Valor', '', 'Categoria', 'Data', 'Parcelas', 'Descrição', 'Forma de pagamento', 'Valor']);
  a.linha('B14', ['Data', 'Tipo', 'Descrição', 'Valor']);
  a.linha('B15', [d('10/11/2025'), 'Renda fixa', 'Salário', 2800]);
  a.linha('C16', ['Renda variável', 'Exemplo 2', 0]);
  for (let r = 17; r <= 29; r++) a.set('E' + r, 0);
  const fixos = [['Seguro Do Veículo', '', 'Seguro da Moto', 'Pix', true, 78.62], ['Assinaturas', '', 'Meli+', 'Pix', true, 9.9],
    ['Academia', '', 'Academia', 'Debito Automático', false, 147.25]];
  for (let r = 13; r <= 43; r++) { a.set('O' + r, false); a.set('P' + r, 0); }
  fixos.forEach((f, i) => a.linha('K' + (13 + i), f));
  const vars = [['Supermercado', d('03/10/2026'), '', 'Smart Tend Tudo', 'Débito', 32.96], ['Uber/99', d('04/10/2026'), '', 'Uber Igreja', 'Débito', 9.2],
    ['', d('19/11/2026'), '', 'Coca zero domingo', 'Débito', 11.99]];
  vars.forEach((v, i) => a.linha('R' + (13 + i), v));
  a.set('B32', 'Faturas cartões de crédito  - Apenas informativo').set('H32', 'Total investidos').set('I32', 300);
  a.linha('B34', ['Cartão', 'Prevista (lançada)', 'Fatura real', 'Vencimento', 'Pago?']).set('H34', 'Investimentos');
  a.linha('B35', ['Nubank', 0, 450.17, d('10/11/2026'), true]);
  a.linha('B36', ['Mercado Pago', 0, 349.52, d('13/11/2026'), true]);
  for (let r = 37; r <= 40; r++) a.linha('B' + r, ['', '', 0, '', false]);
  a.linha('H36', ['Local', 'Valor']).linha('H37', ['caixinha', 300]);
  for (let r = 38; r <= 48; r++) a.set('I' + r, 0);
  a.set('H52', 'Dívidas, compras parceladas e financiamentos');
  a.linha('H53', ['Forma de pagamento', 'Categoria', 'Descrição', 'Parcela atual', 'Qtd Parcelas', 'Valor parcela', 'Total dívida/compra', 'Data', 'Pago?']);
  a.linha('H54', ['Crédito', 'Prestação', 'Celular Mamãe', 9, 10, 99.9, 999, '', true]);
  a.linha('H55', ['Crédito', 'Hobbies', 'Skin Valorant', 2, 4, 63.71, 254.84, '', true]);
  for (let r = 56; r <= 80; r++) a.set('P' + r, false);
  return a;
}

/** Layout de Outubro (antigo, uma coluna deslocada). */
function abaOut() {
  const a = new Aba('Out', 10);
  a.set('AA1', 'Y').set('J2', 'OUTUBRO');
  a.linha('B7', ['Entradas ', 'Saídas', 'Investido', '', 'Saldo do mês']);
  a.linha('B10', [2800, 1705.75, 300, '', 794.25]);
  a.linha('L12', ['Categoria', 'Data', 'Descrição', 'Forma de pagamento', 'Pago?', 'Valor', '', 'Categoria', 'Data', 'Parcelas', 'Descrição', 'Forma de pagamento', 'Valor']);
  a.linha('L13', ['Deus', d('10/10/2026'), 'Dizimo', 'Pix', true, 280]);
  a.linha('S13', ['Roupa', d('13/10/2026'), '', 'Camisa social', 'Crédito', 85.92]);
  a.linha('S14', ['Ifood/99', d('13/10/2026'), '', 'ifood', 'Crédito', 0.9]);
  a.linha('B14', ['Data', 'Tipo', 'Descrição', '', 'Valor']);
  a.linha('B15', [d('09/10/2026'), 'Renda fixa', 'salario', '', 2800]);
  a.linha('B34', ['Bandeira', 'Forma de pagamento', 'Valor', '', 'Vencimento', 'Pago?']).set('I34', 'Investimentos');
  a.linha('I36', ['Local', 'Valor']);
  a.linha('I55', ['Tipo', 'Forma de pagamento', 'Credor', 'Parcela atual', 'Qtd Parcelas', 'Valor parcela', 'Total dívida/compra', 'Data', 'Pago?']);
  a.linha('I56', ['Compra parcelada', 'Crédito', 'cell da mamae', 8, 10, 99.9, 999, '', true]);
  return a;
}

function abaParcelas() {
  const a = new Aba('Parcelas', 5);
  a.set('A1', 'Compras parceladas').linha('A4', ['Ano de referência', 2026]);
  a.linha('A6', ['Forma de pagamento', 'Categoria', 'Descrição', 'Qtd parcelas', 'Total da compra', 'Valor da parcela', 'Primeira parcela', 'Última parcela', 'Valor da última parcela']);
  a.linha('A7', ['Crédito', 'Prestação', 'Celular Mamãe', 10, 999, 99.9, d('01/03/2026'), d('01/12/2026'), 99.9]);
  return a;
}

function abaInvest() {
  const a = new Aba('Investimentos', 6);
  a.linha('G9', [700, 800, 800, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000]);
  a.linha('G10', [0, 0, 0, 0, 0, 0, 0, 300, 300, 300, 300, 0]);
  return a;
}

export function montarAbas() {
  return { Categorias: abaCategorias(), Nov: abaNov(), Out: abaOut(), Parcelas: abaParcelas(), Investimentos: abaInvest() };
}
if (process.env.SO_FIXTURE) { /* importado pelo servidor de dev */ } else rodar();
function rodar() {
const abas = montarAbas();
const { chamar } = carregarGas(abas);
let ok = 0;
const t = (nome, fn) => { fn(); ok++; console.log('ok  ', nome); };

t('token errado é recusado', () => {
  const { ctx } = carregarGas(abas);
  const r = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ token: 'x', acao: 'ping' }) } }).texto);
  assert.equal(r.ok, false); assert.match(r.erro, /Token inválido/);
});

t('config lê categorias, formas, cartões, palavras e metas', () => {
  const r = chamar('config');
  assert.ok(r.ok, r.erro);
  assert.equal(r.dados.categorias.length, 11);
  assert.deepEqual(r.dados.cartoes[0], { nome: 'Nubank', fecha: 3, vence: 10 });
  assert.equal(r.dados.formas.length, 7);
  assert.equal(r.dados.palavras.mercado, 'Supermercado');
  assert.equal(r.dados.metas[10].meta, 1000);
  assert.equal(r.dados.parcelamentos[0].ultima, '2026-12-01');
});

t('Nov: resumo, entradas, fixos, variáveis, parcelas, faturas, invest', () => {
  const r = chamar('mes', { mes: 'Nov' });
  assert.ok(r.ok, r.erro);
  const m = r.dados;
  assert.deepEqual(m.resumo, { entradas: 2800, saidas: 1650.31, investido: 300, saldo: 849.69 });
  assert.equal(m.entradas.length, 2);
  assert.equal(m.entradas[0].valor, 2800);
  assert.equal(m.fixos.length, 3);
  assert.equal(m.fixos[2].pago, false);
  assert.equal(m.fixos[0].linha, 13);
  assert.equal(m.variaveis.length, 3);
  assert.equal(m.variaveis[0].grupo, 'Alimentação');
  assert.equal(m.variaveis[2].grupo, 'Sem categoria');
  assert.equal(m.parcelas.length, 2);
  assert.equal(m.parcelas[0].descricao, 'Celular Mamãe');
  assert.equal(m.faturas.length, 6 - 4 + 0, 'só cartões com nome');
  assert.equal(m.faturas[0].real, 450.17);
  assert.equal(m.investimentos[0].valor, 300);
  assert.equal(m.layoutNovo, true);
});

t('Out (layout antigo, coluna deslocada) também é lido', () => {
  const r = chamar('mes', { mes: 10 });
  assert.ok(r.ok, r.erro);
  const m = r.dados;
  assert.equal(m.resumo.saldo, 794.25);
  assert.equal(m.entradas[0].valor, 2800);
  assert.equal(m.fixos[0].descricao, 'Dizimo');
  assert.equal(m.variaveis.length, 2);
  assert.equal(m.variaveis[0].grupo, 'Outros (categorias antigas)'); // "Roupa" -> Roupas não existe nesta fixture
  assert.equal(m.variaveis[1].grupo, 'Alimentação'); // "Ifood/99" -> Ifood
  assert.equal(m.parcelas[0].descricao, 'cell da mamae');
  assert.equal(m.layoutNovo, false);
});

t('addVariavel grava na próxima linha livre (R16:W16)', () => {
  const r = chamar('addVariavel', { categoria: 'bebidas', data: '2026-11-24', descricao: 'Monster', forma: 'Débito', valor: 12 });
  assert.ok(r.ok, r.erro);
  assert.deepEqual(r.dados, { mes: 'Nov', bloco: 'variaveis', linha: 16 });
  const a = abas.Nov;
  assert.equal(a.get(16, 18), 'Bebidas');
  assert.equal(a.get(16, 19).getDate(), 24);
  assert.equal(a.get(16, 21), 'Monster');
  assert.equal(a.get(16, 22), 'Débito');
  assert.equal(a.get(16, 23), 12);
});

t('categoria inexistente é recusada', () => {
  const r = chamar('addVariavel', { categoria: 'Inventada', data: '2026-11-24', valor: 5 });
  assert.equal(r.ok, false); assert.match(r.erro, /Categoria não existe/);
});

t('valor zero é recusado', () => {
  const r = chamar('addVariavel', { data: '2026-11-24', valor: 0 });
  assert.equal(r.ok, false);
});

t('addFixo usa linha com Pago=FALSE e Valor=0 (linha 16)', () => {
  const r = chamar('addFixo', { mes: 'Nov', categoria: 'Deus', descricao: 'Dizimo', forma: 'Pix', valor: 280 });
  assert.ok(r.ok, r.erro);
  assert.equal(r.dados.linha, 16);
  assert.equal(abas.Nov.get(16, 15), false);
  assert.equal(abas.Nov.get(16, 16), 280);
});

t('marcarPago e editar com conferência de descrição', () => {
  assert.ok(chamar('marcarPago', { mes: 'Nov', bloco: 'fixos', linha: 15, pago: true }).ok);
  assert.equal(abas.Nov.get(15, 15), true);
  const ruim = chamar('editar', { mes: 'Nov', bloco: 'variaveis', linha: 16, descricaoAtual: 'Outra coisa', campos: { valor: 13 } });
  assert.equal(ruim.ok, false);
  const bom = chamar('editar', { mes: 'Nov', bloco: 'variaveis', linha: 16, descricaoAtual: 'Monster', campos: { valor: 13.5 } });
  assert.ok(bom.ok, bom.erro);
  assert.equal(abas.Nov.get(16, 23), 13.5);
});

t('apagar limpa a linha e ela volta a ser usada', () => {
  assert.ok(chamar('apagar', { mes: 'Nov', bloco: 'variaveis', linha: 16, descricaoAtual: 'Monster' }).ok);
  assert.equal(abas.Nov.get(16, 21), '');
  const r = chamar('addVariavel', { data: '2026-11-25', descricao: 'Pão', valor: 8, forma: 'Pix' });
  assert.equal(r.dados.linha, 16);
});

t('addEntrada e addInvestimento', () => {
  const e = chamar('addEntrada', { data: '2026-11-20', descricao: 'Freela', valor: 500, tipo: 'Renda variável' });
  assert.ok(e.ok, e.erro);
  assert.equal(e.dados.linha, 16); // linha do "Exemplo 2" (valor 0) é reaproveitada
  assert.equal(abas.Nov.get(16, 4), 'Freela');
  const i = chamar('addInvestimento', { mes: 'Nov', local: 'CDB', valor: 200 });
  assert.ok(i.ok, i.erro);
  assert.equal(i.dados.linha, 38);
});

t('addParcelamento escreve na aba Parcelas (A:E e G)', () => {
  const r = chamar('addParcelamento', { forma: 'Crédito Nubank', categoria: 'Hobbies', descricao: 'Fone', qtd: 5, total: 315, primeira: '2026-12-01' });
  assert.ok(r.ok, r.erro);
  assert.equal(r.dados.linha, 8);
  assert.equal(abas.Parcelas.get(8, 3), 'Fone');
  assert.equal(abas.Parcelas.get(8, 7).getMonth(), 11);
});

t('editarParcelamento troca a forma uma vez na aba Parcelas', () => {
  const ruim = chamar('editarParcelamento', { linha: 8, descricaoAtual: 'Outro', campos: { forma: 'Crédito Mercado Pago' } });
  assert.equal(ruim.ok, false);
  const r = chamar('editarParcelamento', { linha: 8, descricaoAtual: 'Fone', campos: { forma: 'Crédito Mercado Pago' } });
  assert.ok(r.ok, r.erro);
  assert.equal(abas.Parcelas.get(8, 1), 'Crédito Mercado Pago');
  assert.equal(abas.Parcelas.get(8, 3), 'Fone');
});

t('lote: um bom e um ruim', () => {
  const r = chamar('lote', { itens: [
    { id: 'a', acao: 'addVariavel', dados: { data: '2026-11-26', valor: 3, descricao: 'Bala' } },
    { id: 'b', acao: 'addVariavel', dados: { data: '2026-11-26', valor: -1 } },
  ] });
  assert.ok(r.ok);
  assert.equal(r.dados[0].ok, true); assert.equal(r.dados[1].ok, false);
});

t('addPalavra ensina palavra nova na coluna M:N', () => {
  assert.ok(chamar('addPalavra', { palavra: 'Monster', categoria: 'Bebidas' }).ok);
  assert.equal(chamar('config').dados.palavras.monster, 'Bebidas');
});

t('copiarFixos Nov -> Out não duplica Dizimo', () => {
  const r = chamar('copiarFixos', { de: 'Nov', para: 'Out' });
  assert.ok(r.ok, r.erro);
  assert.equal(r.dados.copiados, 3); // Seguro, Meli+, Academia (Dizimo já existe em Out)
});

t('ano: 12 meses, abas faltando viram erro sem quebrar', () => {
  const r = chamar('ano', { forcar: true });
  assert.ok(r.ok, r.erro);
  assert.equal(r.dados.meses.length, 12);
  assert.ok(r.dados.meses[0].erro);
  const nov = r.dados.meses[10];
  assert.ok(nov.porGrupo['Alimentação'] > 0);
  assert.ok(nov.porGrupoCat['Alimentação'].Supermercado > 0);
});


t('mesmo id enviado duas vezes grava uma vez só', () => {
  const item = { id: 'dup-1', acao: 'addVariavel', dados: { mes: 'Nov', data: '2026-11-27', valor: 7, descricao: 'Pastel', forma: 'Pix' } };
  const r1 = chamar('lote', { itens: [item] });
  const r2 = chamar('lote', { itens: [item] });
  assert.equal(r1.dados[0].dados.linha, r2.dados[0].dados.linha);
  let n = 0;
  for (let r = 13; r <= 80; r++) if (abas.Nov.get(r, 21) === 'Pastel') n++;
  assert.equal(n, 1);
  const a = chamar('addVariavel', { _id: 'dup-2', mes: 'Nov', data: '2026-11-27', valor: 9, descricao: 'Suco', forma: 'Pix' });
  const b = chamar('addVariavel', { _id: 'dup-2', mes: 'Nov', data: '2026-11-27', valor: 9, descricao: 'Suco', forma: 'Pix' });
  assert.equal(a.dados.linha, b.dados.linha);
});

t('mês pelo ciclo do salário (dia 10) e preferência alterável', () => {
  assert.equal(chamar('config').dados.prefs.diaSalario, 10);
  assert.equal(chamar('addVariavel', { data: '2026-11-08', valor: 5, descricao: 'Antes do salário', forma: 'Pix' }).dados.mes, 'Out');
  assert.equal(chamar('addVariavel', { data: '2026-11-10', valor: 5, descricao: 'No dia do salário', forma: 'Pix' }).dados.mes, 'Nov');
  assert.ok(chamar('setPrefs', { diaSalario: 5 }).ok);
  assert.equal(chamar('addVariavel', { data: '2026-11-08', valor: 5, descricao: 'Com dia 5', forma: 'Pix' }).dados.mes, 'Nov');
  assert.equal(chamar('setPrefs', { diaSalario: 40 }).ok, false);
  chamar('setPrefs', { diaSalario: 10 });
  assert.match(chamar('addVariavel', { data: '2027-01-15', valor: 5 }).erro, /Vire o ano/);
});

t('fatura prevista soma compras do período do cartão em abas diferentes', () => {
  chamar('addVariavel', { mes: 'Out', data: '2026-10-05', valor: 100, descricao: 'Tênis', forma: 'Crédito Nubank' });
  chamar('addVariavel', { mes: 'Nov', data: '2026-11-02', valor: 50, descricao: 'Livro', forma: 'Crédito Nubank' });
  chamar('addVariavel', { mes: 'Nov', data: '2026-11-03', valor: 30, descricao: 'No dia do fechamento: próxima fatura', forma: 'Crédito Nubank' });
  const f = chamar('mes', { mes: 'Nov' }).dados.faturas.find((x) => x.cartao === 'Nubank');
  assert.deepEqual(f.periodo, { de: '2026-10-03', ate: '2026-11-02' });
  assert.equal(f.prevista, 150);
  assert.deepEqual(f.aberta, { de: '2026-11-03', ate: '2026-12-02', valor: 30, qtd: 1 });
  // Fixo no cartão da própria aba entra na fatura dela.
  chamar('addFixo', { mes: 'Nov', descricao: 'Academia', valor: 20, forma: 'Crédito Nubank', categoria: 'Academia' });
  const f2 = chamar('mes', { mes: 'Nov' }).dados.faturas.find((x) => x.cartao === 'Nubank');
  assert.equal(f2.prevista, 170);
});

console.log(`\n${ok} testes ok`);
}
