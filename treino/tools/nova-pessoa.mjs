// Cria a planilha de treino de uma pessoa nova, já com a API.
//   node tools/nova-pessoa.mjs "Nome da Pessoa"
//
// O que faz:
//  1. cria no SEU Google Drive a planilha "Treino - Nome" com um Apps Script ligado;
//  2. gera um token só dela e envia o código da API (apps-script/Api.gs);
//  3. implanta como App da Web e escreve pessoas/<nome>/CONFIGURAR.txt com o link.
// Depois: autorizar uma vez (função autorizar no editor) e compartilhar a planilha.
import { mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const nome = (process.argv[2] || '').trim();
if (!nome) { console.error('Uso: node tools/nova-pessoa.mjs "Nome da Pessoa"'); process.exit(1); }
const slug = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const raiz = fileURLToPath(new URL('..', import.meta.url));
const pasta = join(raiz, 'pessoas', slug);
if (existsSync(join(pasta, '.clasp.json'))) { console.error(`Já existe: ${pasta}`); process.exit(1); }
mkdirSync(pasta, { recursive: true });

const MINHA_API = 'https://script.google.com/macros/s/AKfycby2nZUB6uqQi4F1z_uuHKu8svaiC_Rihje_andBxRcmvbC8S7b_HgMyTf3HBACXg2sA/exec';
const rodar = (cmd) => { console.log(`$ ${cmd}`); return execSync(cmd, { cwd: pasta, encoding: 'utf8' }); };

// Catálogo de exercícios atual da SUA planilha (só os nomes; nenhum treino, local ou série é copiado).
async function catalogoAtual() {
  try {
    const token = (readFileSync(join(raiz, 'apps-script', 'Token.gs'), 'utf8').match(/'([^']+)'/) || [])[1];
    const r = await fetch(MINHA_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ token, acao: 'dados' }) });
    const j = await r.json();
    const lista = j.ok ? j.dados.cadastro.exercicios : [];
    console.log(`Catálogo copiado da sua planilha: ${lista.length} exercícios.`);
    return lista;
  } catch (e) {
    console.log(`Não consegui ler o catálogo da sua planilha (${e.message}); vai o catálogo padrão.`);
    return [];
  }
}
const catalogo = await catalogoAtual();
const manifesto = join(raiz, 'apps-script', 'appsscript.json');

// 1. Planilha + script ligado (clasp cria a planilha nova com --type sheets).
const criado = rodar(`clasp create --type sheets --title "Treino - ${nome.replace(/"/g, '')}" --rootDir .`);
console.log(criado);

// 2. Código, manifesto (o clasp sobrescreve com o padrão), token e nome.
copyFileSync(join(raiz, 'apps-script', 'Api.gs'), join(pasta, 'Api.gs'));
copyFileSync(manifesto, join(pasta, 'appsscript.json'));
const token = randomBytes(24).toString('hex');
writeFileSync(join(pasta, 'Token.gs'), `/** Token do app "Meu Treino" de ${nome}. É a senha da API: não compartilhe. */\nvar TREINO_APP_TOKEN = '${token}';\n`);
writeFileSync(join(pasta, 'Pessoa.gs'), `/** Dona desta planilha (vira o aluno no Cadastro). */\nvar TREINO_ALUNO = ${JSON.stringify(nome)};\n/** Exercícios copiados da planilha de origem quando esta foi criada. */\nvar TREINO_CATALOGO = ${JSON.stringify(catalogo)};\n`);
rodar('clasp push --force');
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8000);

// 3. Implantação.
const dep = rodar(`clasp create-deployment --description "Meu Treino - ${nome.replace(/"/g, '')}"`);
const implantacao = (dep.match(/Deployed (\S+)/) || [])[1];
if (!implantacao) throw new Error('Não achei o id da implantação na saída do clasp.');
const clasp = JSON.parse(readFileSync(join(pasta, '.clasp.json'), 'utf8'));
if (!clasp.parentId) clasp.parentId = (criado.match(/spreadsheets\/d\/([\w-]+)|[?&]id=([\w-]+)/) || []).slice(1).find(Boolean);
if (Array.isArray(clasp.parentId)) clasp.parentId = clasp.parentId[0];
const url = `https://script.google.com/macros/s/${implantacao}/exec`;
writeFileSync(join(pasta, 'pessoa.json'), JSON.stringify({ nome, implantacao, url, planilha: clasp.parentId, script: clasp.scriptId }, null, 2) + '\n');
const link = `https://natan-machado.github.io/apps/treino/#config?url=${encodeURIComponent(url)}&token=${token}&nome=${encodeURIComponent(nome)}`;
writeFileSync(join(pasta, 'CONFIGURAR.txt'), `Planilha de treino de ${nome}.
NÃO compartilhe este arquivo em lugar público: tem o token (a senha da planilha).

Planilha: https://docs.google.com/spreadsheets/d/${clasp.parentId}/edit
Apps Script (rodar "autorizar" uma vez): https://script.google.com/d/${clasp.scriptId}/edit

Link que abre o app já conectado nesta planilha:
${link}

Ou cole à mão em Configurações:
Endereço: ${url}
Token: ${token}
`);
console.log(`\nPronto. Próximos passos em ${join(pasta, 'CONFIGURAR.txt')}`);
