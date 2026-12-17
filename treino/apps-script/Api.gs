/**
 * API do app "Meu Treino".
 *
 * Fica dentro da planilha "Gestao Treinamento" (Extensões > Apps Script).
 * O app (PWA) lê o cadastro e as séries e grava cada série na aba Base, no mesmo
 * formato de quem digita à mão. A aba Dashboard continua funcionando.
 *
 * Abas usadas:
 *   Cadastro  A: alunos | C: locais | E: treinos | G: exercícios (catálogo)
 *             I em diante: uma coluna por treino ("Exercicios Push", "Upper"...)
 *             com os exercícios da ficha, na ordem em que são feitos.
 *   Base      A Data | B Nome Aluno | C Local | D Treino | E Exercício | F N Série
 *             G QTD Repetições | H QTD Peso | I..L fórmulas (Dia, Mês, Ano, Semana)
 *             M ID (código único da série, criado pelo app) | N Obs
 *
 * Segurança: toda requisição precisa do token (TREINO_APP_TOKEN, no arquivo Token).
 */

var TreinoApi = (function () {

var ABA_BASE = 'Base';
var ABA_CAD = 'Cadastro';
var COLS_BASE = 14; // A..N
var COL_ID = 13;    // M
var COL_OBS = 14;   // N
var COL_FICHAS = 9; // I

/* ================================ HTTP ==================================== */

function doPostInterno(e) {
  return responder_(function () {
    var corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    exigirToken_(corpo.token);
    return executar_(corpo.acao, corpo.dados || {});
  });
}

function doGetInterno(e) {
  return responder_(function () {
    var p = (e && e.parameter) || {};
    exigirToken_(p.token);
    return executar_(p.acao, p.dados ? JSON.parse(p.dados) : {});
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
  var certo = (typeof TREINO_APP_TOKEN !== 'undefined' ? TREINO_APP_TOKEN : '') ||
    PropertiesService.getScriptProperties().getProperty('APP_TOKEN');
  if (!certo) throw new Error('Token não configurado no Apps Script.');
  if (token !== certo) throw new Error('Token inválido.');
}

var ESCRITA = {
  addSerie: true, editarSerie: true, apagarSerie: true, salvarFicha: true,
  apagarFicha: true, addCadastro: true, lote: true, preparar: true
};

function executar_(acao, d) {
  if (ESCRITA[acao] || acao === 'dados') {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (acao === 'dados') {
        // A primeira leitura prepara a Base (IDs e fórmulas). Depois não faz nada.
        garantirEstrutura_();
        preparar_();
        return lerTudo_();
      }
      var r = escrever_(acao, d);
      SpreadsheetApp.flush();
      return r;
    } finally {
      lock.releaseLock();
    }
  }
  switch (acao) {
    case 'ping': return { agora: new Date().toISOString(), planilha: ss_().getName() };
    default: throw new Error('Ação desconhecida: ' + acao);
  }
}

function escrever_(acao, d) {
  switch (acao) {
    case 'addSerie': return addSerie_(d);
    case 'editarSerie': return editarSerie_(d);
    case 'apagarSerie': return apagarSerie_(d);
    case 'salvarFicha': return salvarFicha_(d);
    case 'apagarFicha': return apagarFicha_(d);
    case 'addCadastro': return addCadastro_(d);
    case 'preparar': return preparar_();
    case 'lote':
      // Várias séries de uma vez (fila offline do celular).
      return (d.itens || []).map(function (item) {
        try {
          return { ok: true, id: item.id, dados: escrever_(item.acao, item.dados || {}) };
        } catch (err) {
          return { ok: false, id: item.id, erro: String(err.message || err) };
        }
      });
    default: throw new Error('Ação desconhecida: ' + acao);
  }
}

/* ======================= planilha nova (em branco) ======================== */

// Catálogo inicial de exercícios de uma planilha nova (dá para editar no app).
var CATALOGO_INICIAL = ["Escada", "Esteira", "Pack Dack", "Supino Máquina", "Supino Inclinado Máquina", "Pack Dack Deitado", "Supino Inclinado Com Alter", "Triceps Testa Polia", "Triceps Frances (Polia)", "Triceps Polia Alta", "Elevação Lateral (Alter)", "Desenvolvimento", "Remada Cavalinho (Triângulo)", "Pulley Frente (Barra)", "Pulley Frente (Triângulo)", "Remada Baixa (Triângulo)", "Remada Baixa (Barra)", "Rosca Scott Unilateral (Right)", "Rosca Scott Unilateral (Left)", "Rosca na Polia", "Rosca Banco 45º", "Pack Dack Invertido", "Cadeira Extensora", "Cadeira Flexora", "Mesa Flexora", "LegPress", "Hack Machine", "Bulgaro", "Panturrilha Smith", "Panturrilha Máquina", "Stiff", "Abdomen Máquina", "Abdomem colchonete", "Antebraço (Punho p/ Cima)", "Agachamento Smith", "Elevação Pélvica", "Cadeira Abdutora", "Cadeira Adutora", "Elevação Frontal"];

/**
 * Numa planilha em branco, cria as abas Cadastro e Base com os cabeçalhos.
 * Numa planilha que já tem as abas, não faz nada.
 */
function garantirEstrutura_() {
  var ss = ss_();
  var feito = [];
  if (!ss.getSheetByName(ABA_CAD)) {
    var cad = ss.insertSheet(ABA_CAD, 0);
    cad.getRange(1, 1, 1, 7).setValues([['Nome Aluno', '', 'Local', '', 'Treino', '', 'Exercício']]).setFontWeight('bold');
    var dono = (typeof TREINO_ALUNO !== 'undefined' && TREINO_ALUNO) || txt_(PropertiesService.getScriptProperties().getProperty('ALUNO'));
    if (dono) cad.getRange(2, 1).setValue(dono);
    // Pessoa nova: só o catálogo de exercícios vem da planilha de origem (TREINO_CATALOGO, em Pessoa.gs).
    var catalogo = (typeof TREINO_CATALOGO !== 'undefined' && TREINO_CATALOGO.length) ? TREINO_CATALOGO : CATALOGO_INICIAL;
    cad.getRange(2, 7, catalogo.length, 1).setValues(catalogo.map(function (x) { return [x]; }));
    cad.setFrozenRows(1);
    feito.push('Cadastro');
  }
  if (!ss.getSheetByName(ABA_BASE)) {
    var base = ss.insertSheet(ABA_BASE, 1);
    base.getRange(1, 1, 1, COLS_BASE).setValues([['Data', 'Nome Aluno', 'Local', 'Treino', 'Exercício', 'N Série',
      'QTD Repetições', 'QTD Peso', 'Dia', 'Mês', 'Ano', 'N Semana', 'ID', 'Obs']]).setFontWeight('bold');
    base.getRange(1, 1, base.getMaxRows(), 1).setNumberFormat('dd/mm/yyyy');
    base.setFrozenRows(1);
    feito.push('Base');
  }
  if (feito.length) {
    // Tira a aba vazia que vem com toda planilha nova ("Página1"/"Sheet1").
    ss.getSheets().forEach(function (a) {
      if (a.getName() !== ABA_CAD && a.getName() !== ABA_BASE && a.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(a);
    });
  }
  return feito;
}

/* ================================ util ==================================== */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function aba_(nome) {
  var a = ss_().getSheetByName(nome);
  if (!a) throw new Error('Aba "' + nome + '" não encontrada.');
  return a;
}
function txt_(v) { return String(v == null ? '' : v).trim(); }
function num_(v) {
  if (typeof v === 'number') return v;
  var s = txt_(v).replace(/\s/g, '').replace(',', '.');
  var n = Number(s);
  return isNaN(n) ? 0 : n;
}
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function isoData_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getFullYear() + '-' + pad_(v.getMonth() + 1) + '-' + pad_(v.getDate());
  var s = txt_(v), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + pad_(+m[2]) + '-' + pad_(+m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}
function dataDeIso_(s) {
  var m = txt_(s).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error('Data inválida: ' + s);
  return new Date(+m[1], +m[2] - 1, +m[3], 12);
}
function semAcento_(s) {
  return txt_(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
function idNovo_() { return 's' + Utilities.getUuid().replace(/-/g, '').slice(0, 14); }

/**
 * Última linha com data na coluna A. Não usa getLastRow() da aba porque as
 * fórmulas das colunas I..L ocupam a coluna inteira.
 */
function ultimaLinhaBase_(base) {
  var max = base.getLastRow();
  if (max < 2) return 1;
  var v = base.getRange(1, 1, max, 1).getValues();
  for (var r = v.length - 1; r >= 1; r--) if (txt_(v[r][0])) return r + 1;
  return 1;
}

/* ============================ preparar a Base ============================= */

/**
 * Deixa a Base pronta para o app (idempotente):
 *  - cabeçalhos M "ID" e N "Obs";
 *  - um ID para cada linha que ainda não tem;
 *  - fórmulas I..L (Dia, Mês, Ano, N Semana) em toda linha que não tiver.
 * A Base é uma "Tabela" do Sheets: não aceita fórmula no cabeçalho, então as
 * fórmulas ficam linha a linha, como na planilha original.
 */
function preparar_() {
  var base = aba_(ABA_BASE);
  var feito = [];
  if (txt_(base.getRange(1, COL_ID).getValue()) !== 'ID') {
    base.getRange(1, COL_ID, 1, 2).setValues([['ID', 'Obs']]).setFontWeight('bold');
    feito.push('cabeçalhos');
  }
  var n = ultimaLinhaBase_(base) - 1;
  if (n > 0) {
    var forms = base.getRange(2, 9, n, 2).getFormulas();
    var faltam = forms.some(function (l) { return !l[0] || !l[1] || /RC1|,"mm/i.test(l[1]); });
    if (faltam) { formulasLinhas_(base, 2, n); feito.push('fórmulas'); }
    var ids = base.getRange(2, COL_ID, n, 1).getValues();
    var datas = base.getRange(2, 1, n, 1).getValues();
    var mudou = 0;
    for (var i = 0; i < n; i++) {
      if (!txt_(ids[i][0]) && txt_(datas[i][0])) { ids[i][0] = idNovo_(); mudou++; }
    }
    if (mudou) { base.getRange(2, COL_ID, n, 1).setValues(ids); feito.push(mudou + ' IDs'); }
  }
  return { feito: feito };
}

/** Fórmulas de Dia, Mês, Ano e N Semana (iguais às originais) da linha. */
function formulasDaLinha_(linha) {
  // Planilha em português (pt_BR): a vírgula é decimal, o separador é ";".
  var loc = (ss_().getSpreadsheetLocale && ss_().getSpreadsheetLocale()) || 'en_US';
  var sep = /^(en|ja|zh|ko|th|he|iw)/i.test(loc) ? ',' : ';';
  var a = 'A' + linha;
  return ['=DAY(' + a + ')', '=TEXT(' + a + sep + '"mm/yyyy")', '=YEAR(' + a + ')', '=WEEKNUM(' + a + ')'];
}

function formulasLinhas_(base, linha, n) {
  var fs = [];
  for (var i = 0; i < n; i++) fs.push(formulasDaLinha_(linha + i));
  base.getRange(linha, 9, n, 4).setFormulas(fs);
}

/* ================================ leitura ================================= */

function lerCadastro_() {
  var cad = aba_(ABA_CAD);
  var ultL = Math.max(cad.getLastRow(), 1), ultC = Math.max(cad.getLastColumn(), COL_FICHAS);
  var v = cad.getRange(1, 1, ultL, ultC).getValues();
  var coluna = function (c) {
    var out = [];
    for (var r = 1; r < v.length; r++) { var s = txt_(v[r][c]); if (s && out.indexOf(s) < 0) out.push(s); }
    return out;
  };
  var treinos = coluna(4);
  var fichas = [];
  for (var c = COL_FICHAS - 1; c < ultC; c++) {
    var cab = txt_(v[0][c]);
    if (!cab) continue;
    fichas.push({ treino: treinoDoCabecalho_(cab, treinos), coluna: c + 1, exercicios: coluna(c) });
  }
  return { alunos: coluna(0), locais: coluna(2), treinos: treinos, exercicios: coluna(6), fichas: fichas };
}

/** "Exercicios Push" -> "Push"; "Upper" -> "Upper". */
function treinoDoCabecalho_(cab, treinos) {
  var limpo = cab.replace(/^exerc[ií]cios?\s+/i, '').trim();
  for (var i = 0; i < treinos.length; i++) {
    if (semAcento_(treinos[i]) === semAcento_(limpo)) return treinos[i];
  }
  return limpo;
}

function lerSeries_() {
  var base = aba_(ABA_BASE);
  var n = ultimaLinhaBase_(base) - 1;
  if (n < 1) return [];
  var v = base.getRange(2, 1, n, COLS_BASE).getValues();
  var out = [];
  for (var i = 0; i < n; i++) {
    var l = v[i], data = isoData_(l[0]);
    if (!data || !txt_(l[4])) continue;
    // Formato compacto: [id, data, aluno, local, treino, exercício, série, reps, peso, obs]
    out.push([txt_(l[COL_ID - 1]), data, txt_(l[1]), txt_(l[2]), txt_(l[3]), txt_(l[4]),
      num_(l[5]), num_(l[6]), num_(l[7]), txt_(l[COL_OBS - 1])]);
  }
  return out;
}

function lerTudo_() {
  return { cadastro: lerCadastro_(), series: lerSeries_(), lidoEm: new Date().toISOString() };
}

/* ================================ séries ================================== */

function linhaDoId_(id) {
  id = txt_(id);
  if (!id) return 0;
  var base = aba_(ABA_BASE);
  var n = ultimaLinhaBase_(base) - 1;
  if (n < 1) return 0;
  var achou = base.getRange(2, COL_ID, n, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return achou ? achou.getRow() : 0;
}

function validarSerie_(d) {
  if (!txt_(d.exercicio)) throw new Error('Informe o exercício.');
  if (!txt_(d.treino)) throw new Error('Informe o treino.');
  var reps = num_(d.reps), peso = num_(d.peso);
  if (reps < 0 || peso < 0) throw new Error('Repetições e peso não podem ser negativos.');
}

function linhaSerie_(d) {
  return [dataDeIso_(d.data), txt_(d.aluno), txt_(d.local), txt_(d.treino), txt_(d.exercicio),
    num_(d.serie) || 1, num_(d.reps), num_(d.peso)];
}

/** Linha da Base com a mesma data, aluno, treino, exercício e nº de série (ou null). */
function linhaDaMesmaSerie_(d) {
  var base = aba_(ABA_BASE);
  var n = ultimaLinhaBase_(base) - 1;
  if (n < 1) return null;
  var v = base.getRange(2, 1, n, COLS_BASE).getValues();
  var low = function (x) { return txt_(x).toLowerCase(); };
  var data = txt_(d.data), aluno = low(d.aluno), treino = low(d.treino), ex = low(d.exercicio), serie = num_(d.serie) || 1;
  for (var i = v.length - 1; i >= 0; i--) {
    var r = v[i];
    if (num_(r[5]) === serie && low(r[4]) === ex && low(r[3]) === treino && low(r[1]) === aluno && isoData_(r[0]) === data) {
      return { linha: i + 2, id: txt_(r[COL_ID - 1]) };
    }
  }
  return null;
}

/** Grava uma série. O app manda o ID: se ele já está na Base, não grava de novo. */
function addSerie_(d) {
  validarSerie_(d);
  var id = txt_(d.id) || idNovo_();
  var existente = linhaDoId_(id);
  if (existente) return { id: id, linha: existente, repetida: true };
  // Mesma série (data, aluno, treino, exercício e nº) já gravada com outro ID: não duplica.
  var mesma = linhaDaMesmaSerie_(d);
  if (mesma) return { id: mesma.id || id, linha: mesma.linha, repetida: true };
  var base = aba_(ABA_BASE);
  var linha = ultimaLinhaBase_(base) + 1;
  // Uma escrita só (A..N): ou a linha entra inteira, com ID, ou não entra.
  // Não formata a data: a coluna Data da Tabela já é do tipo data.
  var valores = linhaSerie_(d).concat(formulasDaLinha_(linha), [id, txt_(d.obs)]);
  base.getRange(linha, 1, 1, COLS_BASE).setValues([valores]);
  return { id: id, linha: linha };
}

function editarSerie_(d) {
  validarSerie_(d);
  var linha = linhaDoId_(d.id);
  if (!linha) throw new Error('Série não encontrada na planilha (pode ter sido apagada).');
  var base = aba_(ABA_BASE);
  base.getRange(linha, 1, 1, 8).setValues([linhaSerie_(d)]);
  base.getRange(linha, COL_OBS).setValue(txt_(d.obs));
  return { id: d.id, linha: linha };
}

function apagarSerie_(d) {
  var linha = linhaDoId_(d.id);
  if (!linha) return { id: d.id, jaApagada: true };
  aba_(ABA_BASE).deleteRow(linha);
  return { id: d.id, apagada: true };
}

/* ================================ cadastro ================================ */

/** Acrescenta um nome numa lista do Cadastro (alunos, locais, treinos, exercícios). */
function addNaLista_(col, nome) {
  nome = txt_(nome);
  if (!nome) return false;
  var cad = aba_(ABA_CAD);
  var ult = Math.max(cad.getLastRow(), 1);
  var v = cad.getRange(1, col, ult, 1).getValues();
  var livre = 0;
  for (var r = 1; r < v.length; r++) {
    if (semAcento_(v[r][0]) === semAcento_(nome)) return false;
  }
  for (r = v.length - 1; r >= 1 && !txt_(v[r][0]); r--) livre = r + 1;
  cad.getRange(livre || v.length + 1, col).setValue(nome);
  return true;
}

var COL_LISTA = { aluno: 1, local: 3, treino: 5, exercicio: 7 };

function addCadastro_(d) {
  var col = COL_LISTA[d.tipo];
  if (!col) throw new Error('Tipo de cadastro inválido.');
  return { novo: addNaLista_(col, d.nome) };
}

/** Grava a ficha (lista de exercícios) de um treino. Cria o treino se for novo. */
function salvarFicha_(d) {
  var treino = txt_(d.treino);
  if (!treino) throw new Error('Informe o nome do treino.');
  var lista = [];
  (d.exercicios || []).forEach(function (x) { x = txt_(x); if (x && lista.indexOf(x) < 0) lista.push(x); });

  addNaLista_(COL_LISTA.treino, treino);
  lista.forEach(function (x) { addNaLista_(COL_LISTA.exercicio, x); });

  var cad = aba_(ABA_CAD);
  var ficha = lerCadastro_().fichas.filter(function (f) { return semAcento_(f.treino) === semAcento_(treino); })[0];
  var col;
  if (ficha) {
    col = ficha.coluna;
  } else {
    col = Math.max(cad.getLastColumn() + 1, COL_FICHAS);
    cad.getRange(1, col).setValue(treino).setFontWeight('bold');
  }
  var ult = Math.max(cad.getLastRow(), lista.length + 1);
  cad.getRange(2, col, ult - 1, 1).clearContent();
  if (lista.length) cad.getRange(2, col, lista.length, 1).setValues(lista.map(function (x) { return [x]; }));
  return { treino: treino, coluna: col, exercicios: lista.length };
}

/** Tira a ficha do Cadastro (a coluna fica vazia; o histórico na Base não muda). */
function apagarFicha_(d) {
  var treino = txt_(d.treino);
  var ficha = lerCadastro_().fichas.filter(function (f) { return semAcento_(f.treino) === semAcento_(treino); })[0];
  if (!ficha) return { apagada: false };
  var cad = aba_(ABA_CAD);
  cad.getRange(1, ficha.coluna, Math.max(cad.getLastRow(), 1), 1).clearContent();
  // Tira também da lista de treinos (coluna E).
  var ult = Math.max(cad.getLastRow(), 1);
  var v = cad.getRange(1, COL_LISTA.treino, ult, 1).getValues();
  var resto = [];
  for (var r = 1; r < v.length; r++) {
    var s = txt_(v[r][0]);
    if (s && semAcento_(s) !== semAcento_(treino)) resto.push([s]);
  }
  cad.getRange(2, COL_LISTA.treino, ult - 1, 1).clearContent();
  if (resto.length) cad.getRange(2, COL_LISTA.treino, resto.length, 1).setValues(resto);
  return { apagada: true };
}

/* ============================== testes manuais ============================ */

function testarLeituraInterno() {
  garantirEstrutura_(); // planilha nova: cria Cadastro e Base antes de ler
  var t = lerTudo_();
  Logger.log('Treinos: ' + t.cadastro.treinos.join(', '));
  Logger.log('Séries na Base: ' + t.series.length);
  return t.series.length;
}

return {
  doPost: doPostInterno,
  doGet: doGetInterno,
  testarLeitura: testarLeituraInterno,
  preparar: preparar_
};
})();

/* Funções visíveis no editor / chamadas pelo Google. */
function doPost(e) { return TreinoApi.doPost(e); }
function doGet(e) { return TreinoApi.doGet(e); }
/** Rode uma vez no editor para autorizar o acesso à planilha. */
function autorizar() { return TreinoApi.testarLeitura(); }
function prepararBase() { return TreinoApi.preparar(); }
