/**
 * LANÇAR GASTO POR TEXTO (aba MENU)
 * ---------------------------------
 * Digite na caixa amarela da aba MENU (célula E54) e tecle Enter.
 * Exemplos:
 *   pedi um uber de 10 reais no débito
 *   mercado 52,90 pix ontem
 *   netflix 39,90 crédito nubank
 *   uber 15 débito; almoço 32 pix        (vários de uma vez, separados por ;)
 *   desfazer                              (apaga o último lançamento)
 *
 * O gasto vai para a tabela "Gastos variáveis" da aba do mês (R:W, a partir da linha 13).
 * As palavras-chave -> categoria ficam na aba Categorias (colunas M e N).
 * Os cartões e as formas de pagamento vêm da aba Categorias (colunas G e K).
 *
 * Se você já tem uma função onEdit(e) no projeto, não cole a de baixo:
 * chame lancarPorTexto_(e) dentro da sua.
 */

const CFG = {
  ABA_MENU: 'MENU',
  ENTRADA: 'E54',      // caixa onde você digita
  STATUS: 'E55',       // mensagem de resultado
  LOG_LINHA: 58,       // início do histórico
  LOG_COL: 5,          // coluna E
  LOG_QTD: 10,         // quantos lançamentos mostrar
  LOG_LARGURA: 6,      // Quando | Texto | Onde | Categoria | Forma | Valor
  PRIMEIRA: 13,        // primeira linha da tabela de gastos variáveis
  ULTIMA: 80,          // última linha
  COL: { CAT: 18, DATA: 19, PARC: 20, DESC: 21, FORMA: 22, VALOR: 23 }, // R,S,T,U,V,W
  MESES: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
};

function onEdit(e) {
  lancarPorTexto_(e);
}

function lancarPorTexto_(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== CFG.ABA_MENU) return;
  const ent = sh.getRange(CFG.ENTRADA);
  if (e.range.getRow() !== ent.getRow() || e.range.getColumn() !== ent.getColumn()) return;
  const texto = String(ent.getValue()).trim();
  if (!texto) return;
  let msg;
  try {
    msg = processar_(texto, sh.getParent(), sh);
  } catch (err) {
    msg = '❌ Erro: ' + err.message;
  }
  ent.clearContent();
  sh.getRange(CFG.STATUS).setValue(msg);
}

