# Meus Apps

Apps pessoais (PWA) que usam uma planilha do Google como banco de dados.
Cada app fica numa pasta própria; a pasta `web/` de cada um é o app publicado.

| App | Pasta | Endereço |
| --- | --- | --- |
| Meu Financeiro | [`financeiro/`](financeiro/) | https://natan-machado.github.io/apps/financeiro/ |
| Meu Treino | [`treino/`](treino/) | https://natan-machado.github.io/apps/treino/ |

## Publicar

Em cada app: `node tools/publicar.mjs web` (app), `node tools/publicar.mjs api`
(Apps Script) ou `node tools/publicar.mjs` (os dois). O commit inclui só a pasta
daquele app. Em seguida, [`tools/publicar-site.mjs`](tools/publicar-site.mjs) junta
a pasta `web/` de cada app na branch `gh-pages`, que o GitHub Pages publica em 1 a 2
minutos. Para republicar só o site: `node tools/publicar-site.mjs`.

## Novo app

1. Crie a pasta `nome-do-app/` com o app em `nome-do-app/web/`.
2. Acrescente o app na lista `APPS` de `tools/publicar-site.mjs`, na tabela acima e em `index.html`.

## O que não vai para o git

Tokens (`Token.gs`, `FinAppToken.js`), links de acesso (`CONFIGURAR.txt`), IDs dos
scripts (`.clasp.json`) e as planilhas de outras pessoas (`treino/pessoas/`) ficam
só neste computador. Veja o [`.gitignore`](.gitignore). Faça backup deles à parte.
