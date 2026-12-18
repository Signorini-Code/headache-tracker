# Headache Tracker

Diário pessoal de dor de cabeça para o celular. Registre uma crise em poucos segundos, acompanhe o
histórico e veja padrões nos seus próprios registros, **sem conta, sem servidor e sem enviar nada
para a internet**: tudo fica salvo apenas no aparelho.

> Ferramenta de registro pessoal. Não é um dispositivo médico, não faz diagnóstico e não indica
> tratamento. As observações descrevem apenas o que foi anotado, sempre com a quantidade de
> registros, e nunca afirmam causa.

## Funcionalidades

- **Registro rápido**: botão central "Registrar" → toque na intensidade (0–10) → Salvar crise.
  Início "agora" e "ainda estou com dor" já vêm marcados.
- **Crise em andamento**: o Início mostra há quanto tempo a dor começou e o botão **A dor passou**.
- **Detalhes opcionais** (recolhidos): onde dói, tipo de dor, alimentação (categorias e descrição),
  café e outras fontes de cafeína, sono, água, estresse, atividade física, telas, remédios
  (nome e horário) e observações.
- **Histórico**: calendário mensal colorido pela maior intensidade do dia, filtros por período e
  intensidade, detalhes, edição e exclusão com confirmação.
- **Início**: estado atual, faixa dos últimos 30 dias, crises em 7 e 30 dias, intensidade média.
- **Análises**: totais, média e maior intensidade, duração média, dia da semana e horário mais
  comuns, gráfico de intensidade, frequência, distribuição por dia da semana e observações
  descritivas com contagens (só a partir de 5 registros com a informação).
- **Backup**: exportar JSON e importar (juntar sem duplicar ou substituir tudo), com validação
  completa e gravação atômica.
- **App instalável e offline**: funciona sem internet depois do primeiro acesso; avisa quando há
  nova versão.
- **Tema** automático, claro ou escuro, com paleta de baixo brilho pensada para quem está com dor.

## Tecnologias

