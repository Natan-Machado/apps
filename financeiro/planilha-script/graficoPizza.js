function corrigirCoresPizza() {
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Nov');
  // Ordem das linhas 22 a 32 da tabela "Gastos por grupo"
  var cores = [
    '#21C25E', // Alimentação
    '#820AD1', // Cuidados Pessoais
    '#005CA9', // Educação e Tecnologia
    '#009EE3', // Espiritual e Doações
    '#3C3C3C', // Financeiro e Outros
    '#FF7A00', // Lazer e Social
    '#CC092F', // Moradia
    '#FCE300', // Saúde e Bem-estar
    '#003882', // Transporte
    '#EC7000', // Veículos
    '#BDBDBD'  // Sem categoria
  ];
  aba.getCharts().forEach(function (grafico) {
    if (grafico.getOptions().get('title') === 'Gastos por grupo') {
      aba.updateChart(grafico.modify().setOption('colors', cores).build());
    }
  });
}