/**
 * Bot do Telegram que lança gastos variáveis na aba do mês atual.
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   BOT_TOKEN        token entregue pelo BotFather
 *   SECRET           texto aleatório qualquer (protege a URL do webhook)
 *   ALLOWED_CHAT_ID  seu chat id (o bot informa na primeira mensagem)
 *
 * Mensagens aceitas, por exemplo:
 *   monster energetico 12 reais
 *   nova compra: uber 18,50 pix
 *   almoço 35 crédito
 *   /desfazer   apaga o último lançamento feito pelo bot
 */

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const FORMA_PADRAO = 'Pix';        // usada quando a mensagem não diz a forma de pagamento
const LINHA_CABECALHO = 12;        // linha com "Categoria | Data | Parcelas | ..."
const PRIMEIRA_LINHA = 13;         // primeira linha de gastos variáveis
const ULTIMA_LINHA = 80;           // última linha de gastos variáveis
const ABA_PALAVRAS = 'Palavras';   // aba com palavra-chave -> categoria

const AJUDA =
  'Mande a descrição e o valor. Exemplos:\n' +
  'monster energetico 12 reais\n' +
  'nova compra: uber 18,50 pix\n' +
  'almoço 35 crédito\n\n' +
  'Sem forma de pagamento, uso ' + FORMA_PADRAO + '.\n' +
  '/desfazer apaga o último lançamento.';

const FORMAS = [
  [/\bcr[eé]dito\b/i, 'Crédito'],
  [/\bd[eé]bito\b/i, 'Débito'],
  [/\bpix\b/i, 'Pix'],
  [/\bdinheiro\b/i, 'Dinheiro']
];

// ---------- Entrada do Telegram ----------

function doPostTelegram_(e) {
  let chatId = null;
  try {
    const p = PropertiesService.getScriptProperties();
    if (!e || !e.parameter || e.parameter.secret !== p.getProperty('SECRET')) return ok_();

    const update = JSON.parse(e.postData.contents);
    const cache = CacheService.getScriptCache();
    const chave = 'u' + update.update_id;
    if (cache.get(chave)) return ok_();          // ignora reenvio do mesmo update
    cache.put(chave, '1', 600);

    const msg = update.message;
    if (!msg || !msg.text) return ok_();
    chatId = String(msg.chat.id);

    if (chatId !== p.getProperty('ALLOWED_CHAT_ID')) {
      responder_(chatId, 'Chat não autorizado. Seu chat id é ' + chatId +
        '. Cadastre esse número em ALLOWED_CHAT_ID nas propriedades do script.');
      return ok_();
    }
    responder_(chatId, tratar_(msg.text));
  } catch (err) {
    console.error(err);
    if (chatId) responder_(chatId, 'Erro: ' + err.message);
  }
  return ok_();
}

function ok_() {
  return ContentService.createTextOutput('ok');
}

function responder_(chatId, texto) {
  const token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ chat_id: chatId, text: texto }),
    muteHttpExceptions: true
  });
}

// Rode esta função uma vez, depois de publicar o app da web.
const URL_EXEC = 'https://script.google.com/macros/s/AKfycby2NWhgpGmM3Acvlss8BuHxRf2oY-2EvY-PPKuAOvvICit2BE8Nob1wvhaQ7y9sPq5-wA/exec';

function setWebhook() {
  const p = PropertiesService.getScriptProperties();
  const url = URL_EXEC + '?secret=' + encodeURIComponent(p.getProperty('SECRET'));
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + p.getProperty('BOT_TOKEN') +
    '/setWebhook?drop_pending_updates=true&url=' + encodeURIComponent(url));
  Logger.log(r.getContentText());
}

// ---------- Interpretação da mensagem ----------

function tratar_(texto) {
  const t = String(texto).trim();
  if (/^\/(start|ajuda)/i.test(t)) return AJUDA;
  if (/^\/desfazer/i.test(t)) return desfazer_();
  const compra = interpretar_(t);
  if (!compra) return 'Não achei o valor. Exemplo: monster energetico 12 reais';
  return lancar_(compra);
}

