# Relatório de segurança e privacidade — Headache Tracker

> Agente 5 (Segurança e privacidade). Auditoria independente feita em 2026-12-17 sobre o código-fonte,
> o build de produção em `dist/` (servido em `http://localhost:4173/`) e a configuração do
> repositório. Nenhum arquivo do projeto foi alterado além deste relatório. Todos os dados usados
> são sintéticos.

## 1. Resumo executivo

O app cumpre o requisito central: **nenhum dado pessoal sai do navegador por iniciativa do app**.
Em runtime, com monitor de rede em nível de contexto (página + service worker) e um proxy que
bloqueava e registrava qualquer destino fora do loopback, foram registradas apenas requisições `GET`
para a própria origem (arquivos estáticos), sem cookies, sem `Referer` e sem query strings. O app
funciona offline. As únicas tentativas de saída vieram do próprio Microsoft Edge e aparecem também
numa linha de base sem o app.

A superfície de XSS está bem controlada: só JSX, nenhum `innerHTML`, `href` montado a partir de
`id` validado, CSP restritiva sem `unsafe-inline`/`unsafe-eval` e **zero violações de CSP** em todos
os fluxos. Cargas de XSS em todos os campos de texto (inclusive `datalist`, observações de Análises
e importação) ficaram inertes. A importação resistiu a protótipo poluído (`__proto__`), tipos
inesperados, aninhamento profundo, campos gigantes e tentativas de ReDoS. `npm audit` não aponta
vulnerabilidades e a única dependência de execução é `preact`.

Nenhum achado é **Crítico** ou **Alto**. Os dois achados **Médios** dependem do ambiente em que o
app roda, não de falha no código de renderização ou de validação:

- **SEC-01:** no GitHub Pages, todos os sites de projeto de uma mesma conta (`<usuário>.github.io`)
  compartilham a **mesma origem**. Qualquer outra página dessa conta, ou um script de terceiros
  carregado nela, lê o IndexedDB inteiro. Isso foi demonstrado em runtime.
- **SEC-02:** os campos livres "Qual lugar?" e "Como você descreveria?" não têm
  `autocomplete="off"`. O Edge gravou os valores no histórico de preenchimento automático do perfil,
  fora do controle do app. Isso foi confirmado em runtime.

| Severidade | Quantidade | Achados |
|---|---|---|
| Crítica | 0 | — |
| Alta | 0 | — |
| Média | 2 | SEC-01, SEC-02 |
| Baixa | 5 | SEC-03, SEC-04, SEC-05, SEC-06, SEC-07 |
| Informativa | 5 | SEC-08, SEC-09, SEC-10, SEC-11, SEC-12 |

## 2. Escopo e método

**Escopo:** `src/` (domínio, validação, backup, armazenamento, PWA, UI), `index.html`,
`vite.config.ts`, `public/`, `dist/`, `.github/workflows/deploy.yml`, `.gitignore`,
`package.json`/`package-lock.json`, `tests/` e `test-results/`, `PLAN.md` §9,
`docs/BACKUP_FORMAT.md` e `README.md`.

**Ferramentas:** Node 24.19.0, npm 11.17.0, Playwright 1.66.1 com Microsoft Edge 159 do sistema,
Vitest 5.1.2. Os scripts temporários ficaram numa pasta fora do projeto. Não executei
`npm run build`, `vite preview`, `vite dev` nem `npm run test:e2e`.

**Método:**

1. **Revisão estática.** Leitura manual dos módulos sensíveis e busca por sinks perigosos
   (`innerHTML`, `eval`, `new Function`, `document.write`, `href`/`src` dinâmicos, `style`), por APIs
   de rede (`fetch`, XHR, `WebSocket`, `sendBeacon`), por `console.*`, `localStorage` e URLs externas,
   tanto em `src/` quanto no bundle de `dist/`.
2. **Repositório.** Busca por segredos, `.env`, chaves, e-mails, caminhos locais e nome de usuário
   do sistema; verificação de backups e dados de teste. Simulei o que o Git versionaria com
   `git --git-dir=<temporário> --work-tree=. ls-files --others --exclude-standard`, o que não cria
   `.git` no projeto.
3. **Dependências.** `npm audit`, `npm audit --omit=dev`, `npm ls`, análise do lockfile (hosts de
   origem, `integrity`, scripts de instalação).
4. **Fuzzing do validador.** `parseBackupText`/`planMerge` executados diretamente (Node com
   transformação de tipos) contra cerca de 50 entradas hostis.