function processar_(texto, ss, menu) {
  const partes = texto.split(/[;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  return partes.map(function (p) { return processarUm_(p, ss, menu); }).join('   |   ');
}

function processarUm_(texto, ss, menu) {
  if (/^(desfazer|undo|apagar ultimo)$/.test(norm_(texto))) return desfazer_(ss, menu);

  const p = interpretar_(texto, ss.getSheetByName('Categorias'));
  if (p.erro) return '⚠️ ' + p.erro;

  const nomeAba = CFG.MESES[p.data.getMonth()];
  const aba = ss.getSheetByName(nomeAba);
  if (!aba) return '⚠️ Não achei a aba ' + nomeAba + '.';
  if (String(aba.getRange('R12').getValue()).trim() !== 'Categoria' ||
      String(aba.getRange('W12').getValue()).trim() !== 'Valor') {
    return '⚠️ A aba ' + nomeAba + ' ainda está no layout antigo. Nada foi lançado.';
  }

  const n = CFG.ULTIMA - CFG.PRIMEIRA + 1;
  const dados = aba.getRange(CFG.PRIMEIRA, CFG.COL.CAT, n, 6).getValues();
  let linha = 0;
  for (let i = 0; i < n; i++) {
    const l = dados[i];
    if (!l[0] && !l[1] && !l[3] && !l[5]) { linha = CFG.PRIMEIRA + i; break; }
  }
  if (!linha) return '⚠️ A tabela de gastos variáveis de ' + nomeAba + ' está cheia.';

  if (p.categoria) aba.getRange(linha, CFG.COL.CAT).setValue(p.categoria);
  aba.getRange(linha, CFG.COL.DATA).setValue(p.data);
  aba.getRange(linha, CFG.COL.DESC).setValue(p.descricao);
  aba.getRange(linha, CFG.COL.FORMA).setValue(p.forma);
  aba.getRange(linha, CFG.COL.VALOR).setValue(p.valor);

  registrar_(menu, [new Date(), texto, nomeAba + '!' + linha, p.categoria || '—', p.forma, p.valor]);

  const tz = ss.getSpreadsheetTimeZone();
  let msg = '✅ ' + brl_(p.valor) + ' · ' + (p.categoria || 'sem categoria') + ' · ' + p.forma +
            ' · ' + Utilities.formatDate(p.data, tz, 'dd/MM') + ' → ' + nomeAba + ', linha ' + linha;
  if (!p.categoria) msg += '  ⚠️ categoria não identificada: escolha na célula R' + linha;
  if (p.aviso) msg += '  ⚠️ ' + p.aviso;
  return msg;
}

function registrar_(menu, linhaLog) {
  const rg = menu.getRange(CFG.LOG_LINHA, CFG.LOG_COL, CFG.LOG_QTD, CFG.LOG_LARGURA);
  const antigo = rg.getValues();
  antigo.unshift(linhaLog);
  antigo.length = CFG.LOG_QTD;
  rg.setValues(antigo);
}

function desfazer_(ss, menu) {
  const rg = menu.getRange(CFG.LOG_LINHA, CFG.LOG_COL, CFG.LOG_QTD, CFG.LOG_LARGURA);
  const log = rg.getValues();
  const ultimo = log[0];
  if (!ultimo[2]) return '⚠️ Não há nada para desfazer.';
  const m = String(ultimo[2]).match(/^(.+)!(\d+)$/);
  if (!m) return '⚠️ Não consegui localizar o último lançamento.';
  const aba = ss.getSheetByName(m[1]);
  const linha = Number(m[2]);
  if (!aba) return '⚠️ A aba ' + m[1] + ' não existe mais.';
  if (Number(aba.getRange(linha, CFG.COL.VALOR).getValue()) !== Number(ultimo[5])) {
    return '⚠️ A linha ' + linha + ' de ' + m[1] + ' foi alterada depois do lançamento. Apague manualmente.';
  }
  [CFG.COL.CAT, CFG.COL.DATA, CFG.COL.DESC, CFG.COL.FORMA, CFG.COL.VALOR].forEach(function (c) {
    aba.getRange(linha, c).clearContent();
  });
  log.shift();
  log.push(new Array(CFG.LOG_LARGURA).fill(''));
  rg.setValues(log);
  return '↩️ Desfeito: "' + ultimo[1] + '" (' + m[1] + ', linha ' + linha + ')';
}

/* ---------- interpretação do texto ---------- */

const STOP = new Set([
  'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'em', 'com', 'por', 'pra', 'para', 'pro',
  'um', 'uma', 'uns', 'umas', 'o', 'a', 'os', 'as', 'e', 'eu', 'me', 'ao', 'aos', 'via', 'num', 'numa',
  'gastei', 'gasto', 'paguei', 'pagamento', 'pago', 'pagar', 'comprei', 'compra', 'pedi', 'pedido',
  'fiz', 'foi', 'deu', 'usei', 'usando', 'custou', 'saiu', 'ficou',
  'reais', 'real', 'conto', 'contos', 'pila', 'pilas', 'paus', 'r$',
  'hoje', 'ontem', 'anteontem', 'dia',
  'cartao', 'credito', 'debito', 'automatico', 'auto', 'pix', 'dinheiro', 'especie', 'cash', 'fatura'
]);

function interpretar_(texto, catSheet) {
  let s = norm_(texto);

  if (/\b\d{1,2}\s*x\b/.test(s) || /\b(parcela|parcelas|parcelado|vezes)\b/.test(s)) {
    return { erro: 'Compra parcelada: lance na tabela de Parcelas.' };
  }

  // data
  const data = new Date();
  data.setHours(12, 0, 0, 0);
  let m;
  if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : data.getFullYear();
    data.setFullYear(ano, Number(m[2]) - 1, Number(m[1]));
    s = s.replace(m[0], ' ');
  } else if (/\banteontem\b/.test(s)) {
    data.setDate(data.getDate() - 2);
    s = s.replace(/\banteontem\b/, ' ');
  } else if (/\bontem\b/.test(s)) {
    data.setDate(data.getDate() - 1);
    s = s.replace(/\bontem\b/, ' ');
  } else if (/\bhoje\b/.test(s)) {
    s = s.replace(/\bhoje\b/, ' ');
  } else if ((m = s.match(/\bdia\s+(\d{1,2})\b/))) {
    data.setDate(Number(m[1]));
    s = s.replace(m[0], ' ');
  }

  // valor
  const re = /(r\$\s*)?(\d+(?:[.,]\d+)*)(\s*(?:reais|real|conto|contos|pila|pilas|paus))?/g;
  const cand = [];
  let mm;
  while ((mm = re.exec(s)) !== null) {
    cand.push({ txt: mm[0], num: mm[2], pre: !!mm[1], suf: !!mm[3], idx: mm.index });
  }
  if (!cand.length) return { erro: 'Não achei o valor. Ex.: "uber 10 débito".' };
  const esc = cand.find(function (c) { return c.pre || c.suf; }) ||
              cand.find(function (c) { return /[.,]\d{1,2}$/.test(c.num); }) ||
              cand[cand.length - 1];
  const valor = numero_(esc.num);
  if (!(valor > 0)) return { erro: 'Valor inválido.' };
  s = s.slice(0, esc.idx) + ' ' + s.slice(esc.idx + esc.txt.length);

  // forma de pagamento
  const formas = catSheet.getRange('K2:K12').getValues().map(function (r) { return String(r[0]); }).filter(Boolean);
  const cartoes = catSheet.getRange('G2:G7').getValues().map(function (r) { return String(r[0]); }).filter(Boolean);
  const cartao = cartoes.find(function (c) { return temPalavra_(s, norm_(c)); });
  let forma = '';
  let aviso = '';
  if (/\bdebito (automatico|auto)\b/.test(s)) forma = 'Debito Automático';
  else if (/\bdebito\b/.test(s)) forma = 'Débito';
  else if (/\bpix\b/.test(s)) forma = 'Pix';
  else if (/\b(dinheiro|especie|cash)\b/.test(s)) forma = 'Dinheiro';
  else if (cartao) forma = 'Crédito ' + cartao;
  else if (/\b(credito|cartao|fatura)\b/.test(s)) {
    if (cartoes.length === 1) {
      forma = 'Crédito ' + cartoes[0];
    } else {
      forma = 'Crédito';
      aviso = 'cartão não informado (lançado como "Crédito"). Diga o cartão, ex.: "crédito nubank".';
    }
  }
  if (!forma) return { erro: 'Faltou a forma de pagamento (débito, pix, dinheiro ou crédito + cartão).' };
  const igual = formas.find(function (f) { return norm_(f) === norm_(forma); });
  forma = igual || forma;

  // texto restante, sem cartão e sem palavras de pagamento
  let resto = s;
  if (cartao) resto = resto.replace(new RegExp('\\b' + escapar_(norm_(cartao)) + '\\b', 'g'), ' ');
  resto = resto.replace(/\b(debito automatico|debito auto|debito|credito|pix|dinheiro|especie|cash|cartao|fatura)\b/g, ' ');

  // categoria
  const ult = Math.max(catSheet.getLastRow(), 2);
  const kw = catSheet.getRange(2, 13, ult - 1, 2).getValues();
  const cats = catSheet.getRange('B2:B').getValues().map(function (r) { return String(r[0]); }).filter(Boolean);
  // vale a palavra que aparece primeiro no texto (empate: a mais longa)
  let categoria = '';
  let melhorPos = 1e9;
  let tam = 0;
  function testar(chave, cat) {
    const k = norm_(String(chave));
    if (!k || !cat) return;
    const pos = resto.search(new RegExp('(^|[^a-z0-9])' + escapar_(k) + 's?([^a-z0-9]|$)'));
    if (pos < 0) return;
    if (pos < melhorPos || (pos === melhorPos && k.length > tam)) { categoria = String(cat); melhorPos = pos; tam = k.length; }
  }
  kw.forEach(function (r) { testar(r[0], r[1]); });
  if (!categoria) cats.forEach(function (c) { testar(c, c); });
  if (categoria && cats.indexOf(categoria) < 0) categoria = '';

  // descrição
  const cartTokens = cartao ? norm_(cartao).split(' ') : [];
  const tokens = texto.split(/\s+/).map(function (t) {
    return t.replace(/^[,.;:!?()"']+|[,.;:!?()"']+$/g, '');
  }).filter(function (t) {
    const k = norm_(t).replace(/[^a-z0-9$]/g, '');
    if (!k) return false;
    if (STOP.has(k)) return false;
    if (/^(r\$)?\d+$/.test(k)) return false;
    if (cartTokens.indexOf(k) >= 0) return false;
    return true;
  });
  let descricao = tokens.join(' ');
  if (!descricao) descricao = categoria || 'Gasto';
  descricao = descricao.charAt(0).toUpperCase() + descricao.slice(1);

  return { valor: valor, data: data, forma: forma, categoria: categoria, descricao: descricao, aviso: aviso };
}

function numero_(t) {
  if (t.indexOf(',') >= 0 && t.indexOf('.') >= 0) return parseFloat(t.replace(/\./g, '').replace(',', '.'));
  if (t.indexOf(',') >= 0) return parseFloat(t.replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseFloat(t.replace(/\./g, ''));
  return parseFloat(t);
}

function norm_(t) {
  return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function escapar_(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function temPalavra_(s, w) {
  return new RegExp('(^|[^a-z0-9])' + escapar_(w) + 's?([^a-z0-9]|$)').test(s);
}

function brl_(v) {
  return 'R$ ' + v.toFixed(2).replace('.', ',');
}