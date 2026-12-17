// Publica o app e/ou a API.
//   node tools/publicar.mjs web   -> carimba a versão e envia esta pasta para o repositório 'apps'
//                                    e monta o site do GitHub Pages (../tools/publicar-site.mjs)
//   node tools/publicar.mjs api   -> envia o Apps Script e atualiza a MESMA implantação (URL não muda)
//   node tools/publicar.mjs       -> os dois
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const WEB = join(raiz, 'web');
const PLANILHA = join(raiz, 'planilha-script');
const IMPLANTACAO = 'AKfycbxqRcfmJncYsi7ptCJhpGav2wvUIeS8PrX_IwblZfGTBilNxOPwgbntncX0ImWmulovMA';
const alvo = process.argv[2] || 'tudo';

const rodar = (cmd, cwd) => { console.log(`$ ${cmd}`); execSync(cmd, { cwd, stdio: 'inherit' }); };
const trocar = (arq, re, novo) => {
  const s = readFileSync(arq, 'utf8');
  if (!re.test(s)) throw new Error(`Marcador não encontrado em ${arq}`);
  writeFileSync(arq, s.replace(re, novo));
};

if (alvo === 'api' || alvo === 'tudo') {
  // Gera a versão da planilha a partir de apps-script/ (sem doGet/doPost: quem roteia é o Roteador.js).
  const api = readFileSync(join(raiz, 'apps-script/Api.gs'), 'utf8');
  const corte = api.indexOf('/* Funções visíveis no editor / chamadas pelo Google. */');
  if (corte < 0) throw new Error('Marcador do fim do Api.gs não encontrado');
  writeFileSync(join(PLANILHA, 'FinAppApi.js'), api.slice(0, corte) +
    '/* Funções visíveis no editor. doGet/doPost ficam no arquivo Roteador. */\n' +
    'function configurarToken() { return FinApp.configurarToken(); }\n' +
    'function testarLeitura() { return FinApp.testarLeitura(); }\n');
  writeFileSync(join(PLANILHA, 'FinAppPrepararMes.js'), readFileSync(join(raiz, 'apps-script/PrepararMes.gs'), 'utf8'));
  rodar('clasp push --force', PLANILHA);
  rodar(`clasp create-deployment -i ${IMPLANTACAO} --description "Meu Financeiro ${new Date().toISOString().slice(0, 16)}"`, PLANILHA);
}

if (alvo === 'web' || alvo === 'tudo') {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const versao = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  writeFileSync(join(WEB, 'version.json'), JSON.stringify({ versao }) + '\n');
  trocar(join(WEB, 'js/app.js'), /const VERSAO_APP = '[^']*';/, `const VERSAO_APP = '${versao}';`);
  trocar(join(WEB, 'sw.js'), /const VERSAO = '[^']*';/, `const VERSAO = 'fin-${versao}';`);
  const msg = process.argv[3] || `Versão ${versao}`;
  // Só esta pasta entra no commit (o repositório 'apps' tem os outros apps também).
  rodar('git add -A -- .', raiz);
  rodar(`git -c user.name="Meu Financeiro" -c user.email="noreply@example.com" commit -q -m "${msg.replace(/"/g, "'")}" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- .`, raiz);
  rodar('git push -q', raiz);
  rodar('node ../tools/publicar-site.mjs', raiz);
  console.log(`\nApp publicado: versão ${versao}. Em 1 a 2 minutos está no ar; os aparelhos atualizam sozinhos ao abrir o app.`);
}
