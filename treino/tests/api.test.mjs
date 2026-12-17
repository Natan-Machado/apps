// Testa a API (apps-script/Api.gs) contra uma planilha simulada.
import assert from 'node:assert/strict';
import { carregarGas, Aba } from './gas-mock.mjs';
import { montarAbas } from './fixture.mjs';

let ok = 0;
const teste = (nome, fn) => { fn(); ok++; console.log('  ✓', nome); };
console.log('api.test');

const abas = montarAbas();
const { chamar } = carregarGas(abas);
const B = abas.Base, CAD = abas.Cadastro;

teste('token errado é recusado', () => {
  const r = chamar('ping', {}, 'errado');
  assert.equal(r.ok, false);
  assert.match(r.erro, /Token inválido/);
});

teste('dados: prepara a Base (IDs, cabeçalhos, fórmulas) e lê tudo', () => {
  const r = chamar('dados');
  assert.equal(r.ok, true, r.erro);
  assert.equal(B.get(1, 13), 'ID');
  assert.equal(B.get(1, 14), 'Obs');
  assert.equal(B.getRange(1, 9).getFormula(), '', 'cabeçalho da Tabela fica sem fórmula');
  assert.equal(B.getRange(3, 9).getFormula(), '=DAY(A3)', 'fórmula que faltava voltou');
  assert.equal(B.getRange(9, 12).getFormula(), '=WEEKNUM(A9)');
  for (let l = 2; l <= 9; l++) assert.ok(B.get(l, 13), `linha ${l} ganhou ID`);
  const { cadastro, series } = r.dados;
  assert.equal(series.length, 8);
  assert.deepEqual(series[0].slice(1, 9), ['2025-10-01', 'Natan', 'Smart Fit (alpes)', 'Pull', 'Remada Baixa (Barra)', 1, 12, 45]);
  assert.deepEqual(cadastro.treinos, ['Push', 'Pull', 'Legs (quad)', 'Upper', 'Lower (post)']);
  assert.deepEqual(cadastro.fichas.map((f) => f.treino), ['Push', 'Pull', 'Legs (quad)', 'Upper', 'Lower (post)']);
  assert.equal(cadastro.fichas[0].exercicios[0], 'Pack Dack');
});

teste('dados de novo não troca os IDs', () => {
  const antes = B.get(2, 13);
  chamar('dados');
  assert.equal(B.get(2, 13), antes);
});

teste('addSerie grava no fim da Base com o ID do app', () => {
  const r = chamar('addSerie', { id: 'sabc1', data: '2026-12-14', aluno: 'Natan', local: 'Smart Fit (alpes)', treino: 'Push', exercicio: 'Pack Dack', serie: 1, reps: 10, peso: 72.5 });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.dados.linha, 10);
  assert.equal(B.get(10, 5), 'Pack Dack');
  assert.equal(B.get(10, 8), 72.5);
  assert.equal(B.get(10, 13), 'sabc1');
  assert.equal(B.getRange(10, 10).getFormula(), '=TEXT(A10;"mm/yyyy")', 'linha nova ganha as fórmulas');
  assert.equal(Object.prototype.toString.call(B.get(10, 1)), '[object Date]');
  assert.equal(B.get(10, 1).getDate(), 14);
});

teste('addSerie repetido (reenvio da fila) não duplica', () => {
  const r = chamar('addSerie', { id: 'sabc1', data: '2026-12-14', treino: 'Push', exercicio: 'Pack Dack', serie: 1, reps: 10, peso: 72.5 });
  assert.equal(r.dados.repetida, true);
  assert.equal(B.getLastRow(), 10);
});

teste('validação: sem exercício ou data inválida', () => {
  assert.match(chamar('addSerie', { id: 'x1', data: '2026-12-14', treino: 'Push' }).erro, /exercício/);
  assert.match(chamar('addSerie', { id: 'x2', data: '14/12', treino: 'Push', exercicio: 'A' }).erro, /Data inválida/);
});

teste('editarSerie muda a linha certa', () => {
  const r = chamar('editarSerie', { id: 'sabc1', data: '2026-12-14', aluno: 'Natan', local: 'Smart Fit (alpes)', treino: 'Push', exercicio: 'Pack Dack', serie: 2, reps: 8, peso: 75, obs: 'pesado' });
  assert.equal(r.ok, true, r.erro);
  assert.equal(B.get(10, 6), 2);
  assert.equal(B.get(10, 8), 75);
  assert.equal(B.get(10, 14), 'pesado');
});

