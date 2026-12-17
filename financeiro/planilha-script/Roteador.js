/**
 * Único ponto de entrada do App da Web.
 * - Requisições do app "Meu Financeiro" trazem { acao } no corpo (POST) ou ?acao= (GET).
 * - O resto (webhook do Telegram, que chega com ?secret=) vai para o bot.
 */
function doPost(e) {
  var corpo = null;
  try { corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { corpo = null; }
  if (corpo && corpo.acao) return FinApp.doPost(e);
  return doPostTelegram_(e);
}

function doGet(e) {
  if (e && e.parameter && e.parameter.acao) return FinApp.doGet(e);
  return doGetTelegram_(e);
}