function interpretar_(texto) {
  let s = texto.replace(/^\s*(nova\s+compra|compra|gasto)\s*:?\s*/i, '');

  // O valor é o último número da mensagem (assim "uber 99 18,50" funciona).
  const re = /\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;
  let m, ultimo = null;
  while ((m = re.exec(s)) !== null) ultimo = { texto: m[0], indice: m.index };
  if (!ultimo) return null;

  let num = ultimo.texto;
  if (num.indexOf(',') >= 0) num = num.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(num)) num = num.replace(/\./g, '');
  const valor = Number(num);
  if (!(valor > 0)) return null;

  s = s.slice(0, ultimo.indice) + ' ' + s.slice(ultimo.indice + ultimo.texto.length);
  s = s.replace(/r\$/gi, ' ').replace(/\b(reais|real|reias)\b/gi, ' ');

  let forma = FORMA_PADRAO;
  for (const [padrao, nome] of FORMAS) {
    if (padrao.test(s)) {
      forma = nome;
      s = s.replace(padrao, ' ');
      break;
    }
  }

  let descricao = s.replace(/\s+/g, ' ').replace(/^[\s\-,:;]+|[\s\-,:;]+$/g, '').replace(/\s+(no|na|em|de|com|via|pelo|pela)$/i, '');
  if (!descricao) descricao = 'Sem descrição';
  descricao = descricao.charAt(0).toUpperCase() + descricao.slice(1);

  return { valor: valor, forma: forma, descricao: descricao, categoria: categoriaPor_(descricao) };
}

function norm_(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function categoriaPor_(descricao) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(ABA_PALAVRAS);
  if (!aba) aba = criarPalavras_(ss);

  const dados = aba.getRange(2, 1, Math.max(aba.getLastRow() - 1, 1), 2).getValues();
  const texto = ' ' + norm_(descricao).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const validas = ss.getSheetByName('Categorias').getRange('B2:B').getValues()
    .map(function (r) { return r[0]; }).filter(String);

  for (const [palavra, cat] of dados) {
    const k = norm_(palavra).trim();
    if (!k || !cat) continue;
    const bate = k.length < 4 ? texto.indexOf(' ' + k + ' ') >= 0 : texto.indexOf(k) >= 0;
    if (bate && validas.indexOf(cat) >= 0) return cat;
  }
  return '';
}

function criarPalavras_(ss) {
  const aba = ss.insertSheet(ABA_PALAVRAS);
  const linhas = [
    ['Palavra', 'Categoria'],
    ['monster', 'Bebidas'], ['energetico', 'Bebidas'], ['coca', 'Bebidas'], ['pepsi', 'Bebidas'],
    ['refri', 'Bebidas'], ['suco', 'Bebidas'], ['guarana', 'Bebidas'],
    ['acai', 'Lanche'], ['sorvete', 'Lanche'], ['chocolate', 'Lanche'], ['bk', 'Lanche'],
    ['kfc', 'Lanche'], ['sanduiche', 'Lanche'], ['pastel', 'Lanche'], ['lanche', 'Lanche'],
    ['ifood', 'Ifood'], ['uber', 'Uber/99'],
    ['gasolina', 'Combustível'], ['combustivel', 'Combustível'], ['etanol', 'Combustível'],
    ['pedagio', 'Pedágio'], ['estacionamento', 'Estacionamento'],
    ['mercado', 'Supermercado'], ['arroz', 'Supermercado'], ['leite', 'Supermercado'],
    ['racao', 'Pets'], ['petshop', 'Pets'], ['veterinario', 'Pets'],
    ['cinema', 'Cinema'], ['netflix', 'Streaming'], ['spotify', 'Streaming'],
    ['dentista', 'Dentista'], ['farmacia', 'Farmácia'], ['remedio', 'Farmácia'],
    ['medico', 'Médico'], ['consulta', 'Médico'], ['academia', 'Academia'],
    ['cabelo', 'Cabeleleiro'], ['barba', 'Cabeleleiro'],
    ['oleo', 'Oficina'], ['oficina', 'Oficina'], ['borracharia', 'Oficina'],
    ['presente', 'Presente'], ['restaurante', 'Restaurante'], ['almoco', 'Restaurante'],
    ['jantar', 'Restaurante'], ['sushi', 'Restaurante'], ['churrasco', 'Restaurante'],
    ['desodorante', 'Cosméticos'], ['barbeador', 'Cosméticos'],
    ['ipva', 'IPVA'], ['multa', 'Multas']
  ];
  aba.getRange(1, 1, linhas.length, 2).setValues(linhas);
  aba.getRange(1, 1, 1, 2).setFontWeight('bold');
  aba.setColumnWidth(1, 160);
  aba.setColumnWidth(2, 160);
  aba.setFrozenRows(1);
  return aba;
}