teste('lote: um item ruim não impede os outros', () => {
  const r = chamar('lote', { itens: [
    { id: 'q1', acao: 'addSerie', dados: { id: 'sq1', data: '2026-12-14', treino: 'Push', exercicio: 'Supino Máquina', serie: 1, reps: 12, peso: 45 } },
    { id: 'q2', acao: 'addSerie', dados: { id: 'sq2', data: '2026-12-14', treino: 'Push' } },
    { id: 'q3', acao: 'addSerie', dados: { id: 'sq3', data: '2026-12-14', treino: 'Push', exercicio: 'Supino Máquina', serie: 2, reps: 10, peso: 50 } },
  ] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.dados.map((x) => x.ok), [true, false, true]);
  assert.equal(B.getLastRow(), 12);
});

teste('apagarSerie remove a linha; apagar de novo não dá erro', () => {
  const r = chamar('apagarSerie', { id: 'sq1' });
  assert.equal(r.dados.apagada, true);
  assert.equal(B.getLastRow(), 11);
  assert.equal(B.get(11, 13), 'sq3');
  assert.equal(chamar('apagarSerie', { id: 'sq1' }).dados.jaApagada, true);
});

teste('salvarFicha atualiza a coluna existente (inclusive encurtando)', () => {
  const r = chamar('salvarFicha', { treino: 'Upper', exercicios: ['Desenvolvimento'] });
  assert.equal(r.ok, true, r.erro);
  const cad = chamar('dados').dados.cadastro;
  assert.deepEqual(cad.fichas.find((f) => f.treino === 'Upper').exercicios, ['Desenvolvimento']);
  assert.ok(cad.exercicios.includes('Desenvolvimento'), 'exercício novo entrou no catálogo');
});

teste('salvarFicha cria treino novo em coluna nova', () => {
  chamar('salvarFicha', { treino: 'Full Body', exercicios: ['LegPress', 'Supino Máquina', 'LegPress'] });
  const cad = chamar('dados').dados.cadastro;
  const f = cad.fichas.find((x) => x.treino === 'Full Body');
  assert.deepEqual(f.exercicios, ['LegPress', 'Supino Máquina']);
  assert.ok(cad.treinos.includes('Full Body'));
  assert.equal(CAD.get(1, f.coluna), 'Full Body');
});

teste('apagarFicha tira a ficha e o treino da lista', () => {
  chamar('apagarFicha', { treino: 'Full Body' });
  const cad = chamar('dados').dados.cadastro;
  assert.ok(!cad.fichas.some((x) => x.treino === 'Full Body'));
  assert.ok(!cad.treinos.includes('Full Body'));
  assert.equal(cad.treinos.length, 5);
});

teste('addCadastro não duplica (ignora acento e maiúsculas)', () => {
  assert.equal(chamar('addCadastro', { tipo: 'local', nome: 'Academia do Prédio' }).dados.novo, true);
  assert.equal(chamar('addCadastro', { tipo: 'local', nome: 'academia do predio' }).dados.novo, false);
  assert.deepEqual(chamar('dados').dados.cadastro.locais, ['Smart Fit (alpes)', 'Academia do Prédio']);
});

teste('a mesma série com outro ID não duplica a linha', () => {
  const abas2 = { 'Página1': new Aba('Página1') };
  const g = carregarGas(abas2, undefined, { ALUNO: 'Ana' });
  g.chamar('dados');
  const d = { data: '2026-12-15', aluno: 'Ana', local: 'X', treino: 'A', exercicio: 'LegPress', serie: 1, reps: 12, peso: 80 };
  const r1 = g.chamar('addSerie', { ...d, id: 'a1' });
  const r2 = g.chamar('addSerie', { ...d, id: 'a2' });
  assert.equal(r2.ok, true, r2.erro);
  assert.equal(r2.dados.repetida, true);
  assert.equal(r2.dados.linha, r1.dados.linha);
  assert.equal(g.chamar('dados').dados.series.length, 1);
  assert.equal(g.chamar('addSerie', { ...d, id: 'a3', serie: 2 }).dados.repetida, undefined);
  assert.equal(g.chamar('dados').dados.series.length, 2);
});

teste('pessoa nova: só o catálogo de exercícios vem da planilha de origem', () => {
  const abas2 = { 'Página1': new Aba('Página1') };
  const g = carregarGas(abas2, ['apps-script/Api.gs', 'tests/token-teste.gs', 'tests/pessoa-teste.gs']);
  const c = g.chamar('dados').dados.cadastro;
  assert.deepEqual(c.alunos, ['Bia']);
  assert.deepEqual(c.exercicios, ['Remada Curvada', 'Agachamento Livre']);
  assert.deepEqual(c.locais, []);
  assert.deepEqual(c.fichas, []);
});

teste('planilha em branco: cria Cadastro e Base e já aceita séries', () => {
  const abas2 = { 'Página1': new Aba('Página1') };
  const g = carregarGas(abas2, undefined, { ALUNO: 'Ana' });
  const r = g.chamar('dados');
  assert.equal(r.ok, true, r.erro);
  assert.ok(abas2.Cadastro && abas2.Base && !abas2['Página1']);
  assert.deepEqual(r.dados.cadastro.alunos, ['Ana']);
  assert.ok(r.dados.cadastro.exercicios.includes('LegPress'));
  assert.equal(r.dados.series.length, 0);
  assert.equal(g.chamar('salvarFicha', { treino: 'A', exercicios: ['LegPress', 'Stiff'] }).ok, true);
  const add = g.chamar('addSerie', { id: 'n1', data: '2026-12-15', aluno: 'Ana', local: 'Smart Fit (T2)', treino: 'A', exercicio: 'LegPress', serie: 1, reps: 12, peso: 80 });
  assert.equal(add.dados.linha, 2);
  const d = g.chamar('dados').dados;
  assert.deepEqual(d.cadastro.fichas.map((f) => [f.treino, f.exercicios]), [['A', ['LegPress', 'Stiff']]]);
  assert.equal(d.series.length, 1);
});

console.log(`${ok} testes ok\n`);
