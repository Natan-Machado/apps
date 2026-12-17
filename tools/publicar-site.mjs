// Monta o site (index.html + a pasta web/ de cada app) e publica na branch gh-pages,
// que o GitHub Pages serve em https://natan-machado.github.io/apps/<app>/.
//   node tools/publicar-site.mjs
// Os scripts tools/publicar.mjs de cada app chamam este no fim.
import { cpSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/** Apps publicados: cada um é uma pasta com o app em web/. Acrescente aqui um app novo. */
const APPS = ['financeiro', 'treino'];

const raiz = fileURLToPath(new URL('..', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'meus-apps-'));
const site = join(tmp, 'site');
const env = {
  ...process.env,
  GIT_INDEX_FILE: join(tmp, 'index'),
  GIT_AUTHOR_NAME: 'Meus Apps', GIT_AUTHOR_EMAIL: 'noreply@example.com',
  GIT_COMMITTER_NAME: 'Meus Apps', GIT_COMMITTER_EMAIL: 'noreply@example.com',
};
const git = (args) => execSync(`git ${args}`, { cwd: raiz, env, encoding: 'utf8' }).trim();

try {
  cpSync(join(raiz, 'index.html'), join(site, 'index.html'));
  writeFileSync(join(site, '.nojekyll'), '');
  for (const app of APPS) {
    if (!existsSync(join(raiz, app, 'web'))) throw new Error(`Pasta ${app}/web não encontrada`);
    cpSync(join(raiz, app, 'web'), join(site, app), { recursive: true });
  }
  // Commit da pasta montada sem tocar na branch atual (índice temporário).
  git(`--work-tree="${site}" add -A`);
  const arvore = git('write-tree');
  let pai = '';
  try { git('fetch -q origin gh-pages'); pai = git('rev-parse --verify -q FETCH_HEAD'); } catch { /* primeira vez */ }
  if (pai && git(`rev-parse ${pai}^{tree}`) === arvore) {
    console.log('Site sem mudanças.');
  } else {
    const commit = git(`commit-tree ${arvore}${pai ? ` -p ${pai}` : ''} -m "Site ${new Date().toISOString().slice(0, 16)}"`);
    git(`push -q origin ${commit}:refs/heads/gh-pages`);
    console.log('Site publicado na branch gh-pages: https://natan-machado.github.io/apps/');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
