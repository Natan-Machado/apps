// Simulador mínimo do Apps Script (SpreadsheetApp etc.) para testar Api.gs no Node.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function a1ParaRC(a1) {
  const m = a1.match(/^([A-Z]+)(\d+)$/);
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return [Number(m[2]), c];
}

export class Aba {
  constructor(nome, linhasMax = 1000) { this.nome = nome; this.cel = new Map(); this.form = new Map(); this.maxRows = linhasMax; }
  k(r, c) { return r + ',' + c; }
  /** Preenche a partir de uma matriz (linha 1 = cabeçalho). */
  carregar(matriz) { matriz.forEach((l, i) => l.forEach((v, j) => { if (v !== '' && v != null) this.cel.set(this.k(i + 1, j + 1), v); })); return this; }
  get(r, c) { const v = this.cel.get(this.k(r, c)); return v === undefined ? '' : v; }
  getName() { return this.nome; }
  setFrozenRows() { return this; }
  getMaxRows() { return this.maxRows; }
  getLastColumn() { let m = 0; for (const [k, v] of this.cel) if (v !== '') m = Math.max(m, Number(k.split(',')[1])); return m; }
  getLastRow() { let m = 0; for (const [k, v] of this.cel) if (v !== '') m = Math.max(m, Number(k.split(',')[0])); return m; }
  deleteRow(r) {
    const nova = new Map();
    for (const [k, v] of this.cel) {
      const [a, b] = k.split(',').map(Number);
      if (a === r) continue;
      nova.set(this.k(a > r ? a - 1 : a, b), v);
    }
    this.cel = nova;
  }
  getRange(r, c, nr = 1, nc = 1) {
    if (typeof r === 'string') {
      const [a, b] = r.split(':');
      const [r1, c1] = a1ParaRC(a);
      const [r2, c2] = b ? a1ParaRC(b) : [r1, c1];
      return this.getRange(r1, c1, r2 - r1 + 1, c2 - c1 + 1);
    }
    const aba = this;
    let rg;
    const mapa = (fn) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(r + i, c + j)));
    const por = (fn) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) fn(r + i, c + j, i, j); };
    return rg = {
      setNumberFormat: () => rg, setFontWeight: () => rg,
      clearContent: () => { por((a, b) => { aba.cel.delete(aba.k(a, b)); aba.form.delete(aba.k(a, b)); }); return rg; },
      getValues: () => mapa((a, b) => aba.get(a, b)),
      getValue: () => aba.get(r, c),
      getFormula: () => aba.form.get(aba.k(r, c)) || '',
      getFormulas: () => mapa((a, b) => aba.form.get(aba.k(a, b)) || ''),
      setFormulaR1C1: (f) => {
        if (aba.tabela && r === 1) throw new Error('Não é possível usar fórmulas em uma linha de cabeçalho de tabela.');
        por((a, b) => { aba.form.set(aba.k(a, b), f.replace(/RC1/g, 'A' + a)); aba.cel.set(aba.k(a, b), '(fórmula)'); }); return rg;
      },
      setFormulas: (fs) => {
        if (aba.tabela && r === 1) throw new Error('Não é possível usar fórmulas em uma linha de cabeçalho de tabela.'); fs.forEach((l, i) => l.forEach((f, j) => { aba.form.set(aba.k(r + i, c + j), f); aba.cel.set(aba.k(r + i, c + j), '(fórmula)'); })); return rg; },
      setValue: (v) => { por((a, b) => aba.cel.set(aba.k(a, b), v)); return rg; },
      setValues: (vs) => {
        if (vs.length !== nr || vs.some((l) => l.length !== nc)) throw new Error(`setValues: tamanho ${vs.length}x${vs[0]?.length} != ${nr}x${nc}`);
        vs.forEach((l, i) => l.forEach((v, j) => { if (typeof v === 'string' && v.startsWith('=')) aba.form.set(aba.k(r + i, c + j), v); aba.cel.set(aba.k(r + i, c + j), v); })); return rg;
      },
      createTextFinder: (txt) => {
        let fim = false;
        return {
          matchEntireCell() { return this; },
          findNext() {
            if (fim) return null; fim = true;
            for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
              if (String(aba.get(r + i, c + j)) === txt) return { getRow: () => r + i };
            }
            return null;
          },
        };
      },
    };
  }
}

export function carregarGas(abas, arquivos = ['apps-script/Api.gs', 'tests/token-teste.gs'], props = {}) {
  const ss = {
    getSheetByName: (n) => abas[n] || null,
    getSheets: () => Object.values(abas),
    insertSheet: (n) => (abas[n] = new Aba(n)),
    deleteSheet: (a) => { delete abas[a.getName()]; },
    getName: () => 'Gestao Treinamento',
    getSpreadsheetLocale: () => 'pt_BR',
  };
  let uuid = 0;
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush: () => {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => `0000-${String(++uuid).padStart(12, '0')}` },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ texto: s }) }) },
    Logger: { log: () => {} },
    console,
  };
  vm.createContext(ctx);
  for (const a of arquivos) vm.runInContext(readFileSync(a, 'utf8'), ctx);
  const chamar = (acao, dados, token = 'segredo') => {
    const r = ctx.doPost({ postData: { contents: JSON.stringify({ token, acao, dados }) } });
    return JSON.parse(r.texto);
  };
  return { ctx, chamar };
}
