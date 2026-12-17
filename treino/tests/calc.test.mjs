// Testa os cálculos do app (web/js/calc.js).
import assert from 'node:assert/strict';
import * as C from '../web/js/calc.js';

let ok = 0;
const teste = (nome, fn) => { fn(); ok++; console.log('  ✓', nome); };
console.log('calc.test');

const S = (data, treino, exercicio, serie, reps, peso) => ({ id: `${data}${exercicio}${serie}`, data, aluno: 'Natan', local: 'X', treino, exercicio, serie, reps, peso });
const series = [
  S('2025-10-01', 'Pull', 'Remada', 1, 12, 45), S('2025-10-01', 'Pull', 'Remada', 2, 10, 59),
  S('2025-10-01', 'Pull', 'Rosca', 1, 12, 14),
  S('2025-10-03', 'Push', 'Supino', 1, 12, 40), S('2025-10-03', 'Push', 'Escada', 1, 1, 30),
  S('2025-10-06', 'Pull', 'Remada', 1, 12, 50), S('2025-10-06', 'Pull', 'Remada', 2, 12, 60),
];

teste('expandir converte o formato compacto', () => {
  const [x] = C.expandir([['id1', '2025-10-01', 'Natan', 'L', 'Pull', 'Remada', 1, 12, 45, '']]);
  assert.deepEqual(x, { id: 'id1', data: '2025-10-01', aluno: 'Natan', local: 'L', treino: 'Pull', exercicio: 'Remada', serie: 1, reps: 12, peso: 45, obs: '' });
});

teste('sessões agrupam por data + treino, mais recente primeiro', () => {
  const s = C.sessoes(series);
  assert.deepEqual(s.map((x) => `${x.data} ${x.treino}`), ['2025-10-06 Pull', '2025-10-03 Push', '2025-10-01 Pull']);
  assert.equal(s[2].exercicios.length, 2);
  assert.equal(s[2].volume, 12 * 45 + 10 * 59 + 12 * 14);
  assert.equal(s[1].volume, 12 * 40, 'cardio não soma volume');
});

teste('mesmo dia: o treino registrado por último vem primeiro', () => {
  const s = C.sessoes([S('2025-10-06', 'Push', 'Supino', 1, 10, 40), S('2025-10-06', 'Legs', 'Leg', 1, 10, 100)]);
  assert.deepEqual(s.map((x) => x.treino), ['Legs', 'Push']);
});

teste('1RM de Epley', () => {
  assert.equal(C.rm1(100, 1), 100);
  assert.equal(Math.round(C.rm1(100, 10)), 133);
  assert.equal(C.rm1(0, 10), 0);
});

teste('histórico e última vez de um exercício', () => {
  const h = C.historicoExercicio(series, 'Remada');
  assert.deepEqual(h.map((d) => [d.data, d.cargaMax]), [['2025-10-01', 59], ['2025-10-06', 60]]);
  assert.equal(C.ultimaVez(series, 'Remada', '2025-10-06').data, '2025-10-01', 'antesDe é exclusivo');
  assert.equal(C.ultimaVez(series, 'Remada').data, '2025-10-06');
  assert.equal(C.ultimaVez(series, 'Nada'), null);
});

teste('recordes: guarda o melhor e os eventos de superação', () => {
  const r = C.recordes(series);
  assert.equal(r.porEx.Remada.carga, 60);
  assert.ok(!r.porEx.Escada, 'cardio fica fora');
  assert.deepEqual(r.eventos.filter((e) => e.tipo === 'carga').map((e) => [e.exercicio, e.antes, e.valor]), [['Remada', 59, 60]]);
});

teste('sugestão de carga: só quando bateu as reps em todas', () => {
  assert.equal(C.sugestao(C.ultimaVez(series, 'Remada'), { repsAlvo: 12 })?.tipo, 'subir');
  assert.equal(C.sugestao(C.ultimaVez(series, 'Remada', '2025-10-06'), { repsAlvo: 12 }), null);
  assert.equal(C.sugestao(null), null);
});

teste('preencher usa a mesma série da última vez (ou a última que houver)', () => {
  const u = C.ultimaVez(series, 'Remada');
  assert.deepEqual(C.preencher(u, 2), { reps: 12, peso: 60 });
  assert.deepEqual(C.preencher(u, 4), { reps: 12, peso: 60 });
  assert.deepEqual(C.preencher(null, 1), { reps: '', peso: '' });
});

teste('próximo treino segue a rotação das fichas', () => {
  const ordem = ['Push', 'Pull', 'Legs'];
  assert.equal(C.proximoTreino(C.sessoes(series), ordem), 'Legs');
  assert.equal(C.proximoTreino([], ordem), 'Push');
  assert.equal(C.proximoTreino([{ treino: 'Legs' }], ordem), 'Push');
  assert.equal(C.proximoTreino([], []), null);
});

teste('semanas, sequência e volume semanal', () => {
  const hoje = new Date(2025, 9, 8, 12); // quarta, 08/10/2025
  const sems = C.semanas(C.sessoes(series), hoje, 3);
  assert.deepEqual(sems.map((s) => [s.inicio, s.dias]), [['2025-09-22', 0], ['2025-09-29', 2], ['2025-10-06', 1]]);
  assert.equal(C.sequencia(sems, 2), 1, 'semana atual ainda não bateu; conta a anterior');
  assert.equal(C.sequencia(sems, 1), 2);
  const v = C.volumeSemanal(series, hoje, 2);
  assert.equal(v[1].volume, 12 * 50 + 12 * 60);
  assert.equal(v[0].series, 5);
});

teste('média por nº da série (igual à tabela do Dashboard)', () => {
  const m = C.mediaPorSerie(series.filter((s) => s.exercicio === 'Remada'));
  assert.deepEqual(m.map((x) => [x.serie, x.n, x.reps, x.peso]), [[1, 2, 12, 47.5], [2, 2, 11, 59.5]]);
});

console.log(`${ok} testes ok\n`);
