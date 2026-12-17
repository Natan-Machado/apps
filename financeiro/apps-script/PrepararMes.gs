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

  /**
   * opcoes.idxModelo: mês (0-11) do modelo, quando o modelo não é uma aba de mês (ex.: "_Modelo").
   * opcoes.semBackup: não cria a cópia da aba (a virada de ano já faz backup da planilha inteira).
   */
  function preparar(destino, modelo, opcoes) {
    modelo = modelo || 'Nov';
    opcoes = opcoes || {};
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var idx = ABAS.indexOf(destino);
    var idxModelo = opcoes.idxModelo !== undefined ? opcoes.idxModelo : ABAS.indexOf(modelo);
    if (idx < 0 || idxModelo < 0) throw new Error('Mês inválido.');
    if (destino === modelo) throw new Error('Destino e modelo são a mesma aba.');
    var src = ss.getSheetByName(modelo);
    var dst = ss.getSheetByName(destino);
    if (!src || !dst) throw new Error('Aba não encontrada.');

    var colunaAntiga = dst.getLastColumn();

    // 1. Backup
    var backup = null;
    if (!opcoes.semBackup) {
      var hoje = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      backup = dst.copyTo(ss).setName(destino + ' (backup ' + hoje + ')');
      backup.hideSheet();
    }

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
    return 'Aba ' + destino + ' preparada a partir de ' + modelo + (backup ? '. Backup: ' + backup.getName() : '.');
  }

  return { preparar: preparar };
})();

function prepararDezembro() {
  var msg = PrepararMes.preparar('Dez', 'Nov');
  Logger.log(msg);
  return msg;
}
