// Virada de ano: arquivo do ano, Parcelas no ano novo, meses zerados (PrepararMes simulado).
process.env.SO_FIXTURE = '1';
import assert from 'node:assert/strict';
import { Aba, carregarGas } from './gas-mock.mjs';
const { montarAbas } = await import('./api.test.mjs');

const abas = montarAbas();
abas.Dez = Object.assign(new Aba('Dez', 12), { cel: new Map(abas.Nov.cel) });
const preparados = [];
const PrepararMes = { preparar: (d, m, o) => { preparados.push([d, m, o.idxModelo, o.semBackup]); return 'ok'; } };
const { chamar } = carregarGas(abas, 'apps-script/Api.gs', { PrepararMes });

// Antes do fim do ciclo de dezembro é recusado (hoje é 2026).
assert.match(chamar('virarAno', { confirmar: 'SIM' }).erro, /ciclo de dezembro/);
assert.equal(chamar('virarAno', {}).ok, false);

const r = chamar('virarAno', { confirmar: 'SIM', forcar: true });
assert.ok(r.ok, r.erro);
assert.equal(r.dados.arquivado, 2026);
assert.equal(r.dados.novoAno, 2027);
assert.ok(r.dados.lancamentos > 10);
assert.equal(preparados.length, 12);
assert.deepEqual(preparados[0], ['Jan', '_Modelo virada', 11, true]);
assert.ok(!abas['_Modelo virada'], 'modelo temporário apagado');
assert.equal(abas.Parcelas.get(4, 2), 2027);
assert.equal(abas.Parcelas.get(7, 3), '', 'Celular Mamãe terminou em 12/2026 e saiu');

const cfg = chamar('config').dados;
assert.deepEqual(cfg.arquivos, [2026]);
assert.equal(cfg.ano, 2027);

const a = chamar('arquivo', { ano: 2026 });
assert.ok(a.ok, a.erro);
assert.equal(a.dados.meses[10].resumo.entradas, 2800);
assert.ok(a.dados.meses[10].porGrupo['Alimentação'] > 0);
assert.ok(a.dados.maiores.length > 0);

assert.match(chamar('virarAno', { confirmar: 'SIM' }).erro, /ciclo de dezembro/); // segundo clique: barrado
console.log('virada de ano: ok');
