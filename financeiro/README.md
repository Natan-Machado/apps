# Meu Financeiro

App (PWA) para lançar gastos pelo celular e ver gráficos no PC, usando a planilha
**Gastos Planejamento - 2026** como banco de dados. Tudo que você lança no app cai
na aba do mês, no mesmo lugar onde você digitaria à mão, e as fórmulas da
planilha continuam funcionando.

```
apps-script/   código que vai dentro da planilha (a "API")
  Api.gs           lê e grava nas abas
  PrepararMes.gs   replica o layout de Novembro para outro mês
web/           o app (é só subir esta pasta para um site)
tests/         testes e servidor local de desenvolvimento
```

## O que o app faz

- **Lançamento rápido por texto**: "mercado 52,90 pix ontem", "uber 10 débito",
  "tênis 600 em 3x nubank". A categoria vem das palavras-chave da aba Categorias.
  Quando você escolhe a categoria à mão, o app oferece guardar a palavra nova.
- **Gasto, fixo, parcelado, entrada e investimento** num formulário só.
- **Funciona sem internet**: o lançamento fica numa fila no celular e é enviado
  quando a conexão volta.
- **Início**: entradas, saídas, saldo, quanto da renda já foi, quanto dá para
  gastar por dia até o fim do mês, fixos a pagar, faturas e meta de investimento.
- **Lançamentos**: lista do mês por dia, com busca. Toque para editar ou apagar.
  Marque fixos e parcelas como pagos. Copie os fixos do mês anterior.
- **Gráficos**: entradas x saídas no ano, gastos por grupo (toque para ver as
  categorias), por forma de pagamento, e maiores gastos.
- **Cartões e parcelas**: fatura prevista x fatura real por cartão, parcelas do
  mês e quanto já está comprometido nos próximos 6 meses.
- **Metas**: meta de investimento por mês (edita a aba Investimentos).

## Instalação (uma vez só, ~15 minutos)

### 1. Colocar a API na planilha

1. Abra a planilha e vá em **Extensões > Apps Script**.
2. Antes de colar, use a busca do editor (Ctrl+Shift+F, ou abra cada arquivo) e
   confira se já existe uma função chamada `doGet` ou `doPost`. Se existir, me avise
   antes de continuar: só pode haver uma de cada no projeto.
3. Clique em **+ > Script**, dê o nome `Api` e cole todo o conteúdo de
   `apps-script/COLAR-NO-APPS-SCRIPT.gs` (é o `Api.gs` e o `PrepararMes.gs` juntos).
4. Salve (Ctrl+S).

### 2. Gerar o token de acesso

1. No topo do editor, escolha a função **configurarToken** e clique em **Executar**.
2. O Google pede autorização: escolha sua conta, clique em **Avançado > Acessar
   (não seguro)** e **Permitir**. O aviso aparece porque o script é seu, não de um
   app publicado.
3. Abra o **Registro de execução** e copie o token que apareceu.

O token é a senha do app. Não compartilhe e não coloque em lugar público.

### 3. Preparar Dezembro (recomendado)

A aba Dez ainda está no layout antigo e com dados de dezembro/2025. Para deixá-la
igual a Novembro:

1. Escolha a função **prepararDezembro** e clique em **Executar**.
2. Ela cria uma cópia de segurança oculta, chamada `Dez (backup AAAA-MM-DD)`,
   antes de mexer. Depois copia o layout de Nov, mantém os gastos fixos (como não
   pagos) e limpa o resto.

### 4. Publicar a API

1. Clique em **Implantar > Nova implantação**.
2. Na engrenagem, escolha **App da Web**.
3. Em **Executar como**, deixe **Eu**. Em **Quem pode acessar**, escolha
   **Qualquer pessoa**. Sem isso o app não consegue falar com a planilha. O token
   continua sendo exigido em toda chamada.
4. Clique em **Implantar** e copie o endereço que termina em `/exec`.

Se um dia você alterar o código do Apps Script, vá em **Implantar > Gerenciar
implantações > editar (lápis) > Versão: Nova versão**. Assim o endereço continua o
mesmo.

### 5. Colocar o app no ar (GitHub Pages, grátis)

O app fica no repositório `apps` (github.com/Natan-Machado/apps), junto com os
outros apps. Para publicar uma versão nova, rode `node tools/publicar.mjs web` nesta
pasta. O script monta o site na branch `gh-pages` e, em 1 ou 2 minutos,
o app fica em `https://natan-machado.github.io/apps/financeiro/`.

O repositório pode ser público: o código não tem nenhum dado seu. O endereço da
API e o token ficam só no navegador de cada aparelho.

### 6. Usar no celular e no PC

1. Abra o endereço do app no Chrome.
2. Na tela **Configurações**, cole o endereço `/exec` e o token e toque em
   **Salvar e testar**.
3. No Android: menu **⋮ > Instalar app** (ou **Adicionar à tela inicial**). O app
   ganha ícone e abre em tela cheia. Segurar o ícone mostra o atalho **Novo gasto**.
4. No PC: faça o mesmo passo 2. No Chrome/Edge também dá para instalar pelo ícone
   na barra de endereço. A tecla **N** abre um novo lançamento.

## Desenvolvimento

```
npm test      # testa o leitor de frases e a API (com uma planilha simulada)
npm run dev   # abre o app em http://localhost:5173 com dados de teste
```

No `npm run dev`, use em Configurações o endereço `http://localhost:5173/api` e o
token `segredo`.

## Limites conhecidos

- Cada ação leva de 1 a 3 segundos, porque passa pelo Apps Script. O app mostra o
  lançamento na hora e envia em segundo plano.
- A aba do mês tem espaço para 68 gastos variáveis (linhas 13 a 80), 31 fixos e
  27 parcelamentos ativos. O app avisa quando lotar.
- Os meses antes de Novembro usam as categorias antigas. Nos gráficos, elas são
  convertidas para as novas quando há equivalente (Roupa → Roupas, Ifood/99 →
  Ifood, Mercado → Supermercado...). As demais aparecem como "Outros (categorias
  antigas)".