| | |
|---|---|
| Build | [Vite 8](https://vite.dev) |
| UI | [Preact 11](https://preactjs.com) + TypeScript (única dependência de execução) |
| Dados | IndexedDB (wrapper próprio, versionado) |
| Gráficos | SVG próprio (sem bibliotecas) |
| Fonte | Atkinson Hyperlegible Next, auto-hospedada |
| PWA | Web App Manifest + service worker gerado no build |
| Testes | Vitest + fake-indexeddb; Playwright com o Edge/Chrome instalado |

Arquitetura, modelo de dados e decisões: [PLAN.md](PLAN.md). Formato do backup:
[docs/BACKUP_FORMAT.md](docs/BACKUP_FORMAT.md).

## Executar localmente

Requisitos: Node.js 20 ou mais recente.

```powershell
npm install
```

```powershell
npm run dev
```

Abra o endereço mostrado (por padrão http://localhost:5173). O service worker só é ativado no
build de produção; para testar o app como ficará publicado:

```powershell
npm run build
```

```powershell
npm run preview
```

(abre em http://localhost:4173).

### Testes

```powershell
npm test
```

```powershell
npm run test:e2e
```

Suíte complementar de QA (casos de borda, fuso horário, arquivos de backup inválidos, layout e
desempenho com 2 000 registros). A parte unitária roda junto com `npm test`; a parte no navegador
precisa do preview rodando na porta 4173:

```powershell
npm run build
```

```powershell
npm run preview
```

E, em outro terminal:

```powershell
npx playwright test -c tests/qa/playwright.qa.config.ts
```

Os testes E2E usam o Microsoft Edge instalado no sistema. Para usar o Chrome, defina
`PW_CHANNEL=chrome`. Para rodar no motor do Safari (WebKit), instale-o uma vez com
`npx playwright install webkit` e rode com `PW_WEBKIT=1`. Todos os testes usam **apenas dados
sintéticos** (`tests/fixtures/synthetic.mjs`).

### Gerar o build

`npm run build` verifica os tipos e gera `dist/` com caminhos relativos, a política de segurança
de conteúdo (CSP) e o `sw.js` com a lista de arquivos para uso offline. Os ícones em
`public/icons/` são gerados por `npm run icons` (script sem dependências).

## Publicar no GitHub Pages

O app usa caminhos relativos e rotas por `#`, então funciona em
`https://<usuário>.github.io/<qualquer-nome-de-repositório>/` sem configuração extra.

> **Use um endereço só para o app.** O navegador separa os dados por origem (protocolo + domínio),
> não por pasta. Todos os projetos publicados em `https://<usuário>.github.io/…` dividem a mesma
> origem: qualquer outra página nesse endereço poderia ler o IndexedDB do app. Publique o app numa
> conta ou organização do GitHub usada só para ele (`https://<conta-do-app>.github.io/…`) ou num
> domínio próprio. Se você já publica outras páginas na sua conta, não use essa conta para o app.

1. Crie um repositório no GitHub e envie este projeto (a pasta ainda não é um repositório git):
   `git init`, `git add .`, `git commit`, `git remote add origin …`, `git push -u origin main`.
   Confira antes que nenhum backup pessoal está na pasta (o `.gitignore` já bloqueia
   `headache-tracker-backup-*.json`).
2. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. O workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) roda os testes, gera
   o build e publica a cada push na branch `main`.

Alternativa sem Actions: rode `npm run build` e publique o conteúdo de `dist/` em uma branch
`gh-pages`.

## Adicionar à Tela de Início do iPhone

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** (quadrado com seta para cima).
3. Escolha **Adicionar à Tela de Início** e confirme.
4. Abra sempre pelo ícone criado. Depois do primeiro acesso, o app funciona sem internet.

**Importante:** no iPhone, os dados usados no Safari e os do app instalado na Tela de Início são
**separados**. Escolha um dos dois (de preferência o ícone) e use sempre o mesmo. Para levar dados
de um para o outro, exporte e importe um backup.

**Por que instalar:** no Safari, quando um site fica 7 dias de uso do navegador sem ser aberto, o
WebKit pode apagar os dados que ele guardou (incluindo o IndexedDB). Um app adicionado à Tela de
Início conta os dias pelo próprio uso, o que reduz bastante esse risco. Mesmo assim, nenhum
navegador garante que os dados nunca serão apagados: **exporte um backup de tempos em tempos**.

## Backups

- **Exportar**: Ajustes → **Exportar backup**. No iPhone abre a folha de compartilhamento: escolha
  **Salvar em Arquivos**. No computador, o arquivo é baixado. O nome segue o padrão
  `headache-tracker-backup-AAAA-MM-DD.json`.
- **Importar**: Ajustes → **Importar backup** e escolha o arquivo. O app valida tudo antes e
  mostra o que vai acontecer:
  - **Juntar**: adiciona as crises novas, atualiza as que foram editadas depois e ignora as que
    já existem. Nada é apagado; importar o mesmo arquivo de novo não muda nada.
  - **Substituir**: apaga os dados atuais e usa os do arquivo (pede confirmação; dá para exportar
    os dados atuais antes).
- Arquivos inválidos, corrompidos ou de versão mais nova são recusados com uma explicação, e os
  dados atuais não são alterados. Também são recusados os arquivos com mais de 30 MB ou mais de
  20 000 crises, e os que têm datas mais de 2 dias no futuro (sinal de relógio errado). Se algo
  falhar no meio da gravação, nada muda.
- O arquivo contém dados pessoais de saúde. Guarde-o em local seguro e não o envie para quem não
  deve vê-lo. Faça backups periódicos: o app lembra depois de 30 dias.

## Privacidade e segurança

- Nenhum backend, conta, analytics, fonte externa ou CDN. O app só carrega arquivos do próprio
  endereço; os testes E2E verificam que nenhuma requisição sai da origem.
- Dados no IndexedDB do navegador. O app pede armazenamento persistente quando o navegador permite.
- CSP restritiva no build (`default-src 'none'` e só o próprio endereço liberado). Trusted Types
  ficam ativos com uma única política, `ht-sw`, que aceita apenas o endereço `./sw.js`. Sem ela,
  o Chromium bloquearia o registro do service worker e o app perderia o modo offline. Nenhuma
  política gera HTML, então inserir HTML por script continua bloqueado.
- Textos do usuário são sempre renderizados como texto, e nada vindo de um arquivo importado é
  executado. Caracteres de controle e de inversão de direção (bidi) são removidos dos textos.
- Os campos do formulário usam `autocomplete="off"`, para o navegador não guardar sugestões com
  dados de saúde.
- O workflow de publicação usa permissões mínimas por job e não grava o token no checkout. O
  Dependabot abre PRs semanais de atualização. Antes de publicar, fixe as actions por SHA completo,
  como explica o comentário no topo de `.github/workflows/deploy.yml`.
- Apagar todos os dados: Ajustes → **Apagar todos os dados** (pede para digitar "apagar").

## Limitações conhecidas

- **Dados presos ao aparelho e ao navegador.** Limpar os dados do site, remover o app da Tela de
  Início ou trocar de aparelho sem backup apaga o histórico. Não há sincronização.
- **Safari × app instalado** têm armazenamentos separados no iPhone (ver acima).
- **Limpeza automática do Safari**: sem instalar na Tela de Início, o Safari pode apagar os dados
  depois de 7 dias de uso do navegador sem abrir o app (ver acima).
- **Origem compartilhada no `github.io`**: publicar numa conta que tem outras páginas permite que
  elas leiam os dados do app. Use uma conta ou um domínio só para ele (ver "Publicar").
- **Backup sem criptografia**: o arquivo JSON é texto legível. Guarde-o como guardaria um
  documento de saúde.
- **Sem lembretes nem notificações** (exigiriam servidor ou permissões que fogem do escopo).
- A CSP é aplicada via `<meta>`; o GitHub Pages não permite cabeçalhos próprios, então
  `frame-ancestors` não está disponível. Para compensar, o app se recusa a abrir dentro de um
  iframe de outra página e nem chega a abrir o banco de dados.
- **Limites do backup**: até 20 000 crises e 30 MB por arquivo. A exportação avisa se o arquivo
  passar do limite de importação.
- **"Apagar todos os dados"** apaga os registros, os ajustes e as preferências locais, mas o banco
  vazio continua existindo no navegador. Para removê-lo, use "Limpar dados do site" nas
  configurações do navegador.
- **Gesto da régua, barra fixa do formulário, `:has()`, `color-mix()` e Trusted Types** foram
  verificados no Edge com emulação de iPhone. No Safari ainda precisam ser conferidos no aparelho.
  Versões antigas do Safari ignoram as diretivas de Trusted Types e usam cores alternativas.
- Horários são guardados como hora local, sem fuso: um registro feito em outro fuso mantém o
  horário que estava no relógio no momento.
- Testado em Edge/Chromium com emulação de iPhone; o comportamento no Safari real do iPhone
  (instalação, folha de compartilhamento, armazenamento) deve ser conferido no aparelho.
