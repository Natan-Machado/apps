// Planilha de teste com o mesmo layout da "Gestao Treinamento".
import { Aba } from './gas-mock.mjs';

export const FICHAS = {
  'Exercicios Push': ['Pack Dack', 'Supino Máquina', 'Supino Inclinado Máquina', 'Triceps Polia Alta', 'Elevação Lateral (Alter)'],
  'Exercicios Pull': ['Remada Cavalinho (Triângulo)', 'Pulley Frente (Barra)', 'Remada Baixa (Barra)', 'Rosca na Polia'],
  'Exercicios Legs (quad)': ['Cadeira Extensora', 'LegPress', 'Panturrilha Smith'],
  'Upper': ['Supino Inclinado Com Alter', 'Pulley Frente (Triângulo)'],
  'Lower (post)': ['Cadeira Flexora', 'Stiff', 'Hack Machine'],
};

export function cadastro() {
  const treinos = ['Push', 'Pull', 'Legs (quad)', 'Upper', 'Lower (post)'];
  const exercicios = [...new Set(['Escada', ...Object.values(FICHAS).flat()])];
  const cabFichas = Object.keys(FICHAS);
  const linhas = Math.max(exercicios.length, 10) + 1;
  const m = Array.from({ length: linhas }, () => Array(8 + cabFichas.length).fill(''));
  m[0][0] = 'Nome Aluno'; m[0][2] = 'Local'; m[0][4] = 'Treino'; m[0][6] = 'Exercício';
  m[1][0] = 'Natan'; m[1][2] = 'Smart Fit (alpes)';
  treinos.forEach((t, i) => { m[i + 1][4] = t; });
  exercicios.forEach((x, i) => { m[i + 1][6] = x; });
  cabFichas.forEach((cab, j) => { m[0][8 + j] = cab; FICHAS[cab].forEach((x, i) => { m[i + 1][8 + j] = x; }); });
  return new Aba('Cadastro').carregar(m);
}

const d = (s) => { const [dd, mm, aa] = s.split('/').map(Number); return new Date(aa, mm - 1, dd, 12); };

/** Base com as linhas antigas (sem ID, fórmulas por linha em I..L). */
export function base(linhas = BASE_PADRAO) {
  const m = [['Data', 'Nome Aluno', 'Local', 'Treino', 'Exercício', 'N Série', 'QTD Repetições', 'QTD Peso', 'Dia', 'Mês', 'Ano', 'N Semana']];
  linhas.forEach(([data, treino, ex, serie, reps, peso]) => m.push([d(data), 'Natan', 'Smart Fit (alpes)', treino, ex, serie, reps, peso, 1, '10/2025', 2025, 40]));
  const aba = new Aba('Base', 11000).carregar(m);
  aba.tabela = true; // a Base real é uma "Tabela" do Sheets
  // Fórmulas originais por linha (I..L). As linhas antigas da planilha real perderam
  // essas fórmulas numa versão anterior do app; a linha 3 simula isso.
  for (let l = 2; l <= linhas.length + 1; l++) if (l !== 3) { aba.form.set(aba.k(l, 9), `=DAY(A${l})`); aba.form.set(aba.k(l, 10), `=TEXT(A${l},"mm/yyyy")`); }
  return aba;
}

export const BASE_PADRAO = [
  ['01/10/2025', 'Pull', 'Remada Baixa (Barra)', 1, 12, 45],
  ['01/10/2025', 'Pull', 'Remada Baixa (Barra)', 2, 10, 59],
  ['01/10/2025', 'Pull', 'Remada Baixa (Barra)', 3, 6, 66],
  ['01/10/2025', 'Legs (quad)', 'Cadeira Extensora', 1, 12, 86],
  ['01/10/2025', 'Legs (quad)', 'Cadeira Extensora', 2, 8, 104],
  ['06/10/2025', 'Push', 'Escada', 1, 1, 30],
  ['08/10/2025', 'Legs (quad)', 'Cadeira Extensora', 1, 12, 90],
  ['08/10/2025', 'Legs (quad)', 'Cadeira Extensora', 2, 12, 110],
];

export function montarAbas(linhas) {
  return { Cadastro: cadastro(), Base: base(linhas) };
}