5. **Runtime no Edge (headless), em `http://localhost:4173/`:**
   - **Monitoramento:** `context.on('request')` captura página e service worker; um proxy
     bloqueador registra qualquer destino externo; o evento `securitypolicyviolation` é capturado,
     junto com erros de console, `pageerror` e diálogos.
   - **Registro:** crise registrada com cargas XSS e envio do `<form>` por Enter. Navegação por todas
     as telas.
   - **Backup:** exportação por download e importação de backup sintético e de backup malicioso
     (modo Juntar).
   - **Arquivos hostis pela UI:** aninhamento de 100 mil níveis, `__proto__` e HTML.
   - **Armazenamento:** inspeção de localStorage, sessionStorage, IndexedDB, Cache Storage e cookies.
   - **Rede e exclusão:** modo offline, recarga online e "Apagar todos os dados".
6. **Testes complementares:**
   - Linha de base do tráfego do Edge sem o app.
   - Emulação do GitHub Pages (app em `/cephalo/` e outra página de projeto na mesma origem) com um
     servidor estático próprio que apenas lê `dist/`.
   - Enquadramento do app por outro site (iframe), com e sem particionamento de armazenamento.
   - Gravação no autopreenchimento do Edge (perfil descartável e leitura da tabela `autofill`).
   - Importação válida de 50.000 registros.
   - Viabilidade de uma CSP endurecida com Trusted Types.

## 3. Achados

### SEC-01 — Origem compartilhada no GitHub Pages expõe todos os dados a outras páginas da mesma conta

**Severidade:** Média. Passa a **Alta** se a conta já publica ou vier a publicar outros sites no
GitHub Pages.

**Descrição.** IndexedDB, localStorage, Cache Storage e service workers são isolados por **origem**
(esquema + host + porta), não por caminho. No GitHub Pages, `https://<usuário>.github.io/cephalo/`
e `https://<usuário>.github.io/<qualquer-outro-repo>/` (assim como o site de usuário
`<usuário>.github.io`) são a **mesma origem**. Qualquer JavaScript executado em outra página dessa
conta pode ler, alterar ou apagar o banco `headache-tracker`. Isso inclui demos, portfólios, forks
e, principalmente, scripts de terceiros que essas páginas carreguem (analytics, widgets, CDNs).

A CSP do app não ajuda nesse caso: ela vale só para os documentos do app. Além disso, `'self'` no
`github.io` abrange todos os repositórios da conta.

**Evidência.**
- Emulação local do GitHub Pages: app em `http://localhost:4998/cephalo/` e uma "outra página de
  projeto" em `http://localhost:4998/outro-projeto/`, fora do escopo do service worker
  (`controlledBySW: false`). Depois de importar 30 crises sintéticas no app, a outra página leu tudo
  sem qualquer interação do usuário:
  ```
  "stores": ["episodes","meta","settings"], "episodeCount": 30,
  "sample": [{"startAt":"2026-11-08T10:00","intensity":5,"meds":["Analgésico A"]}, …],
  "localStorage": {"ht-theme":"system"}, "caches": ["headache-tracker-1.0.0-c5df707d0d5e"]
  ```
- `vite.config.ts:86` e `README.md` (seção "Publicar no GitHub Pages") recomendam publicar em
  `https://<usuário>.github.io/<qualquer-nome-de-repositório>/`, sem nenhum alerta sobre isso.

**Impacto.** Vazamento completo dos dados de saúde de todos os usuários do app se qualquer outra
página da mesma conta tiver XSS, for comprometida ou incluir código de terceiros. Também permite
adulterar ou apagar os dados.

**Correção recomendada.**
1. Publicar o app numa **origem exclusiva**. As opções são:
   - um **domínio personalizado configurado no próprio repositório do app**, num subdomínio dedicado
     como `cephalo.exemplo.com`, com "Enforce HTTPS" ativo;
   - uma **conta ou organização GitHub dedicada** que não publique mais nada.

   Configurar domínio no site de usuário não resolve, porque os projetos continuam sob ele. Ao usar
   domínio próprio, remova o registro DNS se o repositório for apagado, para evitar tomada de
   subdomínio.
2. Documentar isso no README (seção de publicação) e no `PLAN.md` §9.
3. Avisar no README que mudar de endereço ou origem depois de publicado deixa os dados "para trás":
   o usuário precisa exportar e importar o backup.

---

### SEC-02 — Textos livres de saúde gravados no histórico de preenchimento automático do navegador

**Severidade:** Média. A condição é Chrome ou Edge; o Safari do iOS não mantém histórico genérico de
formulários.