// ---------- Escrita na planilha ----------

function colunasVariaveis_(aba) {
  const h = aba.getRange(LINHA_CABECALHO, 1, 1, aba.getLastColumn()).getValues()[0]
    .map(function (x) { return String(x).trim(); });
  const c = h.lastIndexOf('Categoria');   // a última "Categoria" é a tabela de variáveis
  if (c < 0 || h[c + 1] !== 'Data' || h[c + 2] !== 'Parcelas' || h[c + 3] !== 'Descrição' ||
      h[c + 4] !== 'Forma de pagamento' || h[c + 5] !== 'Valor') {
    throw new Error('Não reconheci o cabeçalho de gastos variáveis na linha ' + LINHA_CABECALHO +
      ' da aba ' + aba.getName() + '.');
  }
  return { cat: c + 1, data: c + 2, desc: c + 4, forma: c + 5, valor: c + 6 };
}

function lancar_(c) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoje = new Date();
  const mes = Number(Utilities.formatDate(hoje, ss.getSpreadsheetTimeZone(), 'M')) - 1;
  const nome = MESES[mes];
  const aba = ss.getSheetByName(nome);
  if (!aba) throw new Error('Não achei a aba ' + nome + '.');

  const col = colunasVariaveis_(aba);
  const n = ULTIMA_LINHA - PRIMEIRA_LINHA + 1;
  const desc = aba.getRange(PRIMEIRA_LINHA, col.desc, n, 1).getValues();
  const val = aba.getRange(PRIMEIRA_LINHA, col.valor, n, 1).getValues();

  let linha = 0;
  for (let i = 0; i < n; i++) {
    if (desc[i][0] === '' && (val[i][0] === '' || val[i][0] === 0)) { linha = PRIMEIRA_LINHA + i; break; }
  }
  if (!linha) return 'Sem linha livre na aba ' + nome + ' (linhas ' + PRIMEIRA_LINHA + ' a ' + ULTIMA_LINHA + ').';

  aba.getRange(linha, col.cat).setValue(c.categoria);
  aba.getRange(linha, col.data).setValue(hoje);
  aba.getRange(linha, col.desc).setValue(c.descricao);
  aba.getRange(linha, col.forma).setValue(c.forma);
  aba.getRange(linha, col.valor).setValue(c.valor);

  PropertiesService.getScriptProperties()
    .setProperty('ULTIMO', JSON.stringify({ aba: nome, linha: linha, descricao: c.descricao }));

  return 'Lançado em ' + nome + ' (linha ' + linha + ')\n' +
    (c.categoria || 'SEM CATEGORIA (escolha na planilha)') + ' | ' + c.descricao + ' | ' + c.forma +
    ' | R$ ' + c.valor.toFixed(2).replace('.', ',');
}

function desfazer_() {
  const p = PropertiesService.getScriptProperties();
  const salvo = p.getProperty('ULTIMO');
  if (!salvo) return 'Nada para desfazer.';
  const u = JSON.parse(salvo);
  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(u.aba);
  if (!aba) return 'Não achei a aba ' + u.aba + '.';

  const col = colunasVariaveis_(aba);
  if (aba.getRange(u.linha, col.desc).getValue() !== u.descricao) {
    return 'A linha ' + u.linha + ' foi alterada depois do lançamento. Apague na planilha.';
  }
  [col.cat, col.data, col.desc, col.forma, col.valor].forEach(function (cc) {
    aba.getRange(u.linha, cc).clearContent();
  });
  p.deleteProperty('ULTIMO');
  return 'Desfeito: ' + u.descricao + ' (' + u.aba + ', linha ' + u.linha + ').';
}

function pegarChatId() {
  const token = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/deleteWebhook');
  Logger.log(UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates').getContentText());
}

function diagnostico() {
  const p = PropertiesService.getScriptProperties();
  const info = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' +
    p.getProperty('BOT_TOKEN') + '/getWebhookInfo').getContentText()).result;
  Logger.log('url: ' + String(info.url).replace(/secret=.*/, 'secret=***'));
  Logger.log('pendentes: ' + info.pending_update_count);
  Logger.log('ultimo erro: ' + (info.last_error_message || 'nenhum') + ' em ' +
    (info.last_error_date ? new Date(info.last_error_date * 1000) : '-'));
}

function doGetTelegram_() {
  return ContentService.createTextOutput('bot ativo');
}