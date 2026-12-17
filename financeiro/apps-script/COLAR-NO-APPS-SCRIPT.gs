/**
 * API do app "Meu Financeiro".
 *
 * Cole este arquivo como um NOVO arquivo (Api.gs) no Apps Script da planilha
 * "Gastos Planejamento - 2026" (Extensões > Apps Script). Ele não altera os
 * scripts que já existem lá.
 *
 * O app (PWA) conversa com a planilha por aqui: lê os meses e grava os lançamentos
 * direto nas abas, no mesmo lugar onde você digitaria à mão. As fórmulas da
 * planilha continuam funcionando normalmente.
 *
 * Segurança: toda requisição precisa do token salvo em
 * Propriedades do script > APP_TOKEN. Rode a função configurarToken() uma vez.
 */

var FinApp = (function () {

var MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
var MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto',
  'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// Quantas linhas cada bloco tem nas abas dos meses (layout de Novembro).
var LINHAS_ENTRADAS = 15;   // E15:E29
var LINHAS_FIXOS = 31;      // P13:P43
var LINHAS_VARIAVEIS = 68;  // W13:W80 (as fórmulas de fatura somam até a linha 80)
var LINHAS_INVEST = 12;     // I37:I48
var LINHAS_PARCELAS = 27;   // linhas 54 a 80

// Categorias antigas (meses antes de Novembro) -> categoria nova, só para os gráficos.
var CATEGORIA_ANTIGA = {
  'Roupa': 'Roupas', 'Ifood/99': 'Ifood', 'Mercado': 'Supermercado',
  'Uber/transporte': 'Uber/99', 'Beleza': 'Cosméticos', 'Presentes': 'Presente',
  'Educação': 'Cursos', 'Contas': 'Imposto/Tributos', 'Casa': 'Casa/Utensílios',
  'Lazer': 'Hobbies', 'Saúde': 'Academia', 'Alimentação': 'Lanche'
};

/* ============================== Configuração ============================== */

/** Rode uma vez no editor: gera o token que você vai colar no app. */
function configurarTokenInterno() {
  var token = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('APP_TOKEN', token);
  Logger.log('Token do app (copie e cole na tela de Configurações do app): ' + token);
  return token;
}

/* ================================ HTTP ==================================== */

function doGetInterno(e) {
  return responder_(function () {
    var p = (e && e.parameter) || {};
    exigirToken_(p.token);
    return executar_(p.acao, p.dados ? JSON.parse(p.dados) : {});
  });
}

function doPostInterno(e) {
  return responder_(function () {
    var corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    exigirToken_(corpo.token);
    return executar_(corpo.acao, corpo.dados || {});
  });
}

function responder_(fn) {
  var saida;
  try {
    saida = { ok: true, dados: fn() };
  } catch (err) {
    saida = { ok: false, erro: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(saida))
    .setMimeType(ContentService.MimeType.JSON);
}

function exigirToken_(token) {
  var certo = PropertiesService.getScriptProperties().getProperty('APP_TOKEN');
  if (!certo) throw new Error('Token não configurado. Rode configurarToken() no Apps Script.');
  if (token !== certo) throw new Error('Token inválido.');
}

var ACOES_ESCRITA = {
  addVariavel: true, addFixo: true, addEntrada: true, addInvestimento: true,
  addParcelamento: true, editar: true, apagar: true, marcarPago: true,
  setFatura: true, copiarFixos: true, addPalavra: true, setMeta: true, lote: true
};

function executar_(acao, d) {
  if (ACOES_ESCRITA[acao]) {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var r = escrever_(acao, d);
      SpreadsheetApp.flush();
      CacheService.getScriptCache().remove('fin_ano');
      return r;
    } finally {
      lock.releaseLock();
    }
  }
  switch (acao) {
    case 'ping': return { agora: new Date().toISOString() };
    case 'config': return lerConfig_();
    case 'mes': return lerMes_(nomeAba_(d.mes));
    case 'ano': return lerAnoCache_(d.forcar);
    case 'inicio': return { config: lerConfig_(), ano: lerAnoCache_(d.forcar) };
    default: throw new Error('Ação desconhecida: ' + acao);
  }
}

function escrever_(acao, d) {
  switch (acao) {
    case 'addVariavel': return addVariavel_(d);
    case 'addFixo': return addFixo_(d);
    case 'addEntrada': return addEntrada_(d);
    case 'addInvestimento': return addInvestimento_(d);
    case 'addParcelamento': return addParcelamento_(d);
    case 'editar': return editar_(d);
    case 'apagar': return apagar_(d);
    case 'marcarPago': return marcarPago_(d);
    case 'setFatura': return setFatura_(d);
    case 'copiarFixos': return copiarFixos_(d);
    case 'addPalavra': return addPalavra_(d);
    case 'setMeta': return setMeta_(d);
    case 'lote':
      // Vários lançamentos de uma vez (fila offline do celular).
      return (d.itens || []).map(function (item) {
        try {
          return { ok: true, id: item.id, dados: escrever_(item.acao, item.dados || {}) };
        } catch (err) {
          return { ok: false, id: item.id, erro: String(err.message || err) };
        }
      });
  }
}

/* ============================== Utilidades ================================ */

function planilha_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function aba_(nome) {
  var sh = planilha_().getSheetByName(nome);
  if (!sh) throw new Error('Aba não encontrada: ' + nome);
  return sh;
}

/** Aceita 'Nov', 11, '11', 'novembro'. */
function nomeAba_(mes) {
  if (mes === undefined || mes === null || mes === '') {
    return MESES[new Date().getMonth()];
  }
  if (typeof mes === 'number' || /^\d+$/.test(String(mes))) {
    var i = Number(mes) - 1;
    if (i < 0 || i > 11) throw new Error('Mês inválido: ' + mes);
    return MESES[i];
  }
  var s = normalizar_(String(mes)).slice(0, 3);
  for (var k = 0; k < 12; k++) if (normalizar_(MESES[k]) === s) return MESES[k];
  throw new Error('Mês inválido: ' + mes);
}

function normalizar_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

function tz_() { return planilha_().getSpreadsheetTimeZone() || 'America/Sao_Paulo'; }

function dataIso_(v) {
  if (ehData_(v)) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return '';
}

/** '2026-11-19' -> Date ao meio-dia (evita pular de dia por fuso). */
function paraData_(s) {
  if (!s) return '';
  if (ehData_(s)) return s;
  var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) throw new Error('Data inválida: ' + s);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function ehData_(v) {
  return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime());
}

function num_(v) {
  if (typeof v === 'number') return v;
  if (v === '' || v === null || v === undefined || v === true || v === false) return 0;
  var n = Number(String(v).replace(/[R$\s.]/g, '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function texto_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

function valorObrigatorio_(v) {
  var n = num_(v);
  if (!(n > 0)) throw new Error('Valor precisa ser maior que zero.');
  return Math.round(n * 100) / 100;
}

/* ===================== Mapa do layout de uma aba de mês ==================== */

/**
 * Descobre onde fica cada bloco procurando os títulos das colunas.
 * Assim funciona tanto no layout novo (Nov) quanto nos antigos (Out tem uma
 * coluna a mais, por exemplo).
 */
function mapa_(sh) {
  var cache = CacheService.getScriptCache();
  var chave = 'mapa3_' + sh.getSheetId() + '_' + sh.getLastColumn();
  var guardado = cache.get(chave);
  if (guardado) return JSON.parse(guardado);

  var lastCol = Math.min(sh.getLastColumn(), 45);
  var grade = sh.getRange(1, 1, 80, lastCol).getDisplayValues();
  var m = { aba: sh.getName() };

  function achar(pred, linhaIni, linhaFim) {
    for (var r = linhaIni || 0; r < (linhaFim || grade.length); r++) {
      for (var c = 0; c < grade[r].length; c++) {
        if (pred(texto_(grade[r][c]), r, c)) return { r: r, c: c };
      }
    }
    return null;
  }
  function celula(r, c) { return r < grade.length && c < grade[r].length ? texto_(grade[r][c]) : ''; }
  function proximo(r, c, rotulo, limite) {
    for (var k = c + 1; k < Math.min(grade[r].length, c + (limite || 8)); k++) {
      if (celula(r, k) === rotulo) return k;
    }
    return -1;
  }

  // Resumo: "Entradas" | "Saídas" | "Investido" | ... "Saldo do mês"; valores 3 linhas abaixo.
  var res = achar(function (t, r, c) { return t === 'Entradas' && celula(r, c + 1) === 'Saídas'; });
  if (res) {
    var saldoCol = proximo(res.r, res.c, 'Saldo do mês', 6);
    m.resumo = {
      linha: res.r + 3 + 1,
      entradas: res.c + 1, saidas: res.c + 2, investido: res.c + 3,
      saldo: saldoCol >= 0 ? saldoCol + 1 : res.c + 4
    };
  }

  // Fixos e variáveis: linha com dois "Categoria".
  var cab = achar(function (t, r, c) { return t === 'Categoria' && celula(r, c + 1) === 'Data'; }, 5, 20);
  if (!cab) throw new Error('Não achei os blocos de gastos na aba ' + sh.getName());
  var r0 = cab.r;
  var fixC = cab.c;
  m.fixos = {
    cab: r0 + 1, ini: r0 + 2, n: LINHAS_FIXOS,
    categoria: fixC + 1, data: fixC + 2, descricao: fixC + 3,
    forma: fixC + 4, pago: fixC + 5, valor: fixC + 6
  };
  var varC = -1;
  for (var c2 = fixC + 2; c2 < grade[r0].length; c2++) {
    if (celula(r0, c2) === 'Categoria' && celula(r0, c2 + 1) === 'Data') { varC = c2; break; }
  }
  if (varC < 0) throw new Error('Não achei o bloco de gastos variáveis na aba ' + sh.getName());
  m.variaveis = {
    cab: r0 + 1, ini: r0 + 2, n: LINHAS_VARIAVEIS,
    categoria: varC + 1, data: varC + 2, parcelas: varC + 3,
    descricao: varC + 4, forma: varC + 5, valor: varC + 6
  };

  // Entradas: "Data" | "Tipo" | "Descrição" | (vazio?) | "Valor"
  var ent = achar(function (t, r, c) { return t === 'Data' && celula(r, c + 1) === 'Tipo'; }, 5, 25);
  if (ent) {
    var vCol = proximo(ent.r, ent.c, 'Valor', 6);
    m.entradas = {
      cab: ent.r + 1, ini: ent.r + 2, n: LINHAS_ENTRADAS,
      data: ent.c + 1, tipo: ent.c + 2, descricao: ent.c + 3, valor: vCol + 1
    };
  }

  // Investimentos: "Local" | "Valor"
  var inv = achar(function (t, r, c) { return t === 'Local' && celula(r, c + 1) === 'Valor'; }, 25, 50);
  if (inv) m.invest = { cab: inv.r + 1, ini: inv.r + 2, n: LINHAS_INVEST, local: inv.c + 1, valor: inv.c + 2 };

  // Faturas de cartão. Layout novo: "Cartão" | "Prevista (lançada)" | "Fatura real" | "Vencimento" | "Pago?"
  var fat = achar(function (t, r, c) { return t === 'Cartão' && celula(r, c + 1).indexOf('Prevista') === 0; }, 25, 50);
  if (fat) {
    m.faturas = {
      novo: true, cab: fat.r + 1, ini: fat.r + 2, n: 6,
      cartao: fat.c + 1, prevista: fat.c + 2, real: fat.c + 3, vencimento: fat.c + 4, pago: fat.c + 5
    };
  }

  // Parcelas do mês: linha com "Parcela atual".
  var par = achar(function (t) { return t === 'Parcela atual'; }, 40, 80);
  if (par) {
    var pr = par.r;
    var colDe = function (rotulos) {
      for (var c3 = Math.max(0, par.c - 4); c3 < Math.min(grade[pr].length, par.c + 8); c3++) {
        if (rotulos.indexOf(celula(pr, c3)) >= 0) return c3 + 1;
      }
      return 0;
    };
    m.parcelas = {
      cab: pr + 1, ini: pr + 2, n: LINHAS_PARCELAS,
      forma: colDe(['Forma de pagamento']), categoria: colDe(['Categoria']),
      descricao: colDe(['Descrição', 'Credor']), atual: par.c + 1,
      qtd: colDe(['Qtd Parcelas']), valor: colDe(['Valor parcela']),
      total: colDe(['Total dívida/compra']), pago: colDe(['Pago?'])
    };
  }

  cache.put(chave, JSON.stringify(m), 600);
  return m;
}

/** Lê um bloco inteiro de uma vez (rápido) e devolve leitor por coluna absoluta. */
function bloco_(sh, b, colIni, colFim) {
  var vals = sh.getRange(b.ini, colIni, b.n, colFim - colIni + 1).getValues();
  return function (i, col) { return vals[i][col - colIni]; };
}

function colsDe_(b, nomes) {
  var cols = nomes.map(function (n) { return b[n]; }).filter(function (c) { return c > 0; });
  return { ini: Math.min.apply(null, cols), fim: Math.max.apply(null, cols) };
}

/* ================================ Leitura ================================= */

function lerConfig_() {
  var cat = aba_('Categorias');
  var ultima = Math.max(cat.getLastRow(), 2);
  var vals = cat.getRange(2, 1, ultima - 1, 14).getValues();
  var categorias = [], cartoes = [], formas = [], palavras = {};
  vals.forEach(function (l) {
    if (texto_(l[0]) && texto_(l[1])) categorias.push({ grupo: texto_(l[0]), nome: texto_(l[1]) });
    if (texto_(l[6])) cartoes.push({ nome: texto_(l[6]), fecha: num_(l[7]), vence: num_(l[8]) });
    if (texto_(l[10])) formas.push(texto_(l[10]));
    if (texto_(l[12]) && texto_(l[13])) palavras[normalizar_(l[12])] = texto_(l[13]);
  });
  // Aba "Palavras" (lista mais antiga) completa o que faltar.
  var pal = planilha_().getSheetByName('Palavras');
  if (pal && pal.getLastRow() > 1) {
    pal.getRange(2, 1, pal.getLastRow() - 1, 2).getValues().forEach(function (l) {
      var k = normalizar_(l[0]);
      if (k && texto_(l[1]) && !palavras[k]) palavras[k] = texto_(l[1]);
    });
  }

  var metas = [];
  var inv = planilha_().getSheetByName('Investimentos');
  if (inv) {
    var linha = inv.getRange(9, 7, 2, 12).getValues();
    for (var i = 0; i < 12; i++) metas.push({ meta: num_(linha[0][i]), investido: num_(linha[1][i]) });
  }

  // Compras parceladas cadastradas (aba Parcelas, linhas 7 em diante).
  var parcelamentos = [];
  var par = planilha_().getSheetByName('Parcelas');
  if (par) {
    par.getRange(7, 1, LINHAS_PARCELAS, 9).getValues().forEach(function (l, i) {
      if (!texto_(l[2]) || !num_(l[4])) return;
      var qtd = num_(l[3]) || 1, total = num_(l[4]);
      var parcela = num_(l[5]) || Math.round(total / qtd * 100) / 100;
      var ultima = l[7];
      if (!ehData_(ultima) && ehData_(l[6])) ultima = new Date(l[6].getFullYear(), l[6].getMonth() + qtd - 1, 1, 12);
      parcelamentos.push({
        linha: 7 + i, forma: texto_(l[0]), categoria: texto_(l[1]), descricao: texto_(l[2]),
        qtd: qtd, total: total, parcela: parcela, primeira: dataIso_(l[6]), ultima: dataIso_(ultima),
        ultimaValor: num_(l[8]) || Math.round((total - parcela * (qtd - 1)) * 100) / 100
      });
    });
  }

  return {
    titulo: planilha_().getName(),
    ano: anoReferencia_(),
    categorias: categorias, cartoes: cartoes, formas: formas,
    palavras: palavras, metas: metas, parcelamentos: parcelamentos,
    tiposEntrada: ['Renda fixa', 'Renda variável']
  };
}

function anoReferencia_() {
  var p = planilha_().getSheetByName('Parcelas');
  var ano = p ? num_(p.getRange('B4').getValue()) : 0;
  return ano || new Date().getFullYear();
}

var gruposMemo_ = null;
function mapaGrupos_() {
  if (gruposMemo_) return gruposMemo_;
  var g = {};
  var cat = aba_('Categorias');
  cat.getRange(2, 1, Math.max(cat.getLastRow() - 1, 1), 2).getValues().forEach(function (l) {
    if (texto_(l[1])) g[texto_(l[1])] = texto_(l[0]);
  });
  gruposMemo_ = g;
  return g;
}

function grupoDe_(categoria, grupos) {
  if (!categoria) return 'Sem categoria';
  if (grupos[categoria]) return grupos[categoria];
  var nova = CATEGORIA_ANTIGA[categoria];
  if (nova && grupos[nova]) return grupos[nova];
  return 'Outros (categorias antigas)';
}

function lerMes_(nome) {
  var sh = aba_(nome);
  var m = mapa_(sh);
  var grupos = mapaGrupos_();
  var out = { mes: nome, indice: MESES.indexOf(nome) + 1, nomeCompleto: MESES_NOME[MESES.indexOf(nome)] };

  if (m.resumo) {
    var r = sh.getRange(m.resumo.linha, 1, 1, m.resumo.saldo).getValues()[0];
    out.resumo = {
      entradas: num_(r[m.resumo.entradas - 1]), saidas: num_(r[m.resumo.saidas - 1]),
      investido: num_(r[m.resumo.investido - 1]), saldo: num_(r[m.resumo.saldo - 1])
    };
  }

  // Entradas
  out.entradas = [];
  if (m.entradas) {
    var e = m.entradas, ce = colsDe_(e, ['data', 'tipo', 'descricao', 'valor']);
    var le = bloco_(sh, e, ce.ini, ce.fim);
    for (var i = 0; i < e.n; i++) {
      var ve = num_(le(i, e.valor)), de = texto_(le(i, e.descricao));
      if (!ve && !de) continue;
      out.entradas.push({
        linha: e.ini + i, data: dataIso_(le(i, e.data)), tipo: texto_(le(i, e.tipo)),
        descricao: de, valor: ve
      });
    }
  }

  // Fixos
  out.fixos = [];
  var f = m.fixos, cf = colsDe_(f, ['categoria', 'data', 'descricao', 'forma', 'pago', 'valor']);
  var lf = bloco_(sh, f, cf.ini, cf.fim);
  for (var j = 0; j < f.n; j++) {
    var catf = texto_(lf(j, f.categoria)), desf = texto_(lf(j, f.descricao)), valf = num_(lf(j, f.valor));
    if (!catf && !desf && !valf) continue;
    out.fixos.push({
      linha: f.ini + j, categoria: catf, grupo: grupoDe_(catf, grupos), data: dataIso_(lf(j, f.data)),
      descricao: desf, forma: texto_(lf(j, f.forma)), pago: lf(j, f.pago) === true, valor: valf
    });
  }

  // Variáveis
  out.variaveis = [];
  var v = m.variaveis, cv = colsDe_(v, ['categoria', 'data', 'parcelas', 'descricao', 'forma', 'valor']);
  var lv = bloco_(sh, v, cv.ini, cv.fim);
  for (var k = 0; k < v.n; k++) {
    var catv = texto_(lv(k, v.categoria)), desv = texto_(lv(k, v.descricao)), valv = num_(lv(k, v.valor));
    if (!catv && !desv && !valv) continue;
    out.variaveis.push({
      linha: v.ini + k, categoria: catv, grupo: grupoDe_(catv, grupos), data: dataIso_(lv(k, v.data)),
      descricao: desv, forma: texto_(lv(k, v.forma)), valor: valv
    });
  }

  // Parcelas
  out.parcelas = [];
  if (m.parcelas) {
    var p = m.parcelas, cp = colsDe_(p, ['forma', 'categoria', 'descricao', 'atual', 'qtd', 'valor', 'total', 'pago']);
    var lp = bloco_(sh, p, cp.ini, cp.fim);
    for (var q = 0; q < p.n; q++) {
      var valp = num_(lp(q, p.valor)), desp = texto_(lp(q, p.descricao));
      if (!valp && !desp) continue;
      var catp = p.categoria ? texto_(lp(q, p.categoria)) : '';
      out.parcelas.push({
        linha: p.ini + q, forma: texto_(lp(q, p.forma)), categoria: catp, grupo: grupoDe_(catp, grupos),
        descricao: desp, atual: num_(lp(q, p.atual)), qtd: num_(lp(q, p.qtd)), valor: valp,
        total: num_(lp(q, p.total)), pago: p.pago ? lp(q, p.pago) === true : false
      });
    }
  }

  // Investimentos
  out.investimentos = [];
  if (m.invest) {
    var iv = m.invest, li = bloco_(sh, iv, iv.local, iv.valor);
    for (var w = 0; w < iv.n; w++) {
      var vi = num_(li(w, iv.valor)), loc = texto_(li(w, iv.local));
      if (!vi && !loc) continue;
      out.investimentos.push({ linha: iv.ini + w, local: loc, valor: vi });
    }
  }

  // Faturas (layout novo)
  out.faturas = [];
  if (m.faturas) {
    var fa = m.faturas, lfa = bloco_(sh, fa, fa.cartao, fa.pago);
    for (var z = 0; z < fa.n; z++) {
      var nomeC = texto_(lfa(z, fa.cartao));
      if (!nomeC) continue;
      out.faturas.push({
        linha: fa.ini + z, cartao: nomeC, prevista: num_(lfa(z, fa.prevista)), real: num_(lfa(z, fa.real)),
        vencimento: dataIso_(lfa(z, fa.vencimento)), pago: lfa(z, fa.pago) === true
      });
    }
  }

  out.layoutNovo = !!m.faturas;
  return out;
}

/** O resumo do ano é lento (lê as 12 abas); guarda por 10 minutos. */
function lerAnoCache_(forcar) {
  var cache = CacheService.getScriptCache();
  if (!forcar) {
    var g = cache.get('fin_ano');
    if (g) return JSON.parse(g);
  }
  var ano = lerAno_();
  try { cache.put('fin_ano', JSON.stringify(ano), 600); } catch (e) { /* grande demais: sem cache */ }
  return ano;
}

/** Resumo dos 12 meses + totais por grupo/forma (para os gráficos). */
function lerAno_() {
  var meses = [];
  for (var i = 0; i < 12; i++) {
    var nome = MESES[i];
    try {
      var d = lerMes_(nome);
      var porGrupo = {}, porCategoria = {}, porForma = {}, porGrupoCat = {};
      var soma = function (item, valor) {
        if (!valor) return;
        porGrupo[item.grupo] = (porGrupo[item.grupo] || 0) + valor;
        var c = item.categoria || 'Sem categoria';
        porCategoria[c] = (porCategoria[c] || 0) + valor;
        porGrupoCat[item.grupo] = porGrupoCat[item.grupo] || {};
        porGrupoCat[item.grupo][c] = (porGrupoCat[item.grupo][c] || 0) + valor;
        var fo = item.forma || 'Sem forma';
        porForma[fo] = (porForma[fo] || 0) + valor;
      };
      d.variaveis.forEach(function (x) { soma(x, x.valor); });
      d.fixos.forEach(function (x) { if (x.pago) soma(x, x.valor); });
      d.parcelas.forEach(function (x) { if (x.pago) soma(x, x.valor); });
      meses.push({
        mes: nome, indice: i + 1, resumo: d.resumo || null, layoutNovo: d.layoutNovo,
        porGrupo: porGrupo, porCategoria: porCategoria, porForma: porForma, porGrupoCat: porGrupoCat,
        qtdLancamentos: d.variaveis.length
      });
    } catch (err) {
      meses.push({ mes: nome, indice: i + 1, erro: String(err.message || err) });
    }
  }
  return { meses: meses };
}

/* ================================ Escrita ================================= */

function linhaLivre_(sh, b, colsChave) {
  var c = colsDe_(b, colsChave);
  var ler = bloco_(sh, b, c.ini, c.fim);
  for (var i = 0; i < b.n; i++) {
    var vazia = colsChave.every(function (nome) {
      var x = ler(i, b[nome]);
      return x === '' || x === null || x === 0 || x === false;
    });
    if (vazia) return b.ini + i;
  }
  return 0;
}

function escreverLinha_(sh, linha, b, campos) {
  // campos: { nomeDaColuna: valor }
  Object.keys(campos).forEach(function (nome) {
    if (b[nome] > 0) sh.getRange(linha, b[nome]).setValue(campos[nome]);
  });
}

function categoriaValida_(cat) {
  if (!cat) return '';
  var grupos = mapaGrupos_();
  if (grupos[cat]) return cat;
  // aceita sem acento/maiúscula
  var n = normalizar_(cat);
  for (var k in grupos) if (normalizar_(k) === n) return k;
  throw new Error('Categoria não existe na aba Categorias: ' + cat);
}

function addVariavel_(d) {
  var nome = nomeAba_(d.mes || mesDaData_(d.data));
  var sh = aba_(nome), m = mapa_(sh), b = m.variaveis;
  var linha = linhaLivre_(sh, b, ['categoria', 'descricao', 'valor']);
  if (!linha) throw new Error('A aba ' + nome + ' não tem mais linhas livres para gastos variáveis.');
  escreverLinha_(sh, linha, b, {
    categoria: categoriaValida_(d.categoria), data: paraData_(d.data || hojeIso_()),
    descricao: texto_(d.descricao), forma: texto_(d.forma), valor: valorObrigatorio_(d.valor)
  });
  return { mes: nome, bloco: 'variaveis', linha: linha };
}

function addFixo_(d) {
  var nome = nomeAba_(d.mes);
  var sh = aba_(nome), b = mapa_(sh).fixos;
  var linha = linhaLivre_(sh, b, ['categoria', 'descricao']);
  if (!linha) throw new Error('A aba ' + nome + ' não tem mais linhas livres para gastos fixos.');
  escreverLinha_(sh, linha, b, {
    categoria: categoriaValida_(d.categoria), data: d.data ? paraData_(d.data) : '',
    descricao: texto_(d.descricao), forma: texto_(d.forma), pago: d.pago === true,
    valor: valorObrigatorio_(d.valor)
  });
  return { mes: nome, bloco: 'fixos', linha: linha };
}

function addEntrada_(d) {
  var nome = nomeAba_(d.mes || mesDaData_(d.data));
  var sh = aba_(nome), b = mapa_(sh).entradas;
  if (!b) throw new Error('Não achei o bloco de entradas na aba ' + nome);
  // Linhas de exemplo do modelo ("Exemplo 2" com valor 0) contam como livres.
  var ce = colsDe_(b, ['descricao', 'valor']), le = bloco_(sh, b, ce.ini, ce.fim), linha = 0;
  for (var i = 0; i < b.n && !linha; i++) {
    var desc = texto_(le(i, b.descricao)), val = num_(le(i, b.valor));
    if (!val && (!desc || /^exemplo/i.test(desc))) linha = b.ini + i;
  }
  if (!linha) throw new Error('A aba ' + nome + ' não tem mais linhas livres para entradas.');
  escreverLinha_(sh, linha, b, {
    data: paraData_(d.data || hojeIso_()), tipo: d.tipo || 'Renda fixa',
    descricao: texto_(d.descricao), valor: valorObrigatorio_(d.valor)
  });
  return { mes: nome, bloco: 'entradas', linha: linha };
}

function addInvestimento_(d) {
  var nome = nomeAba_(d.mes);
  var sh = aba_(nome), b = mapa_(sh).invest;
  if (!b) throw new Error('Não achei o bloco de investimentos na aba ' + nome);
  var linha = linhaLivre_(sh, b, ['local', 'valor']);
  if (!linha) throw new Error('A aba ' + nome + ' não tem mais linhas livres para investimentos.');
  escreverLinha_(sh, linha, b, { local: texto_(d.local), valor: valorObrigatorio_(d.valor) });
  return { mes: nome, bloco: 'invest', linha: linha };
}

/** Compra parcelada: cadastra na aba Parcelas (as abas dos meses puxam sozinhas). */
function addParcelamento_(d) {
  var sh = aba_('Parcelas');
  var qtd = Math.round(num_(d.qtd));
  if (!(qtd >= 1)) throw new Error('Quantidade de parcelas inválida.');
  var total = valorObrigatorio_(d.total);
  var primeira = paraData_(d.primeira || hojeIso_());
  primeira = new Date(primeira.getFullYear(), primeira.getMonth(), 1, 12);
  var col = sh.getRange(7, 3, 60, 1).getValues(); // coluna C (Descrição) a partir da linha 7
  var linha = 0;
  for (var i = 0; i < col.length; i++) if (!texto_(col[i][0])) { linha = 7 + i; break; }
  if (!linha) throw new Error('A aba Parcelas está cheia.');
  if (linha > 7 + LINHAS_PARCELAS - 1) {
    throw new Error('As abas dos meses só mostram ' + LINHAS_PARCELAS + ' parcelamentos. Apague um antigo na aba Parcelas.');
  }
  sh.getRange(linha, 1, 1, 5).setValues([[texto_(d.forma) || 'Crédito', categoriaValida_(d.categoria),
    texto_(d.descricao), qtd, total]]);
  sh.getRange(linha, 7).setValue(primeira);
  return { aba: 'Parcelas', linha: linha };
}

var BLOCOS_EDITAVEIS = {
  variaveis: ['categoria', 'data', 'descricao', 'forma', 'valor'],
  fixos: ['categoria', 'data', 'descricao', 'forma', 'pago', 'valor'],
  entradas: ['data', 'tipo', 'descricao', 'valor'],
  invest: ['local', 'valor']
};

function blocoDe_(m, nome) {
  var b = m[nome];
  if (!b || !BLOCOS_EDITAVEIS[nome]) throw new Error('Bloco inválido: ' + nome);
  return b;
}

function conferirLinha_(sh, b, linha, descricaoEsperada) {
  if (linha < b.ini || linha >= b.ini + b.n) throw new Error('Linha fora do bloco.');
  if (descricaoEsperada !== undefined) {
    var campo = b.descricao ? b.descricao : b.local;
    var atual = texto_(sh.getRange(linha, campo).getValue());
    if (atual !== texto_(descricaoEsperada)) {
      throw new Error('Essa linha mudou na planilha desde a última leitura. Atualize o app e tente de novo.');
    }
  }
}

function editar_(d) {
  var nome = nomeAba_(d.mes), sh = aba_(nome), m = mapa_(sh), b = blocoDe_(m, d.bloco);
  conferirLinha_(sh, b, Number(d.linha), d.descricaoAtual);
  var campos = {};
  BLOCOS_EDITAVEIS[d.bloco].forEach(function (k) {
    if (d.campos && d.campos.hasOwnProperty(k)) {
      var v = d.campos[k];
      if (k === 'data') v = v ? paraData_(v) : '';
      else if (k === 'valor') v = valorObrigatorio_(v);
      else if (k === 'categoria') v = categoriaValida_(v);
      else if (k === 'pago') v = v === true;
      else v = texto_(v);
      campos[k] = v;
    }
  });
  escreverLinha_(sh, Number(d.linha), b, campos);
  return { mes: nome, bloco: d.bloco, linha: Number(d.linha) };
}

function apagar_(d) {
  var nome = nomeAba_(d.mes), sh = aba_(nome), m = mapa_(sh), b = blocoDe_(m, d.bloco);
  var linha = Number(d.linha);
  conferirLinha_(sh, b, linha, d.descricaoAtual);
  var vazio = {};
  BLOCOS_EDITAVEIS[d.bloco].forEach(function (k) { vazio[k] = ''; });
  // Mantém o padrão da planilha: Pago? = FALSE e Valor = 0 nos fixos; 0 nas entradas.
  if (d.bloco === 'fixos') { vazio.pago = false; vazio.valor = 0; }
  if (d.bloco === 'entradas') { vazio.valor = 0; delete vazio.tipo; }
  if (d.bloco === 'invest') vazio.valor = 0;
  escreverLinha_(sh, linha, b, vazio);
  return { mes: nome, bloco: d.bloco, linha: linha };
}

function marcarPago_(d) {
  var nome = nomeAba_(d.mes), sh = aba_(nome), m = mapa_(sh);
  var b = d.bloco === 'parcelas' ? m.parcelas : m.fixos;
  if (!b || !b.pago) throw new Error('Esse bloco não tem "Pago?".');
  var linha = Number(d.linha);
  if (linha < b.ini || linha >= b.ini + b.n) throw new Error('Linha fora do bloco.');
  sh.getRange(linha, b.pago).setValue(d.pago === true);
  return { mes: nome, linha: linha, pago: d.pago === true };
}

function setFatura_(d) {
  var nome = nomeAba_(d.mes), sh = aba_(nome), b = mapa_(sh).faturas;
  if (!b) throw new Error('A aba ' + nome + ' ainda está no layout antigo (sem faturas por cartão).');
  var linha = Number(d.linha);
  if (linha < b.ini || linha >= b.ini + b.n) throw new Error('Linha fora do bloco.');
  if (d.hasOwnProperty('real')) sh.getRange(linha, b.real).setValue(num_(d.real));
  if (d.hasOwnProperty('pago')) sh.getRange(linha, b.pago).setValue(d.pago === true);
  return { mes: nome, linha: linha };
}

/** Copia os gastos fixos de um mês para outro, todos como "não pago". */
function copiarFixos_(d) {
  var de = lerMes_(nomeAba_(d.de));
  var para = nomeAba_(d.para);
  var destino = lerMes_(para);
  var jaTem = {};
  destino.fixos.forEach(function (x) { jaTem[normalizar_(x.descricao)] = true; });
  var copiados = 0;
  de.fixos.forEach(function (x) {
    if (jaTem[normalizar_(x.descricao)] || !x.valor) return;
    var cat = '';
    try { cat = categoriaValida_(x.categoria); } catch (e) { cat = ''; }
    addFixo_({ mes: para, categoria: cat, descricao: x.descricao, forma: x.forma, valor: x.valor, pago: false });
    copiados++;
  });
  return { copiados: copiados, para: para };
}

/** Ensina uma palavra-chave nova (aba Categorias, colunas M:N). */
function addPalavra_(d) {
  var palavra = normalizar_(d.palavra);
  if (!palavra) throw new Error('Palavra vazia.');
  var categoria = categoriaValida_(d.categoria);
  var sh = aba_('Categorias');
  var col = sh.getRange(2, 13, Math.max(sh.getLastRow(), 2), 2).getValues();
  for (var i = 0; i < col.length; i++) {
    if (normalizar_(col[i][0]) === palavra) {
      sh.getRange(2 + i, 14).setValue(categoria);
      return { atualizada: true };
    }
    if (!texto_(col[i][0])) {
      sh.getRange(2 + i, 13, 1, 2).setValues([[palavra, categoria]]);
      return { nova: true };
    }
  }
  sh.getRange(2 + col.length, 13, 1, 2).setValues([[palavra, categoria]]);
  return { nova: true };
}

function setMeta_(d) {
  var i = Number(d.mes) - 1;
  if (!(i >= 0 && i < 12)) throw new Error('Mês inválido.');
  aba_('Investimentos').getRange(9, 7 + i).setValue(num_(d.valor));
  return { mes: i + 1, meta: num_(d.valor) };
}

function hojeIso_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }

function mesDaData_(iso) {
  var m = String(iso || '').match(/^\d{4}-(\d{2})/);
  return m ? Number(m[1]) : new Date().getMonth() + 1;
}

/* ===================== Teste rápido pelo editor ======================== */

/** Rode no editor para conferir se a leitura funciona (veja o Registro). */
function testarLeituraInterno() {
  var nov = lerMes_('Nov');
  Logger.log(JSON.stringify(mapa_(aba_('Nov'))));
  Logger.log('Resumo Nov: ' + JSON.stringify(nov.resumo));
  Logger.log('Variáveis: ' + nov.variaveis.length + ' | Fixos: ' + nov.fixos.length +
    ' | Parcelas: ' + nov.parcelas.length + ' | Faturas: ' + nov.faturas.length);
}

return {
  doGet: doGetInterno, doPost: doPostInterno,
  configurarToken: configurarTokenInterno, testarLeitura: testarLeituraInterno
};
})();

/* Funções visíveis no editor / chamadas pelo Google. */
function doGet(e) { return FinApp.doGet(e); }
function doPost(e) { return FinApp.doPost(e); }
function configurarToken() { return FinApp.configurarToken(); }
function testarLeitura() { return FinApp.testarLeitura(); }


/**
 * Replica o layout de Novembro para outro mês (padrão: Dezembro).
 *
 * O que faz, em ordem:
 *  1. Faz uma cópia de segurança da aba de destino, chamada "<Mês> (backup AAAA-MM-DD)".
 *  2. Copia tudo de Nov (fórmulas, formatos, validações) por cima da aba de destino.
 *     A aba continua com o mesmo nome, então MENU e Investimentos seguem apontando para ela.
 *  3. Ajusta o que é específico do mês: título, mês da fatura, aba anterior e o número
 *     do mês nas fórmulas de parcelas.
 *  4. Limpa os lançamentos (entradas, variáveis, investimentos, faturas) e mantém os
 *     gastos fixos, todos como "não pago".
 *
 * Como usar: no editor do Apps Script, escolha a função prepararDezembro e clique em Executar.
 */
var PrepararMes = (function () {
  var ABAS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var NOMES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO',
    'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];

  function preparar(destino, modelo) {
    modelo = modelo || 'Nov';
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var idx = ABAS.indexOf(destino);
    var idxModelo = ABAS.indexOf(modelo);
    if (idx < 0 || idxModelo < 0) throw new Error('Mês inválido.');
    if (destino === modelo) throw new Error('Destino e modelo são a mesma aba.');
    var src = ss.getSheetByName(modelo);
    var dst = ss.getSheetByName(destino);
    if (!src || !dst) throw new Error('Aba não encontrada.');

    var colunaAntiga = dst.getLastColumn();

    // 1. Backup
    var hoje = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    var backup = dst.copyTo(ss).setName(destino + ' (backup ' + hoje + ')');
    backup.hideSheet();

    // 2. Copia o modelo
    var linhas = src.getMaxRows(), colunas = src.getMaxColumns();
    if (dst.getMaxRows() < linhas) dst.insertRowsAfter(dst.getMaxRows(), linhas - dst.getMaxRows());
    if (dst.getMaxColumns() < colunas) dst.insertColumnsAfter(dst.getMaxColumns(), colunas - dst.getMaxColumns());
    dst.getRange(1, 1, dst.getMaxRows(), dst.getMaxColumns()).clear().clearDataValidations();
    src.getRange(1, 1, linhas, colunas).copyTo(dst.getRange(1, 1));
    for (var c = 1; c <= colunas; c++) dst.setColumnWidth(c, src.getColumnWidth(c));
    dst.setHiddenGridlines(true);

    // 3. Ajustes do mês
    var ano = Number(ss.getSheetByName('Parcelas').getRange('B4').getValue()) || new Date().getFullYear();
    dst.getRange('I2').setValue(NOMES[idx]);
    dst.getRange('C45').setFormula('=DATE(' + ano + ';' + (idx + 1) + ';1)');
    dst.getRange('C46').setValue(idx > 0 ? ABAS[idx - 1] : '');
    dst.getRange('H54:K80').createTextFinder('*12+' + (idxModelo + 1) + '-MONTH')
      .matchFormulaText(true).replaceAllWith('*12+' + (idx + 1) + '-MONTH');

    // 4. Limpa lançamentos
    dst.getRange('B15:D29').clearContent();      // entradas: data, tipo, descrição
    dst.getRange('E15:E29').setValue(0);         // entradas: valor
    dst.getRange('C15:C16').setValues([['Renda fixa'], ['Renda variável']]);
    dst.getRange('L13:L43').clearContent();      // fixos: data
    dst.getRange('O13:O43').setValue(false);     // fixos: pago?
    dst.getRange('R13:W93').clearContent();      // variáveis
    dst.getRange('H37:H48').clearContent();      // investimentos: local
    dst.getRange('I37:I48').setValue(0);         // investimentos: valor
    dst.getRange('D35:D40').setValue(0);         // faturas: valor real
    dst.getRange('F35:F40').setValue(false);     // faturas: pago?

    CacheService.getScriptCache().removeAll(['fin_ano',
      'mapa3_' + dst.getSheetId() + '_' + colunaAntiga, 'mapa3_' + dst.getSheetId() + '_' + dst.getLastColumn()]);
    SpreadsheetApp.flush();
    return 'Aba ' + destino + ' preparada a partir de ' + modelo + '. Backup: ' + backup.getName();
  }

  return { preparar: preparar };
})();

function prepararDezembro() {
  var msg = PrepararMes.preparar('Dez', 'Nov');
  Logger.log(msg);
  return msg;
}
