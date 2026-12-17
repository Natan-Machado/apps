// Publica o app e/ou a API.
//   node tools/publicar.mjs web   -> carimba a versão e envia esta pasta para o repositório 'apps'
//                                    e monta o site do GitHub Pages (../tools/publicar-site.mjs)
//   node tools/publicar.mjs api   -> envia o Apps Script (a sua planilha e as de pessoas/) e atualiza
//                                    a MESMA implantação de cada uma (as URLs não mudam)
//   node tools/publicar.mjs       -> os dois
import { readFileSync, writeFileSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const WEB = join(raiz, 'web');
const API = join(raiz, 'apps-script');
const IMPLANTACAO = 'AKfycby2nZUB6uqQi4F1z_uuHKu8svaiC_Rihje_andBxRcmvbC8S7b_HgMyTf3HBACXg2sA';
const alvo = process.argv[2] || 'tudo';

const rodar = (cmd, cwd) => { console.log(`$ ${cmd}`); execSync(cmd, { cwd, stdio: 'inherit' }); };
const trocar = (arq, re, novo) => {
  const s = readFileSync(arq, 'utf8');
  if (!re.test(s)) throw new Error(`Marcador não encontrado em ${arq}`);
  writeFileSync(arq, s.replace(re, novo));
};

if (alvo === 'api' || alvo === 'tudo') {
  const quando = new Date().toISOString().slice(0, 16);
  const alvos = [{ pasta: API, implantacao: IMPLANTACAO, nome: 'Meu Treino' }];
  const PESSOAS = join(raiz, 'pessoas');
  if (existsSync(PESSOAS)) {
    for (const d of readdirSync(PESSOAS)) {
      const info = join(PESSOAS, d, 'pessoa.json');
      if (!existsSync(info)) continue;
      const p = JSON.parse(readFileSync(info, 'utf8'));
      copyFileSync(join(API, 'Api.gs'), join(PESSOAS, d, 'Api.gs'));
      copyFileSync(join(API, 'appsscript.json'), join(PESSOAS, d, 'appsscript.json'));
      alvos.push({ pasta: join(PESSOAS, d), implantacao: p.implantacao, nome: `Meu Treino - ${p.nome}` });
    }
  }
  for (const a of alvos) rodar('clasp push --force', a.pasta);
  // Já aconteceu de a implantação pegar o código anterior logo após o push.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8000);
  for (const a of alvos) rodar(`clasp create-deployment -i ${a.implantacao} --description "${a.nome} ${quando}"`, a.pasta);
}

if (alvo === 'web' || alvo === 'tudo') {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const versao = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  writeFileSync(join(WEB, 'version.json'), JSON.stringify({ versao }) + '\n');
  trocar(join(WEB, 'js/app.js'), /const VERSAO_APP = '[^']*';/, `const VERSAO_APP = '${versao}';`);
  trocar(join(WEB, 'sw.js'), /const VERSAO = '[^']*';/, `const VERSAO = 'treino-${versao}';`);
  const msg = process.argv[3] || `Versão ${versao}`;
  // Só esta pasta entra no commit (o repositório 'apps' tem os outros apps também).
  rodar('git add -A -- .', raiz);
  rodar(`git -c user.name="Meu Treino" -c user.email="noreply@example.com" commit -q -m "${msg.replace(/"/g, "'")}" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- .`, raiz);
  rodar('git push -q', raiz);
  rodar('node ../tools/publicar-site.mjs', raiz);
  console.log(`\nApp publicado: versão ${versao}. Em 1 a 2 minutos está no ar; os aparelhos atualizam sozinhos ao abrir o app.`);
}