**Descrição.** Os campos `#location-other` ("Qual lugar?") e `#type-other` ("Como você
descreveria?") são `<input type="text">` com `id` e sem `autocomplete="off"`, dentro de um `<form>`
que também não declara `autocomplete="off"`. Ao salvar, os navegadores Chromium entendem que houve
envio do formulário e guardam os valores no histórico de autopreenchimento do perfil.

Os demais campos não são afetados:
- **Nome do remédio:** já tem `autocomplete="off"` e não foi gravado.
- **Áreas de texto** (alimentação e observações): o Chromium não grava `<textarea>`.

**Evidência.**
- `src/ui/screens/EpisodeForm.tsx:239` (`<form … noValidate>` sem `autocomplete`), `:374`
  (`id="location-other"`) e `:398` (`id="type-other"`). Compare com `:540`, onde o campo de remédio
  tem `autocomplete="off"`.
- Runtime com perfil descartável do Edge 159. Leitura da tabela `autofill` do arquivo `Web Data`
  depois de salvar uma crise:
  - envio por Enter: `[{"name":"location-other","value":"SONDA-AUTOFILL-LOCAL","count":1}]`;
  - envio pelo botão "Salvar" da barra (`type="button"`):
    `[{"name":"location-other",…},{"name":"type-other","value":"SONDA-AUTOFILL-TIPO","count":1}]`.

**Impacto.**
- Trechos de informação de saúde ficam no perfil do navegador, fora do app.
- **Não** são removidos por "Apagar todos os dados".
- Podem aparecer como sugestão em outros sites com campos de mesmo nome.
- Com a sincronização do navegador ativa, podem ser enviados à conta Microsoft ou Google
  (comportamento de sincronização de "Autopreenchimento" do navegador; não verificado aqui, sem
  acesso externo). Isso contraria o requisito "tudo fica só no navegador".

**Correção recomendada.** Adicionar `autocomplete="off"` ao `<form>` e a cada `<input type="text">`
livre (`location-other`, `type-other` e futuros campos). Para reforçar, não usar `name` nesses
campos. Incluir na varredura estática (`tests/unit/security-scan.test.ts`) uma regra que exija
`autocomplete="off"` em `input[type=text]`.

---

### SEC-03 — Workflow de deploy: permissões amplas e cadeia de suprimentos sem fixação

**Severidade:** Baixa.

**Descrição.**
- `pages: write` e `id-token: write` são concedidas **no nível do workflow**
  (`.github/workflows/deploy.yml:11-14`). Com isso também valem no job `build`, que executa
  `npm ci` com cerca de 90 pacotes de desenvolvimento de terceiros (linha 29).
- As actions estão fixadas por tag móvel, não por SHA (`actions/checkout@v4`, `setup-node@v4`,
  `upload-pages-artifact@v3`, `deploy-pages@v4`, linhas 24, 25, 32 e 44).
- `checkout` usa o padrão `persist-credentials: true`.
- Não há Dependabot para `npm` nem para `github-actions`.
- O ponto positivo é que não há `pull_request_target`, nenhum segredo é usado e os testes rodam
  antes do build.

**Impacto.** Uma dependência ou action comprometida poderia publicar uma versão maliciosa. Por causa
do service worker, essa versão chegaria a todos os usuários instalados. A CSP viria junto com o
build malicioso, então não protegeria. O resultado seria a exfiltração dos dados do IndexedDB. A
separação de permissões reduz o risco, mas não o elimina, porque o job de build já controla o
conteúdo do artefato.

**Correção recomendada.**
1. Mover `pages: write` e `id-token: write` para o job `deploy`, deixando o topo com
   `contents: read`.
2. Fixar as actions por SHA, com comentário da versão.
3. Usar `persist-credentials: false` no checkout.
4. Avaliar `npm ci --ignore-scripts`. Hoje só `fsevents`, opcional e exclusivo de macOS, tem script
   de instalação.
5. Adicionar `.github/dependabot.yml` para `npm` e `github-actions`.
6. No GitHub, ativar 2FA, proteger a branch `main`, restringir o ambiente `github-pages` à `main`
   (vale também para `workflow_dispatch`) e ativar secret scanning e push protection.

---

### SEC-04 — Sem proteção contra enquadramento (clickjacking)

**Severidade:** Baixa.

**Descrição.** `frame-ancestors` não funciona em `<meta>`, como o próprio comentário em
`vite.config.ts:15` reconhece, e o GitHub Pages não permite enviar `X-Frame-Options` nem CSP por
cabeçalho. O app não tem nenhuma defesa via JavaScript, então pode ser carregado dentro de um iframe
de qualquer site.

**Evidência.** Página em `http://127.0.0.1:4999/` com `<iframe style="opacity:0.01">` apontando
para o app:
- com o particionamento de armazenamento do Edge ativo (padrão do navegador):
  `{"rendered":true,"countText":"0","idbEpisodeCount":0}`. O app aparece, mas o iframe vê um
  armazenamento **vazio e isolado**;
- com o particionamento desligado (flag que o Playwright aplica por padrão, simulando navegadores
  antigos): `{"rendered":true,"countText":"30","idbEpisodeCount":30}`.

**Impacto.** Nos navegadores atuais (Chrome/Edge com particionamento, Safari e Firefox), o iframe
de terceiros enxerga dados vazios, então não há vazamento. Em navegadores sem particionamento,
seria possível induzir cliques nos dados reais, por exemplo "A dor passou", editar ou excluir. As
exclusões exigem diálogo de confirmação e "apagar tudo" exige digitar "apagar". Nada é enviado ao
atacante.

**Correção recomendada.** Bloqueio por JavaScript no bundle (o CSP impede script inline): em
`src/main.tsx`, antes de abrir o IndexedDB, `if (window.top !== window.self)` → renderizar só uma
mensagem com link para abrir o app numa aba própria e não abrir o banco. Se o app migrar para um
host que aceite cabeçalhos, usar `frame-ancestors 'none'`.

---

### SEC-05 — Backup válido de 50.000 registros congela o Histórico (negação de serviço local)

**Severidade:** Baixa.

**Descrição.** O limite de importação é de 10 MB e 50.000 registros (`src/backup/format.ts:11-12`).
Registros mínimos válidos cabem nesse limite: 50.000 ocupam 6,3 MB. A tela de Histórico renderiza
todos os itens, sem paginação nem virtualização.

**Evidência (Edge desktop).** Validação e prévia: 451 ms. Gravação e recarga: 4,4 s. **`#/historico`:
10,4 s e cerca de 600 mil nós no DOM.** Início: 109 ms. Análises: 659 ms. Em iPhone o efeito tende a
ser bem pior (travamento ou recarga da aba).

**Impacto.** Um arquivo recebido de outra pessoa ("importe meu backup") ou corrompido de propósito
torna o app quase inutilizável. Os dados não são perdidos e é possível recuperar em Ajustes, com
Substituir ou "Apagar todos os dados".

**Correção recomendada.** Reduzir `MAX_EPISODES` para algo compatível com um diário pessoal (por
exemplo 10.000, o que equivale a 27 anos de registros diários). Paginar ou virtualizar o Histórico,
por exemplo renderizando meses sob demanda com "Mostrar mais".

---

### SEC-06 — Backup exportado em texto claro e com nome que revela o conteúdo

**Severidade:** Baixa. É uma decisão de produto.

**Descrição.** O JSON exportado contém todos os dados de saúde sem criptografia e se chama
`headache-tracker-backup-AAAA-MM-DD.json` (`src/backup/export.ts:38`). No iPhone, a folha de
compartilhamento oferece Arquivos/iCloud Drive, Mail, AirDrop e apps de terceiros. Em listagens de
nuvem ou pastas compartilhadas, o nome do arquivo já revela a condição de saúde.

**Evidência.** `exported-runtime.json`, gerado no teste, tem as chaves
`format, schemaVersion, exportedAt, app, description, settings, episodeCount, episodes`. Elas não
incluem identificadores do aparelho, user agent nem `lastBackupAt`, o que é positivo. Os textos
aparecem em claro. A interface já avisa que o arquivo contém dados de saúde (`Settings.tsx`, seção
Backup).

**Impacto.** Se o arquivo for parar num local inadequado (envio por e-mail, pasta compartilhada,
conta de nuvem comprometida), os dados ficam legíveis.

**Correção recomendada.**
- Opcionalmente, oferecer "Exportar com senha": Web Crypto com PBKDF2-SHA-256 (≥ 600.000 iterações)
  e AES-GCM, mantendo um formato envelope versionado em `BACKUP_FORMAT.md`. A exportação em claro
  continua disponível.
- Considerar um nome neutro, como `backup-AAAA-MM-DD.ht.json`, e ajustar o `.gitignore` de acordo
  (ver SEC-07).

---

### SEC-07 — `.gitignore` cobre só o nome padrão de backup e faltam padrões de segredos locais

**Severidade:** Baixa.

**Descrição.** O `.gitignore` bloqueia `headache-tracker-backup-*.json` e `*.backup.json`
(linhas 20–21) e `.env*` (14–15). Backups **renomeados** pelo usuário (`backup.json`,
`meus-dados.json`, `exported.json`) não são bloqueados. Também faltam `.npmrc` (pode conter
`_authToken`), `.claude/settings.local.json`, `*.har`, `playwright/.auth/` e uma pasta local de
backups. O projeto está numa pasta sincronizada pelo OneDrive, então qualquer backup real colocado
nela também vai para a nuvem.

**Evidência.** A simulação do `git add .` listou só arquivos esperados: código, docs, ícones e
`.claude/launch.json`, que é inofensivo. `dist/`, `node_modules/` e `test-results/` ficaram
ignorados. Não há segredos, e-mails, `.env`, caminhos locais nem nome de usuário em arquivos
versionáveis. Os 9 JSON em `test-results/` são sintéticos (ids `synthetic-*`, textos "Nota
sintética N", "Analgésico A") e estão ignorados.

**Impacto.** Hoje nenhum. O risco é futuro: versionar por engano um backup real num repositório que,
no plano gratuito do GitHub Pages, é **público**.

**Correção recomendada.**
- Acrescentar ao `.gitignore`: `.npmrc`, `.claude/settings.local.json`, `*.har`,
  `playwright/.auth/` e `/backups/`.
- Ignorar `*.json` na raiz com exceções explícitas (`!package.json`, `!package-lock.json`,
  `!tsconfig.json`), ou criar um hook de pré-commit que recuse arquivos contendo
  `"format": "headache-tracker-backup"` com ids não sintéticos.
- Ativar secret scanning e push protection no GitHub.

---

### SEC-08 — Limites da CSP via `<meta>` e endurecimento possível (validado)

**Severidade:** Informativa.

**Descrição.** A CSP atual (`vite.config.ts:17-29`, injetada em `dist/index.html:5`) é boa: sem
`unsafe-inline` nem `unsafe-eval`, com `object-src 'none'` e `form-action 'none'`, e não gerou
nenhuma violação. Mesmo assim:

- **O que `<meta>` não cobre:**
  - `frame-ancestors`, `sandbox` e `report-uri`/`report-to` não funcionam via `<meta>` (ver SEC-04);
  - `sw.js` não recebe CSP, porque um worker só recebe política por cabeçalho; o código é estático e
    só faz requisições à mesma origem;
  - arquivos abertos diretamente (por exemplo `favicon.svg`) não têm CSP;
  - não há `Permissions-Policy` nem `X-Content-Type-Options` próprios.
- **Folgas na política:**
  - `img-src` permite `data:` e `blob:`, mas nenhum dos dois é usado: o CSS e o JS não contêm
    `data:` e o `blob:` só aparece no link de download;
  - `base-uri 'self'` pode ser `'none'`;
  - `default-src 'self'` pode ser `'none'`, já que todas as diretivas usadas estão explícitas.
- **Trusted Types:** a política não exige Trusted Types, que seria uma defesa extra contra uma
  futura introdução acidental de `innerHTML`.

**Evidência (teste de viabilidade, sem alterar o projeto).** O `index.html` foi servido por
interceptação com:

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self';
connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none';
form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'
```

Os fluxos registrar, editar, importar, exportar e todas as telas rodaram com **0 violações**. O
Trusted Types ficou ativo: `div.innerHTML = …` foi bloqueado com "This document requires
'TrustedHTML' assignment". Os estilos de objeto do Preact usam CSSOM e são permitidos.

**Correção recomendada.** Adotar a política acima. Em navegadores sem suporte a Trusted Types, as
diretivas são ignoradas sem quebrar nada. Manter um teste que verifique a CSP **em
`dist/index.html`**, e não só em `vite.config.ts`.

---

### SEC-09 — Metadados de uso visíveis fora do app

**Severidade:** Informativa.

**Descrição.** Nenhum conteúdo de saúde sai do aparelho, mas alguns metadados de uso ficam visíveis:

- **Para o GitHub (CDN do Pages):** o hospedeiro registra IP, user agent e horário do primeiro
  acesso e das verificações de atualização do service worker. O app chama `registration.update()`
  ao voltar para a tela, no máximo a cada 30 minutos (`src/pwa/register.ts:6`), e usa
  `updateViaCache: 'none'` (linha 24). Os horários de uso podem se correlacionar com crises.
- **No histórico do navegador e na sincronização:** ficam a URL com `#/crise/<uuid>` (só o UUID,
  sem dados) e o título fixo "Headache Tracker".
- **Na Tela de Início:** o nome "Headache" revela o tipo de app a quem vê o aparelho.

**Evidência.** Com o service worker ativo, reabrir o app não toca a rede: documento, JS, CSS, fonte
e ícone vieram com `fromServiceWorker: true`. Não houve `Referer` (`""`, por causa de
`<meta name="referrer" content="no-referrer">`) nem cookies.

**Correção recomendada.** Aceitar o risco e documentar no README ou em Ajustes. Opcionalmente,
permitir um nome discreto na instalação.

---

### SEC-10 — Validação da importação: caracteres bidi/invisíveis e `updatedAt` sem limite

**Severidade:** Informativa.

**Descrição.**
1. `cleanText` remove caracteres de controle C0 e DEL (`src/domain/validation.ts:37`), mas mantém
   os de direção bidi (U+202A–U+202E, U+2066–U+2069) e os de largura zero (U+200B–U+200F). O texto
   `"‮gnp.exe"` é exibido invertido. Não há risco de execução, já que tudo é texto, mas há
   possibilidade de enganar visualmente quem importa um backup de outra pessoa.
2. `updatedAt` aceita qualquer ISO válido até o ano 9999 e com qualquer fuso. A mesclagem compara
   strings (`src/backup/merge.ts:28`):
   - um backup forjado com `updatedAt: "9999-…"` sempre vence e, se reimportado, sobrescreve edições
     locais posteriores;
   - horários com fusos diferentes (`-03:00` contra `Z`) são comparados de forma errada.
3. `parseBackupText` compara `text.length` (unidades UTF-16) com um limite em bytes. Não há impacto,
   porque `Settings.tsx:78` já verifica `file.size` antes da leitura.

**Evidência.** Fuzzing: `updatedAt ano 9999 → OK` e `notes após limpeza: "ab‮c​de<script>…"`. Os
caracteres de controle foram removidos e os bidi e de largura zero foram mantidos.

**Correção recomendada.** Remover os caracteres bidi e de largura zero em `cleanText`.
Normalizar `createdAt`/`updatedAt` para `new Date(x).toISOString()` e rejeitar datas acima de "agora
+ 1 dia".

---

### SEC-11 — Dados em repouso e exclusão

**Severidade:** Informativa.

**Descrição.**
- O IndexedDB não é criptografado pelo app. A proteção depende da criptografia e do bloqueio do
  sistema operacional e do aparelho, e não há bloqueio próprio do app (PIN ou biometria).
- "Apagar todos os dados" esvazia as stores (`src/storage/repo.ts:154-155`), mas:
  - mantém o banco vazio e as chaves `ht-theme` e `ht-install-hint-dismissed` no localStorage, que
    não são dados de saúde;
  - não afeta o autopreenchimento (SEC-02);
  - no Chromium (LevelDB), resíduos físicos podem ficar no disco até a compactação.

**Evidência.** Depois de apagar: `{"episodes":0,"settings":0,"localStorage":{"ht-theme":"system"}}`.
O Cache Storage tem só arquivos do app; nenhum corpo em cache contém dados do usuário.

**Correção recomendada.** Na ação de apagar, usar `indexedDB.deleteDatabase` e limpar as chaves
`ht-*` do localStorage. Em Ajustes, orientar que a remoção completa é feita por "Limpar dados do
site" no navegador ou removendo o app da Tela de Início.

---

### SEC-12 — Lacunas nos testes automatizados de segurança

**Severidade:** Informativa.

**Descrição.**
- O E2E monitora `page.on('request')` (`tests/e2e/app.spec.ts:18`). Requisições do **service
  worker** só aparecem em `context.on('request')`, como se viu nesta auditoria (13 requisições do SW).
- A varredura estática verifica a CSP em `vite.config.ts`, mas não no `dist/index.html` gerado, e
  não procura URLs externas no bundle.
- Não há teste para `autocomplete` (SEC-02), para o iframe (SEC-04) nem para o volume de
  importação (SEC-05).

**Correção recomendada.** Trocar o monitor por `context.on('request')`, guardando também
`request.serviceWorker()`. Acrescentar testes que leiam `dist/index.html` e `dist/assets/*.js`.
Incluir regressões para SEC-02, SEC-04 e SEC-05.

## 4. Resultado do `npm audit`

```
$ npm audit
found 0 vulnerabilities

$ npm audit --omit=dev
found 0 vulnerabilities

metadata: prod 2 | dev 91 | optional 50 | total 92
```

- **Execução:** `preact@11.3.0` é a única dependência de execução (`npm ls --omit=dev`). O peer
  opcional `preact-render-to-string` não está instalado e não é necessário.
- **Desenvolvimento:** `@fontsource-variable/atkinson-hyperlegible-next`, `@playwright/test`,
  `@types/node`, `fake-indexeddb`, `typescript`, `vite`, `vitest`. Só os arquivos `.woff2` e o CSS
  da fonte entram no build; foram auditados e não fazem nenhuma referência externa.
- **Lockfile v3:** os 92 pacotes vêm de `https://registry.npmjs.org` e todos têm `integrity`. Só
  `fsevents` (opcional, macOS) declara script de instalação. `package.json` tem `"private": true`,
  o que impede publicação acidental no npm.
- **Testes unitários:** `npx vitest run` → 8 arquivos e 105 testes aprovados.

## 5. Validação final de privacidade (runtime)

Ambiente: Edge 159 headless, viewport de iPhone, `http://localhost:4173/`, service worker ativo. Um
proxy bloqueador recusava e registrava todo destino que não fosse loopback.

**Fluxo executado:**
1. Instalação do service worker.
2. Registro de crise com XSS em todos os campos.
3. Navegação por todas as rotas, inclusive `#/crise/javascript%3Aalert(1)` e rota inexistente.
4. Exportação (download).
5. Importação de backup sintético (30 crises) e malicioso (6 crises) no modo Juntar.
6. Importação de 3 arquivos hostis.
7. Inspeção do armazenamento.
8. Modo offline.
9. Recarga online.
10. "Apagar todos os dados".

### 5.1 Requisições observadas

| Iniciador | Destino | Método | Conteúdo |
|---|---|---|---|
| Página | `http://localhost:4173` | GET (40; após a instalação, respondidas pelo cache do SW) | `/`, `assets/index-*.js`, `assets/index-*.css`, `assets/*.woff2`, `favicon.svg` |
| Service worker | `http://localhost:4173` | GET (13) | `sw.js` e o precache: `/`, `index.html`, `manifest.webmanifest`, 2 fontes, JS, CSS, `favicon.svg`, 4 ícones |
| Download | `blob:http://localhost:4173/…` | — | arquivo de backup gerado localmente (o blob é revogado em 30 s) |
| Interface do Edge | `edge://downloads-hub`, `edge://resources`, `edge://fileicon` | — | painel de downloads do próprio navegador (interno, sem rede) |
| **Edge (processo do navegador)** | `edge.microsoft.com`, `www.bing.com`, `substrate.office.com`, `mss.office.com` | CONNECT (**bloqueado**) | tráfego do próprio Edge: os mesmos hosts aparecem na **linha de base sem o app**, e nenhuma dessas requisições partiu da página ou do SW |

Outras verificações:
- **Métodos:** nenhuma requisição diferente de `GET`, sem query strings, sem cookies (`document.cookie`
  vazio) e com `Referer` vazio.
- **Offline:** o app inteiro funcionou, com todas as respostas servidas pelo cache do service worker.
- **Erros:** 0 violações de CSP, 0 erros de página ou console e nenhum `alert`/`confirm` disparado.
  `window.__xss` permaneceu indefinido e 0 elementos foram injetados em todas as telas, inclusive no
  `datalist` de remédios e na observação "O medicamento mais registrado foi "<img src=x …>"", que
  apareceram como texto.
- **Importações hostis:**
  - aninhamento de 100 mil níveis → "não é um backup";
  - HTML → "não é um JSON válido";
  - `__proto__` no topo e no registro → importado sem copiar a chave e sem poluir `Object.prototype`.
- **Onde os dados ficaram:**
  - IndexedDB `headache-tracker` (v1);
  - localStorage, apenas `ht-theme`;
  - sessionStorage vazio;
  - Cache Storage com 12 arquivos do app, nenhum com dado do usuário;
  - título sempre "Headache Tracker";
  - hash com apenas o UUID do registro.

### 5.2 Conclusão

**Não foi observado nenhum envio de dados pessoais ou de saúde a terceiros, nem à própria origem.**
O app só busca os próprios arquivos estáticos (GET) e funciona sem rede. Em produção, o único
servidor contatado será o do GitHub Pages, para esses mesmos arquivos e para as verificações de
atualização do `sw.js`, o que expõe apenas metadados de acesso (SEC-09).

Duas ressalvas de ambiente, que não são envio feito pelo app:
- **SEC-01:** a origem compartilhada no `github.io` deixa os dados legíveis por outras páginas da
  mesma conta.
- **SEC-02:** dois campos livres vão para o autopreenchimento do navegador, que pode sincronizá-lo
  com a nuvem do fornecedor.

## 6. Controles que já estão corretos

- **Sem backend ou terceiros:** nenhuma chamada de rede no código do app (`fetch`, XHR,
  `WebSocket`, `sendBeacon` ausentes em `src/`) e nenhuma URL externa no bundle (só namespaces
  `w3.org`). A fonte é auto-hospedada. Não há analytics, logs (`console.*` ausente) nem relatório
  de erros.
- **XSS:** renderização só por JSX. Não há `innerHTML`, `dangerouslySetInnerHTML`, `eval` nem
  `new Function` (os únicos `innerHTML`/`cssText` do bundle são caminhos internos e não usados do
  Preact). Os `href` são `#` + `encodeURIComponent(id)` com `id` restrito a `[A-Za-z0-9_-]{1,64}`.
  Não há links externos nem `target="_blank"`. `<meta name="referrer" content="no-referrer">`.
- **CSP:** sem `unsafe-inline`/`unsafe-eval`, com `object-src 'none'` e `form-action 'none'`; a
  submissão do `<form>` é tratada com `preventDefault` sem violar a política. Sourcemaps estão
  desligados em produção (`vite.config.ts:96`).
- **Importação robusta:**
  - **Ordem das verificações:** `file.size` é checado antes da leitura, depois vêm `JSON.parse`
    (BOM tratado), formato e versão.
  - **Validação campo a campo** com objetos novos. Chaves desconhecidas e `__proto__` são
    descartados, há limites de texto e lista, e `Map`/`Set` são usados para chaves vindas do
    usuário.
  - **Tudo ou nada:** a prévia aparece antes de gravar e a gravação usa **uma** transação. Mensagens
    de erro citam só registro e campo, nunca o conteúdo do arquivo. Expressões regulares ancoradas
    e com limite de tamanho não apresentaram ReDoS (strings de 100 mil a 2 milhões de caracteres
    processadas em menos de 15 ms).
- **Defesa em profundidade:** dados lidos do IndexedDB são revalidados (`repo.loadEpisodes`); um
  registro inválido é preservado, mas não exibido.
- **Service worker:**
  - só intercepta `GET` da mesma origem e dentro do escopo (`sw-template.js:49-52`);
  - não guarda respostas em tempo de execução (só precache) e o cache verificado não contém dado do
    usuário;
  - remove caches antigos pelo prefixo próprio;
  - atualização com consentimento ("Atualizar"), `updateViaCache: 'none'` e `cache: 'reload'` no
    precache;
  - escopo correto em subcaminho (`/cephalo/`).
- **Backup:** o arquivo não inclui identificadores do aparelho. O blob é revogado e a folha de
  compartilhamento recebe só o nome do arquivo. A interface explica onde os dados ficam, o risco de
  perda e que o backup contém dados de saúde.
- **Repositório:**
  - nenhum segredo, `.env`, chave, e-mail, caminho local ou nome de usuário em arquivos versionáveis;
  - dados de teste 100% sintéticos (gerador com semente fixa);
  - `dist/`, `node_modules/` e `test-results/` ignorados;
  - `package.json` com `"private": true`.
- **Workflow:** sem `pull_request_target` e sem segredos, com `contents: read` e testes antes do
  build.
- **Dependências:** apenas `preact` em execução, 0 vulnerabilidades, lockfile íntegro vindo só do
  registro oficial.

## 7. Priorização sugerida para o Agente 4

1. **SEC-02:** `autocomplete="off"`, uma correção trivial a fazer antes do deploy.
2. **SEC-01:** decisão de hospedagem (origem dedicada) e documentação no README e no PLAN.
3. **SEC-03:** permissões por job, `persist-credentials: false`, Dependabot e actions fixadas por
   SHA.
4. **SEC-08:** CSP endurecida com Trusted Types (validada sem violações).
5. **SEC-04, SEC-05 e SEC-07:** bloqueio de iframe, limite e paginação da importação, e
   `.gitignore`.
6. Os demais itens (SEC-06, SEC-09, SEC-10, SEC-11, SEC-12) conforme a disponibilidade.

## 8. Limitações

- Não houve teste em WebKit/Safari real (o WebKit do Playwright não está instalado). O
  comportamento de autopreenchimento e de particionamento no iOS foi avaliado pela documentação
  conhecida dos navegadores.
- A sincronização do autopreenchimento com contas Microsoft ou Google não foi testada, pois exigiria
  acesso externo.
- Os cabeçalhos reais do GitHub Pages não foram consultados, porque não houve acesso externo além
  do `npm audit`.
