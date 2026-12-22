# App193 — Painel Web

Painel utilizado pela guarnição do **Corpo de Bombeiros Militar de Campo Verde
(MT)** para atender e despachar as ocorrências registradas pelos cidadãos no
aplicativo mobile.

Trabalho de conclusão do curso de Análise e Desenvolvimento de Sistemas —
IFMT Câmpus Campo Verde. Trabalho reconhecido com **Troféu de Mérito
Estudantil** na 1ª Jornada de Ensino, Pesquisa e Extensão do câmpus, em 2025.

🔗 **Demo:** https://app-cbm-web.vercel.app

> O acesso é autenticado. A API que atendia esta instância está fora do ar, de
> modo que o login não conclui — para ver o painel funcionando, suba a
> [API](https://github.com/HumbertoQueiroz/APPCBM-BackEnd) localmente conforme
> as instruções abaixo.

## Funcionalidades

- **Entrada com perfil** (atendente ou administrador): sessão com token e prazo,
  menu e telas conforme o perfil
- **Lista operacional de ocorrências**: abertas por padrão, da mais urgente para
  a menos, com prioridade, tempo de espera, local, vítimas, solicitante e
  telefone; filtros por situação, tipo, período e busca (com "Limpar filtros"); atualização automática
  a cada 20 s, aviso de nova ocorrência (mensagem, contador na aba e som
  opcional) e navegação por teclado
- **Detalhe da ocorrência**: solicitante, local com mapa, vítimas, tempos
  (até o despacho, resposta, duração), viaturas empenhadas e linha do tempo do
  atendimento
- **Despacho** com a situação de cada viatura: ocupadas, inativas e em manutenção
  ficam bloqueadas; várias viaturas ou "sem deslocamento"
- **Marcos do atendimento em ordem** (saída → local → hospital → retorno),
  observações, encerramento com descrição, reabertura, trote com motivo,
  cancelamento (inclusive o pedido do cidadão) e marcação de duplicidade
- **Nova ocorrência por telefone**, com aviso de possível duplicidade e rascunho
  guardado na aba (volta ao recarregar; pede confirmação antes de sair com o
  chamado a meio)
- **Viaturas**: lista com situação e, para administradores, cadastro, edição,
  manutenção e inativação
- **Usuários** (administradores): internos e cidadãos, perfil, ativação,
  redefinição de senha e preenchimento do endereço pelo CEP
  ([ViaCEP](https://viacep.com.br))
- **Relatório** por período, tipo e situação, com tempos médios, exportação em
  CSV e impressão
- **Esqueci a senha**: o login leva a uma tela que pede o código enviado por e-mail e define a nova senha
- **Minha conta**: troca de senha

### Acessibilidade e telas pequenas

- Tabelas viram **cartões até 1200 px** (e mantêm os papéis de tabela para o
  leitor de tela); nenhuma tela ganha rolagem horizontal por causa de texto
  longo sem espaço. As barras ficam fixas só em tela grande: a superior com
  mais de 900 px de largura e 500 px de altura, a de ações do detalhe com 800 px
  de altura (juntas ocupam cerca de 15 % da tela).
- Menu lateral em **gaveta** abaixo de 900 px: fechado, fica fora da ordem de
  Tab e da árvore de acessibilidade; aberto, o foco vai para dentro, fica preso
  (Tab e Shift+Tab circulam), Esc ou clicar fora fecham e o foco volta ao botão
  "Menu".
- A cada troca de tela o foco vai para o título (`h1`) e a página nova é
  anunciada numa região `aria-live`. Ao enviar um formulário com erro, o foco
  vai para o primeiro campo inválido.
- Alvos de toque de pelo menos 24 px (44 px de altura no celular), contraste AA,
  texto de pelo menos 14 px, foco visível, rótulos em todos os campos e o tempo
  de espera com texto ("urgente", "atenção") além da cor.
- Os limites de texto das telas são os mesmos da API (motivo de trote e de
  cancelamento 500, encerrar e reabrir 2000, busca 100, viatura e usuário com
  tamanho por campo) e mostram contador onde faz diferença. Quando a API aponta o
  campo com problema (`{ message, code, field }`), a mensagem aparece junto
  dele.

## Stack

React 19 · Create React App · React Router 6 · CSS próprio com variáveis de
design · Jest, Testing Library e jest-axe · Deploy na Vercel

## Rodando localmente

Requisitos: Node.js 20+.

```bash
git clone https://github.com/HumbertoQueiroz/AppCbmWeb
cd AppCbmWeb
npm install
npm start                     # http://localhost:3000
```

O painel depende da [API](https://github.com/HumbertoQueiroz/APPCBM-BackEnd),
que precisa estar em execução (por padrão em `http://localhost:8080`). Entre com
um usuário militar criado na API (veja `npm run seed` no repositório dela).

### Apontando para outra API

O endereço da API vem da variável de ambiente `REACT_APP_API_URL`, lida em um
único módulo, `src/config/api.js`. Sem a variável, o painel usa
`http://localhost:8080`.

Para apontar para outra instância, copie `.env.example` para `.env` e ajuste:

```env
REACT_APP_API_URL=https://api.meudominio.com.br
```

Reinicie o `npm start` depois de alterar o arquivo. Na Vercel, defina a mesma
variável em *Project Settings → Environment Variables*. A API precisa listar a
origem do painel em `CORS_ORIGINS`.

### Build de produção

`npm run build` lê o `.env.production` da **raiz do projeto**, que desliga os
*source maps* (`GENERATE_SOURCEMAP=false`): o código-fonte do painel não vai
para o navegador. Esse arquivo é versionado, então não coloque segredos nele, e
nada de `.env` dentro de `public/`, pois tudo o que está em `public/` é publicado.
O CI falha se o `build/` tiver arquivos `*.map` ou `.env*`.

## Testes

```bash
npm test                      # modo interativo
CI=true npm test -- --watchAll=false
```

Cobrem o login (inclusive Enter, erro por campo e API fora do ar), a proteção
das rotas, a lista de ocorrências (filtros, datas inválidas, aviso de falha de
atualização), o despacho com viaturas bloqueadas, os diálogos de motivo (limites
e mínimo), a nova ocorrência (rascunho, aviso ao sair, telefone, coordenadas),
viaturas (placa, edição), usuários, relatório, recuperação de senha, conta, o
menu em gaveta (foco, Esc, `inert`), a troca de tela, o cliente da API e as
funções de formatação e validação.

Os testes de **acessibilidade** usam [jest-axe](https://github.com/NickColley/jest-axe)
(`src/a11y.test.js`, axe-core com as regras WCAG 2.0, 2.1 e 2.2 A/AA) nas telas
principais. O jsdom não tem layout: contraste, tamanho de alvo e rolagem
horizontal são conferidos no navegador, e `src/css.test.js` garante que as regras
de CSS decididas na auditoria continuam no `index.css`.

## Estrutura

```
src/
  App.js                      Rotas (roteador de dados, para bloquear saída com alterações) e perfil
  config/api.js               Endereço da API (REACT_APP_API_URL)
  lib/
    api.js                    Cliente da API: token, erros em português (code e field), 401
    draft.js                  Rascunhos em sessionStorage
    formErrors.js             Em que campo da tela mostrar o erro da API
    format.js                 Datas, tempos, máscaras, validações, rótulos
    sound.js                  Aviso sonoro de nova ocorrência
  hooks/useFetch.js           Carga de dados com atualização automática (stale, enabled)
  hooks/useFocusOnError.js    Foco no primeiro campo inválido depois do envio
  hooks/useMediaQuery.js      Media query em React (menu em gaveta)
  contexts/                   Sessão (AuthContext) e avisos (ToastContext)
  components/                 Layout (menu em gaveta, foco, anúncio de página), Modal acessível,
                              campos (com contador), tabela responsiva, ReasonDialog, selos
  pages/
    Login.js                  Entrada
    OccurrenceList.js         Lista operacional
    OccurrenceDetail.js       Detalhe, despacho, marcos e encerramento
    NewOccurrence.js          Chamado recebido por telefone
    Vehicles.js               Frota
    Users.js                  Usuários (administrador)
    Reports.js                Relatório
    Account.js                Minha conta
  index.css                   Variáveis de design e componentes
vercel.json                   Reescrita de rotas para o app de página única
```

## Observações

O registro do service worker está desativado (`serviceWorkerRegistration.unregister()`
em `src/index.js`): o painel mostra dados ao vivo e uma versão antiga em cache
poderia exibir informação desatualizada.

## Projeto completo

| Camada | Repositório |
|---|---|
| App mobile | [APP-CBM-CAMPO-VERDE](https://github.com/HumbertoQueiroz/APP-CBM-CAMPO-VERDE) |
| API | [APPCBM-BackEnd](https://github.com/HumbertoQueiroz/APPCBM-BackEnd) |
| Painel web | este repositório |
