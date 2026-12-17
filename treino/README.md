# Meu Treino

App (PWA) para registrar os treinos no celular durante a academia e ver a evolução
no celular ou no PC, usando a planilha **Gestao Treinamento** como banco de dados.
Cada série registrada no app vira uma linha na aba **Base**, no mesmo formato de
quem digita à mão, e o Dashboard continua funcionando.

- App: https://natan-machado.github.io/apps/treino/
- Código do app: https://github.com/Natan-Machado/treino (só a pasta `web/`, sem dados nem token)
- API: Apps Script "Meu Treino API", ligado à planilha (Extensões > Apps Script)

```
apps-script/   código que fica dentro da planilha (a "API")
  Api.gs         lê o Cadastro e a Base, grava séries e fichas
  Token.gs       a senha da API (NÃO vai para o GitHub)
web/           o app (publicado no GitHub Pages)
tests/         testes e servidor local com dados simulados
tools/         publicar.mjs e gerar-icones.mjs
CONFIGURAR.txt link que já abre o app conectado (tem o token: não compartilhe)
```

## O que o app faz

- **Treinar**: escolhe o treino (o app sugere o próximo da rotação), mostra os
  exercícios da ficha na ordem, com o que você fez na última vez. Os campos já vêm
  preenchidos com as reps e a carga da última vez: é só tocar em ✓ a cada série.
  - Timer de descanso automático depois de cada série (vibra e apita no fim).
  - Avisa quando bate recorde de carga e sugere subir a carga quando você bateu as
    reps em todas as séries da última vez.
  - A tela não apaga enquanto o treino está aberto.
  - Funciona sem internet: as séries ficam numa fila no celular e vão para a
    planilha quando a conexão volta.
  - Toque numa série feita para corrigir ou apagar.
- **Início**: próximo treino sugerido, dias treinados na semana x meta, sequência de
  semanas com a meta batida, volume, calendário das últimas 12 semanas, recordes
  recentes.
- **Histórico**: treinos por mês, com filtro por tipo. Abre o treino para ver,
  corrigir, completar ou apagar.
- **Progresso**: geral (dias por semana, volume semanal, treinos por tipo,
  exercícios mais feitos) e por exercício (carga máxima e 1RM estimado ao longo do
  tempo, volume por sessão, todas as sessões, média por nº da série, como a tabela
  do Dashboard).
- **Fichas**: cria, edita, reordena e apaga fichas (colunas I em diante do
  Cadastro). A ordem das fichas é a ordem da rotação. Cadastra exercícios, locais e
  alunos.
- Cardio (Escada, Esteira, Bike...): o app registra os minutos na coluna Peso.

## O que mudou na planilha

- **Base**: colunas novas **M (ID)** e **N (Obs)**. O ID identifica cada série para
  o app poder corrigir e apagar a linha certa. As linhas antigas ganharam ID na
  primeira vez que o app abriu.
- **Base I:L** (Dia, Mês, Ano, N Semana): continuam fórmulas por linha, como antes.
  A Base é uma "Tabela" do Sheets, que não aceita fórmula no cabeçalho. O app grava
  as fórmulas em cada linha nova e recoloca as que estiverem faltando.
- **Dashboard**: as duas tabelas dinâmicas liam só até a linha 325 da Base. Agora
  leem até a 11000.
- **Cardio** (Esteira, Bicicleta, Escada...): na Base, **QTD Peso = minutos** e
  **QTD Repetições = distância em km** (0 quando não informada).
- **Séries repetidas**: a API não grava de novo uma série com a mesma data, aluno,
  treino, exercício e nº de série; o app ignora o mesmo envio repetido em 3 s.

## Instalação

Já foi feita (API implantada e app publicado). Falta só uma coisa, que precisa ser
feita por você, uma vez:

### Autorizar a API

1. Abra a planilha > **Extensões > Apps Script** (projeto "Meu Treino API").
2. No topo, escolha a função **autorizar** e clique em **Executar**.
3. O Google pede permissão: escolha sua conta > **Avançado > Acessar Meu Treino API
   (não seguro) > Permitir**. O aviso aparece porque o script é seu, não de um app
   publicado.
4. O registro de execução mostra quantas séries tem na Base. Pronto.

### Usar no celular e no PC

1. Abra o link que está em `CONFIGURAR.txt` no Chrome do celular. O app já abre
   conectado. (Ou abra o app e cole o endereço e o token em Configurações.)
2. Android: menu **⋮ > Instalar app**. Segurar o ícone mostra o atalho **Treinar**.
3. Em **Configurações**, ajuste a meta de dias por semana, o descanso entre séries
   e quando o app deve sugerir subir a carga.
4. iPhone: abra o link no **Safari** > **Compartilhar** > **Adicionar à Tela de
   Início**. Notificações só funcionam com iOS 16.4+ e com o app aberto pelo ícone.
   O aviso de fim de descanso com o app em segundo plano não é garantido no iPhone.

## Outras pessoas (uma planilha por pessoa)

O app é o mesmo para todos. Os dados de cada pessoa ficam na planilha dela, com a
sua própria API e token. Em **Configurações > Planilhas** dá para ter várias
planilhas no mesmo aparelho e trocar entre elas (ex.: montar a ficha de outra pessoa).

Criar a planilha de uma pessoa nova:

1. `node tools/nova-pessoa.mjs "Nome"`: cria uma planilha em branco no seu Drive
   ("Treino - Nome"), com a API, e grava `pessoas/<nome>/CONFIGURAR.txt`. Da sua
   planilha só vai o catálogo de exercícios; locais, fichas e séries começam vazios.
   No app, aluno e local padrão valem só se existirem no Cadastro da planilha em uso.
2. Abra o link do Apps Script desse arquivo e execute **autorizar** uma vez.
3. Compartilhe a planilha com a pessoa (opcional) e mande para ela o link do app
   que está no `CONFIGURAR.txt`. No seu aparelho, o mesmo link adiciona a planilha
   dela em **Planilhas**.

`node tools/publicar.mjs api` atualiza a API de todas as pessoas de `pessoas/`.

## Desenvolvimento

```
npm test                     # cálculos + API (planilha simulada)
npm run dev                  # app em http://localhost:5174 com 12 semanas de dados inventados
python tests/e2e.py <pasta>  # com o dev rodando: faz um treino no Chrome e tira prints
node tools/publicar.mjs web  # publica o app (os aparelhos atualizam sozinhos)
node tools/publicar.mjs api  # envia o Apps Script e atualiza a mesma implantação (URL não muda)
```

No `npm run dev`, use em Configurações o endereço `http://localhost:5174/api` e o
token `segredo`.
