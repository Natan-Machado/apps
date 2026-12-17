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
  constructor(nome, id) { this.nome = nome; this.id = id; this.cel = new Map(); }
  k(r, c) { return r + ',' + c; }
  set(a1, v) { const [r, c] = a1ParaRC(a1); this.cel.set(this.k(r, c), v); return this; }
  get(r, c) { const v = this.cel.get(this.k(r, c)); return v === undefined ? '' : v; }
  linha(a1, valores) { const [r, c] = a1ParaRC(a1); valores.forEach((v, i) => { if (v !== undefined && v !== null) this.cel.set(this.k(r, c + i), v); }); return this; }
  getName() { return this.nome; }
  setName(n) { this.nome = n; return this; }
  hideSheet() { this.oculta = true; return this; }
  copyTo(ss) { const a = new Aba(this.nome + ' cópia', Math.floor(Math.random() * 1e6)); a.cel = new Map(this.cel); ss._abas[a.nome] = a; const ren = a.setName.bind(a); a.setName = (n) => { delete ss._abas[a.nome]; ren(n); ss._abas[n] = a; return a; }; return a; }
  getSheetId() { return this.id; }
  getLastColumn() { let m = 1; for (const k of this.cel.keys()) m = Math.max(m, Number(k.split(',')[1])); return m; }
  getLastRow() { let m = 1; for (const [k, v] of this.cel) if (v !== '') m = Math.max(m, Number(k.split(',')[0])); return m; }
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
    return rg = {
      setNumberFormat: () => rg, setFontWeight: () => rg,
      clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) aba.cel.delete(aba.k(r + i, c + j)); return rg; },
      getValues: () => mapa((a, b) => aba.get(a, b)),
      getDisplayValues: () => mapa((a, b) => {
        const v = aba.get(a, b);
        if (v instanceof Date) return v.toLocaleDateString('pt-BR');
        if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
        return String(v);
      }),
      getValue: () => aba.get(r, c),
      setValue: (v) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) aba.cel.set(aba.k(r + i, c + j), v); return rg; },
      setValues: (vs) => { vs.forEach((l, i) => l.forEach((v, j) => aba.cel.set(aba.k(r + i, c + j), v))); return rg; },
    };
  }
}

export function carregarGas(abas, arquivo = 'apps-script/Api.gs', extras = {}) {
  const props = { APP_TOKEN: 'segredo' };
  const cache = new Map();
  let nome = 'Gastos Planejamento - 2026';
  const ss = {
    _abas: abas,
    getSheetByName: (n) => abas[n] || null,
    getSheets: () => Object.values(abas),
    insertSheet: (n) => (abas[n] = new Aba(n, Math.floor(Math.random() * 1e6))),
    deleteSheet: (a) => { delete abas[a.getName()]; },
    copy: (n) => ({ getName: () => n }),
    rename: (n) => { nome = n; },
    getName: () => nome,
    getSpreadsheetTimeZone: () => 'America/Sao_Paulo',
  };
  const pad = (n) => String(n).padStart(2, '0');
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush: () => {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k], setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k), removeAll: (ks) => ks.forEach((k) => cache.delete(k)) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => '1234-5678',
      formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : d.toISOString(),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ texto: s }) }) },
    Logger: { log: () => {} },
    console,
    ...extras,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(arquivo, 'utf8'), ctx);
  const chamar = (acao, dados) => {
    const r = ctx.doPost({ postData: { contents: JSON.stringify({ token: 'segredo', acao, dados }) } });
    return JSON.parse(r.texto);
  };
  return { ctx, chamar, cache };
}
