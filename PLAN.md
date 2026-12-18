# PLAN.md — Headache Tracker

> Documento vivo. Atualizado a cada etapa concluída. Última atualização: 2026-12-18.

## 1. Objetivo

Aplicativo web estático (PWA) para registrar e acompanhar episódios de dor de cabeça, pensado
primeiro para iPhone (Safari → "Adicionar à Tela de Início"), hospedado no GitHub Pages, sem
backend, sem login e com todos os dados guardados **apenas no aparelho do usuário**.

O app é uma ferramenta de registro pessoal. Não faz diagnóstico, não sugere tratamento e não
afirma causalidade entre fatores e crises.

## 2. Escopo

**Dentro do escopo**

- Registro rápido de crise (3 toques no caminho mínimo) com detalhes opcionais.
- Crise "em andamento": registrar o início agora e marcar o fim depois.
- Histórico com calendário de frequência, filtros, detalhes, edição e exclusão.
- Início (resumo) e Análises (gráficos e observações descritivas com contagens).
- Backup: exportar e importar JSON (substituir ou mesclar), com validação e atomicidade.
- PWA: manifest, ícones iOS, service worker, offline, aviso de nova versão.
- Tema claro/escuro (automático pelo sistema ou escolhido).

**Fora do escopo** (decisão consciente)

- Contas, sincronização na nuvem, notificações push, lembretes agendados.
- Qualquer conteúdo médico, recomendações ou "gatilhos" apresentados como causa.
- Internacionalização (app em pt-BR; código preparado com rótulos centralizados).

## 3. Avaliação de experiência (antes de definir a arquitetura)

A pessoa que usa o app frequentemente **está com dor** — talvez com sensibilidade à luz, à
noite, com o celular em uma mão. Isso orienta todas as decisões:

| Pergunta | Decisão |
|---|---|
| Qual o caminho mais curto para registrar? | Botão central "Registrar" → tocar na intensidade → "Salvar". Início = "agora" e "ainda com dor" já vêm preenchidos. |
| Como registrar o fim da dor sem reabrir o formulário? | Crise em andamento aparece no Início com o botão **"A dor passou"** (1 toque grava o término). |
| 5 abas fazem sentido? | Sim: Início, Histórico, **Registrar** (central, destacado), Análises, Ajustes. Avaliei 4 abas com engrenagem no topo, mas a barra simétrica com ação central é o padrão mais reconhecível no iPhone e mantém o botão de registro no alcance do polegar em qualquer tela. |
| Formulário longo? | Não. Campos essenciais visíveis; alimentação, cafeína, sono/rotina, medicamentos e observações ficam em seções recolhidas ("Mais detalhes"). Nada é obrigatório além do início e da intensidade. |
| Tela muito clara durante uma crise? | Paleta de baixo brilho ("quarto escuro"), sem branco puro, tema escuro como desenho principal. |

## 4. Funcionalidades

### 4.1 Registro de episódio
- Data e hora de início (atalhos: Agora, Há 30 min, Há 1 h, Há 2 h, Outro horário).
- Ainda com dor / já passou (+ data e hora de término).
- Intensidade 0–10 (régua tocável/arrastável, acessível como `slider`).
- Localização (múltipla): frontal, temporal direita, temporal esquerda, atrás dos olhos, topo,
  nuca, difusa, outra (+ texto).
- Tipo (múltiplo): pressão, pulsante, pontada, aperto, outra (+ texto).
- Alimentação: comeu antes? horário aproximado da última refeição, descrição livre, categorias.
- Café e cafeína: tomou café? quantidade (xícaras), horário, outras fontes (energético, chá,
  refrigerante, outra).
- Outros fatores: qualidade do sono, horas dormidas, água, estresse, atividade física, tempo
  prolongado em telas.
- Medicamentos: tomou? lista de nome + horário.
- Observações (texto livre).

### 4.2 Histórico
- Calendário mensal com dias marcados pela maior intensidade do dia (identifica períodos
  com mais crises); tocar em um dia filtra a lista.
- Lista cronológica (mais recente primeiro) agrupada por mês: data, horário, duração,
  intensidade (cor + número — a cor nunca é a única pista).
- Filtros: período (7 d, 30 d, 90 d, 12 meses, tudo, personalizado) e intensidade
  (leve 1–3, moderada 4–6, forte 7–10, sem dor 0).
- Detalhes, edição e exclusão (sempre com confirmação).

### 4.3 Início (dashboard enxuto)
- Estado atual: crise em andamento (com "A dor passou") ou "dias sem registro".
- Números do período: últimos 7 dias, últimos 30 dias, total, média de intensidade.
- Uma única faixa visual dos últimos 30 dias (frequência + intensidade).
- Atalho para a última crise e lembrete discreto de backup.

### 4.4 Análises
- Seletor de período (30 d, 90 d, 12 meses, tudo).
- Total, média e maior intensidade, duração média (somente com ≥ 2 crises com término),
  dia da semana com mais registros, faixa do dia mais comum.
- Gráfico de intensidade ao longo do tempo; gráfico de frequência (por dia/semana/mês);
  distribuição por dia da semana.
- **Observações nos seus registros**: frases descritivas sempre com a contagem que as
  sustenta ("Em 6 de 10 crises com essa informação, houve consumo de café."). Nenhuma
  observação com menos de 5 registros informativos; comparações de intensidade só com ≥ 3
  registros em cada grupo. Aviso fixo: não indica causa nem substitui avaliação médica.

### 4.5 Ajustes
- Onde os dados ficam (explicação clara), status de armazenamento persistente, contagem.
- Exportar backup / importar backup (substituir ou mesclar).
- Tema: automático, claro, escuro.
- Como instalar no iPhone.
- Apagar todos os dados (confirmação explícita).
- Sobre: versão, aviso de que o app não é ferramenta médica.

## 5. Arquitetura e tecnologias

| Camada | Escolha | Justificativa |
|---|---|---|
| Build | **Vite 8** | Build estático rápido, `base: './'` gera caminhos relativos (funciona em qualquer subcaminho do GitHub Pages). |
| Linguagem | **TypeScript** | Tipagem do modelo de dados e da validação de backup. |
| UI | **Preact 11** (~4 KB gz) com JSX nativo do Vite | Componentes e hooks com custo mínimo; JSX escapa texto por padrão (proteção contra XSS). Sem plugin Babel: JSX compilado pelo próprio Vite via `jsxImportSource`. |
| Gráficos | **SVG próprio** (sem Chart.js) | São 4 gráficos simples; Chart.js (~70 KB gz) não se justifica. SVG respeita tema, é nítido e acessível. |
| Persistência | **IndexedDB** com wrapper próprio (~150 linhas) | Persistente, transacional (importação atômica), adequado a histórico longo. Versionamento via `onupgradeneeded`. |
| Fonte | **Atkinson Hyperlegible Next** (variável, auto-hospedada via `@fontsource-variable`) | Criada pelo Braille Institute para máxima legibilidade — útil para quem lê com dor ou visão turva. Auto-hospedada: nenhuma requisição externa. |
| Roteamento | Hash (`#/historico`) | Não exige fallback 404 no GitHub Pages e funciona em subcaminhos. |
| PWA | Manifest + service worker escrito à mão, gerado no build por plugin Vite local | Evita Workbox; controle total do cache e da atualização. |
| Testes | **Vitest** + **fake-indexeddb** (unidade/integração); **Playwright** com o Edge/Chrome instalado (E2E mobile) | Sem download de navegadores extras. WebKit opcional (`npx playwright install webkit`). |

Dependências de execução: **apenas `preact`**. Demais são de desenvolvimento.

### 5.1 Estrutura de diretórios

```
/
├─ index.html                 # shell HTML (metatags iOS, CSP injetada no build)
├─ vite.config.ts             # base relativa, plugin de SW e CSP
├─ public/
│  ├─ manifest.webmanifest
│  ├─ favicon.svg
│  └─ icons/                  # PNGs gerados por scripts/generate-icons.mjs
├─ scripts/
│  └─ generate-icons.mjs      # gera PNGs sem dependências (SDF + zlib)
├─ src/
│  ├─ main.tsx                # bootstrap: tema, armazenamento, SW, render
│  ├─ app.tsx                 # shell: roteador, barra de abas, toasts
│  ├─ domain/                 # regras puras (sem DOM, 100% testáveis)
│  │  ├─ types.ts             # modelo de dados e enums
│  │  ├─ labels.ts            # rótulos pt-BR
│  │  ├─ datetime.ts          # datas locais "YYYY-MM-DDTHH:mm"
│  │  ├─ episode.ts           # criação, normalização, duração
│  │  ├─ filters.ts           # filtros do histórico
│  │  ├─ stats.ts             # números do Início/Análises e séries dos gráficos
│  │  └─ insights.ts          # observações descritivas com contagens
│  ├─ storage/
│  │  ├─ db.ts                # abertura/upgrade do IndexedDB, helpers de transação
│  │  └─ repo.ts              # CRUD de episódios e ajustes; importação atômica
│  ├─ backup/
│  │  ├─ format.ts            # constantes do formato e versão do esquema
│  │  ├─ validate.ts          # validação estrita e sanitização
│  │  ├─ migrations.ts        # migrações de versões antigas do backup
│  │  ├─ merge.ts             # plano de mesclagem sem duplicações
│  │  └─ export.ts            # montagem do arquivo, nome e entrega (share/download)
│  ├─ pwa/
│  │  ├─ sw-template.js       # service worker (manifesto de precache injetado no build)
│  │  └─ register.ts          # registro e fluxo de atualização
│  ├─ state/
│  │  └─ store.tsx            # contexto com episódios/ajustes em memória espelhando o DB
│  ├─ ui/
│  │  ├─ router.ts
│  │  ├─ components/          # TabBar, IntensityScale, ChipGroup, Dialog, Toast, Calendar, charts
│  │  └─ screens/             # Home, History, EpisodeDetail, EpisodeForm, Analysis, Settings
│  └─ styles/                 # tokens.css, base.css, components.css, screens.css
├─ tests/
│  ├─ unit/                   # Vitest
│  ├─ fixtures/               # dados sintéticos (nenhum dado real)
│  └─ e2e/                    # Playwright
├─ docs/
│  ├─ BACKUP_FORMAT.md        # especificação do JSON de backup
│  └─ reports/                # relatórios dos agentes (UX, QA, segurança, correções)
└─ .github/workflows/deploy.yml  # build + publicação no Pages (só roda após push autorizado)
```

### 5.2 Responsabilidade dos módulos

- `domain/*`: funções puras; não acessam DOM nem armazenamento. Fonte única das regras.
- `storage/*`: única camada que fala com IndexedDB. Toda escrita é uma transação.
- `backup/*`: transforma dados ↔ arquivo; nunca escreve no banco diretamente (entrega um
  "plano" validado para `repo.applyImport`, que executa em **uma** transação).
- `state/store.tsx`: carrega tudo do banco ao iniciar, expõe ações que gravam no banco e só
  então atualizam a memória. Recarrega ao voltar para a aba (`visibilitychange`).
- `ui/*`: apresentação. Nenhum uso de `innerHTML`/`dangerouslySetInnerHTML`.
- `pwa/*`: ciclo de vida do service worker.

## 6. Modelo de dados (esquema v1)

Datas/horas são armazenadas como **hora local sem fuso** (`"YYYY-MM-DDTHH:mm"`), como num
diário de papel: o dia da semana e o horário não mudam se o usuário viajar. Horários
aproximados (refeição, café, remédio) são `"HH:mm"`.

```ts
type Location = 'frontal' | 'temporal_right' | 'temporal_left' | 'behind_eyes'
              | 'top' | 'nape' | 'diffuse' | 'other';
type PainType = 'pressure' | 'throbbing' | 'stabbing' | 'tightening' | 'other';
type FoodCategory = 'sweets' | 'dairy' | 'processed_meat' | 'fried' | 'bread_pasta'
                  | 'fruit' | 'fast_food' | 'alcohol' | 'heavy_meal' | 'light_meal' | 'other';
type CaffeineSource = 'energy_drink' | 'tea' | 'soda' | 'other';
type Level3 = 'low' | 'medium' | 'high';           // água, estresse
type SleepQuality = 'bad' | 'ok' | 'good';

interface Episode {
  id: string;                 // UUID v4
  createdAt: string;          // ISO 8601 UTC
  updatedAt: string;          // ISO 8601 UTC (usado na mesclagem)
  startAt: string;            // "YYYY-MM-DDTHH:mm" local
  endAt: string | null;       // idem; null = em andamento ou sem término informado
  ongoing: boolean;           // true => endAt === null
  intensity: number;          // inteiro 0..10
  locations: Location[];
  locationOther: string;
  painTypes: PainType[];
  painTypeOther: string;
  notes: string;
  food: { ate: boolean | null; lastMealTime: string | null; description: string;
          categories: FoodCategory[] };
  caffeine: { coffee: boolean | null; coffeeCups: number | null; coffeeTime: string | null;
              otherSources: CaffeineSource[] };
  factors: { sleepQuality: SleepQuality | null; sleepHours: number | null;
             water: Level3 | null; stress: Level3 | null;
             exercise: boolean | null; screens: boolean | null };
  medication: { taken: boolean | null; items: { name: string; time: string | null }[] };
}

interface Settings {
  theme: 'system' | 'light' | 'dark';
  lastBackupAt: string | null; // ISO
}
```

`null` significa "não informado" e é diferente de `false` ("não"). As observações só contam
registros em que a informação foi preenchida.

**IndexedDB** — banco `headache-tracker`, versão 1:
- store `episodes` (keyPath `id`), índice `startAt`.
- store `settings` (keyPath `key`), valores `{ key, value }`.
- store `meta` (keyPath `key`): `schemaVersion`.

## 7. Armazenamento, backup e migrações

- Escrita somente após validação (`normalizeEpisode`) — o banco nunca recebe dado fora do
  esquema.
- `navigator.storage.persist()` solicitado após o primeiro registro (quando suportado);
  status exibido em Ajustes.
- Falha ao abrir o IndexedDB → tela de erro explicativa; o app **não** cai para memória.
- Backup (`docs/BACKUP_FORMAT.md`):
  ```json
  { "format": "headache-tracker-backup", "schemaVersion": 1,
    "exportedAt": "2026-12-17T21:00:00.000Z",
    "app": { "name": "Headache Tracker", "version": "1.0.0" },
    "settings": { "theme": "system" },
    "episodes": [ ... ] }
  ```
  Nome: `headache-tracker-backup-AAAA-MM-DD.json`. No iPhone usa a folha de compartilhamento
  (Salvar em Arquivos); nos demais, download.
- Importação: tamanho máx. 10 MB → `JSON.parse` (nunca `eval`) → formato → versão
  (mais nova: rejeita; mais antiga: migra) → validação campo a campo com mensagens em pt-BR
  (indica o registro com problema) → prévia (quantos novos, atualizados, idênticos) →
  confirmação → **uma única transação** (`episodes` + `settings`). Qualquer falha aborta a
  transação e nada muda.
- Mesclagem: mesmo `id` → mantém o de `updatedAt` mais recente; `id` diferente mas conteúdo
  idêntico (mesmo início, término, intensidade, locais, tipos e observações) → ignorado como
  duplicado. Reimportar o mesmo arquivo não altera nada.
- Substituição: oferece exportar os dados atuais antes; exige confirmação.

## 8. PWA e iOS

- `index.html`: `viewport-fit=cover`, `apple-mobile-web-app-capable`/`mobile-web-app-capable`,
  `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-mobile-web-app-title`,
  `apple-touch-icon` 180×180 PNG, `theme-color` por esquema de cor.
- Manifest com caminhos relativos (`start_url: "./"`, `scope: "./"`), `display: standalone`,
  ícones 192/512 e maskable.
- Service worker (`./sw.js`, escopo `./`): precache de todos os arquivos do build (lista e
  versão injetadas no build); navegação servida do cache (offline); somente GET da mesma
  origem; caches antigos removidos na ativação.
- Atualização: nova versão instala em segundo plano e espera; app mostra "Nova versão
  disponível — Atualizar"; ao tocar, `SKIP_WAITING` → recarrega. `updateViaCache: 'none'` e
  `registration.update()` ao voltar ao app.
- Safe areas via `env(safe-area-inset-*)`; campos com fonte ≥ 16 px (evita zoom do iOS).
- Particularidades documentadas: no iPhone, os dados do Safari e do app na Tela de Início
  são **separados**; usar sempre pelo ícone. Dica de instalação exibida no Safari.

## 9. Segurança e privacidade

- Nenhum backend, analytics, fonte/CDN externa ou requisição a terceiros (teste E2E
  verifica que todas as requisições são da mesma origem).
- CSP via `<meta>` no build (endurecida no E5, ver D10): `default-src 'none'; script-src 'self';
  style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self';
  worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none';
  require-trusted-types-for 'script'; trusted-types ht-sw`.
- Sem `frame-ancestors` (não funciona em `<meta>`): o app se recusa a abrir dentro de iframe e
  não abre o banco nesse caso.
- Publicação recomendada numa origem dedicada (conta/organização só para o app ou domínio
  próprio): em `usuário.github.io` todas as páginas da conta dividem a origem e o IndexedDB.
- Texto do usuário só é renderizado como texto (JSX). Proibidos `innerHTML`,
  `dangerouslySetInnerHTML`, `eval`, `new Function` (teste automatizado varre `src/`).
- Importação: dados tratados como dados; chaves desconhecidas descartadas; strings com
  tamanho máximo; `__proto__`/`constructor` não são copiados (objetos reconstruídos campo a
  campo).
- `.gitignore` cobre `node_modules`, `dist`, relatórios de teste, `.env*` e
  `headache-tracker-backup-*.json`. Fixtures são sintéticas.
- Interface informa onde os dados ficam, o risco de perda sem backup e que o JSON exportado
  contém dados pessoais de saúde.

## 10. Design (frontend-design)

**Conceito: "quarto escuro com uma luminária".** O app é aberto por alguém com dor; nada deve
ofuscar. O ambiente é verde-musgo profundo e calmo; a única luz quente é a ação de registrar e
a escala de intensidade.

| Token | Escuro | Claro | Papel |
|---|---|---|---|
| `--room` | `#14261F` | `#E6EDE8` | fundo |
| `--wall` | `#1B3129` | `#F2F6F3` | superfícies (linhas agrupadas, folhas) |
| `--seam` | `#2B463B` | `#C9D8CF` | divisores |
| `--ink` | `#DCE8E0` | `#14291F` | texto (sem branco puro) |
| `--ink-soft` | `#97AFA2` | `#4B675A` | texto secundário |
| `--lamp` | `#F2B880` | `#F2B880` | ação principal, seleção, foco |
| `--lamp-ink` | `#2A1A0C` | `#2A1A0C` | texto sobre a luminária |

Escala de intensidade 0→10: verde-cinza (sem dor) → areia → âmbar → damasco → coral →
carmim → vinho, com luminosidade decrescente (ordem perceptível também sem cor; número
sempre visível).

Tipografia: Atkinson Hyperlegible Next, uma família; hierarquia por peso e tamanho
(título 28/700, seção 20/650, corpo 17/400, apoio 15/400, legenda 13/500); números tabulares.
Texto em sentence case, sem rótulos em caixa alta.

Layout: coluna única alinhada à esquerda, títulos grandes no estilo iOS, linhas agrupadas em
vez de muitos cards, barra inferior fixa com o botão central "Registrar" como a luminária.
Movimento só em resposta a ações (folha de registro sobe, confirmação de salvamento) e
desligado com `prefers-reduced-motion`.

Elemento memorável: **a régua de dor** — 11 segmentos que acendem do frio ao quente, usada no
formulário e repetida como linguagem visual no histórico e nos gráficos.

## 11. Estratégia de testes

| Nível | Ferramenta | Cobertura |
|---|---|---|
| Unidade | Vitest | datas, normalização, duração, filtros, estatísticas, observações, validação, migrações, mesclagem, nome do arquivo |
| Integração | Vitest + fake-indexeddb | CRUD, persistência entre aberturas do banco, importação substituir/mesclar, **falha no meio da transação não altera nada** |
| Varredura | Vitest | ausência de `innerHTML`/`eval`/URLs externas em `src/` |
| E2E | Playwright (Edge/Chrome do sistema, viewport iPhone) | registrar rápido e completo, crise em andamento → "A dor passou", editar, excluir com confirmação, filtros, persistência após recarregar, exportar → importar (substituir e mesclar sem duplicar), arquivo inválido rejeitado, offline após 1º carregamento, sem overflow horizontal nem texto cortado em 320/375/430 px, nenhuma requisição externa (capturada no contexto, inclusive do service worker), nenhuma violação de CSP/Trusted Types |
| QA (Agente 3 + regressão do Agente 4) | Vitest + Playwright (`tests/qa/`) | casos de borda de datas, fuso e horário de verão, arquivos de backup inválidos e gigantes, falhas de armazenamento, oráculo das estatísticas, layout em todas as telas, desempenho com 2 000 registros e regressões de cada correção |

Nenhum dado real é usado: fixtures geradas sinteticamente.

## 12. Trabalho multiagente

| Agente | Quem | Entregável | Regras |
|---|---|---|---|
| 1 — Arquitetura e implementação | Agente principal (coordenador) | Código, docs, este PLAN | Mantido no agente principal: concentra o contexto e evita retrabalho (criar outro agente aqui seria formalidade). |
| 2 — Design e usabilidade | Subagente independente | `docs/reports/UX_REPORT.md` | Somente leitura do código; avalia no navegador em viewport de iPhone. |
| 3 — QA e testes | Subagente independente | `docs/reports/QA_REPORT.md` + testes em `tests/qa/` | Não altera `src/`; bugs com passos de reprodução e severidade. |
| 5 — Segurança e privacidade | Subagente independente | `docs/reports/SECURITY_REPORT.md` | Somente leitura; auditoria de repositório, XSS, importação, rede. |
| 4 — Correção e revisão | Subagente após consolidação | `docs/reports/FIXES_REPORT.md` + testes de regressão | Recebe lista consolidada e priorizada; não remove funcionalidades para "passar" testes. |

Agentes 2, 3 e 5 rodam em paralelo e escrevem apenas nos próprios arquivos. O coordenador
consolida, resolve divergências e encaminha ao agente 4. **Nenhum agente faz commit, push ou
deploy.**

## 13. Etapas e tarefas

Dependências: E1 → E2 → E3 → E4 → E5 → E6. Dentro de E2, `domain` e `storage` antecedem
`ui`; `backup` depende de `domain` e `storage`.

### E1 — Planejamento
- [x] Analisar ambiente (pasta vazia, Node 24, npm 11, Edge e Chrome instalados, sem git)
- [x] Consultar plugin frontend-design e definir direção visual
- [x] Definir arquitetura, modelo de dados, armazenamento, PWA, testes e agentes
- [x] Criar PLAN.md

### E2 — Implementação
- [x] Scaffold (package.json, Vite, TS, .gitignore)
- [x] `domain`: tipos, rótulos, datas, episódio, filtros, estatísticas, observações
- [x] `storage`: IndexedDB versionado, repositório, importação atômica
- [x] `backup`: formato, validação, migrações, mesclagem, exportação
- [x] `state`: store com recarga ao voltar ao app
- [x] UI base: tokens, tipografia, barra de abas, roteador, toasts, diálogos
- [x] Tela Registrar/Editar (régua de dor, atalhos de horário, seções opcionais)
- [x] Tela Início (estado atual, números, faixa de 30 dias)
- [x] Tela Histórico (calendário, filtros, lista, detalhes, exclusão)
- [x] Tela Análises (gráficos SVG, observações com contagens)
- [x] Tela Ajustes (dados locais, backup, tema, instalação, apagar tudo)
- [x] PWA: manifest, ícones, service worker, aviso de atualização, CSP
- [x] Workflow do GitHub Pages (sem executar)

### E3 — Testes automatizados
- [x] Unidade e integração (Vitest) — 105 testes
- [x] E2E (Playwright) — 10 cenários
- [x] Build de produção sem erros (JS 36 KB gzip)

### E4 — Validação multiagente
- [x] Agente 2 (UX) — `docs/reports/UX_REPORT.md` (28 achados: 0 críticos, 5 altos)
- [x] Agente 3 (QA) — `docs/reports/QA_REPORT.md` (12 bugs: 1 alto) + testes em `tests/qa/`
- [x] Agente 5 (Segurança) — `docs/reports/SECURITY_REPORT.md` (0 críticos/altos, 2 médios)
- [x] Consolidação e priorização — `docs/reports/CONSOLIDATED.md`

### E5 — Correções
- [x] Agente 4 corrige P1, P2 e a maior parte da P3 — `docs/reports/FIXES_REPORT.md`
- [x] Revisão do coordenador e nova rodada completa de testes (ver §16)

### E6 — Entrega
- [x] README.md
- [x] Validar critérios de aceite
- [x] Atualizar este PLAN com resultados

## 14. Critérios de aceite

Verificados por testes automatizados (Edge com emulação de iPhone 13) e por inspeção visual no
navegador, nos temas claro e escuro. Não houve teste em iPhone físico (ver §16).

- [x] Registrar um episódio
- [x] Editar e excluir episódios
- [x] Consultar o histórico
- [x] Dashboard calculado corretamente (conferido contra um oráculo independente nos testes de QA)
- [x] Campos não essenciais opcionais
- [x] Dados persistem após fechar e reabrir
- [x] Exportação JSON funciona
- [x] Importação JSON funciona
- [x] Mesclagem evita duplicações
- [x] Arquivos inválidos rejeitados com mensagens compreensíveis
- [x] Funciona offline após o primeiro carregamento
- [x] Pode ser adicionado à Tela de Início do iPhone. Manifest, ícones, `apple-touch-icon` e
  metas conferidos por teste. A instalação em si deve ser confirmada num aparelho.
- [x] Interface otimizada para mobile
- [x] Nenhum envio de dados pessoais a serviços externos
- [x] Nenhum dado pessoal ou backup no repositório
- [x] Testes automatizados passando
- [x] QA, usabilidade e segurança concluíram avaliações
- [x] Problemas críticos e altos resolvidos

## 15. Registro de decisões

| # | Decisão | Alternativas | Motivo |
|---|---|---|---|
| D1 | Preact + TS + Vite | Vanilla TS; Svelte; React | Componentes com ~4 KB; escape de texto por padrão; manutenção simples. |
| D2 | Gráficos SVG próprios | Chart.js, uPlot | Poucos gráficos simples; evita ~70 KB e combina com o tema. |
| D3 | Wrapper próprio de IndexedDB | `idb` | Controle explícito de transações para importação atômica; zero dependências de execução extras. |
| D4 | Hora local sem fuso | ISO UTC | Diário pessoal: o dia/horário registrado não deve mudar com fuso. |
| D5 | Hash routing + `base: './'` | History API | GitHub Pages não tem rewrite; funciona em qualquer subcaminho. |
| D6 | SW manual gerado no build | vite-plugin-pwa/Workbox | Menos dependências; fluxo de atualização sob controle. |
| D7 | Intensidade obrigatória, resto opcional | Tudo opcional | É o dado central de todas as análises e custa 1 toque. |
| D8 | Ícones gerados por script sem dependências | sharp, ferramentas externas | Reprodutível e sem binários nativos. |
| D9 | Playwright com navegador do sistema | Baixar Chromium/WebKit | Sem downloads grandes; WebKit opcional documentado. |
| D10 | CSP com `default-src 'none'` e Trusted Types com uma única política `ht-sw` (só aceita `./sw.js`) | `trusted-types 'none'`; sem Trusted Types | Com `'none'`, o Chromium bloqueava o registro do service worker e o app perdia o modo offline. Nenhuma política gera HTML. |
| D11 | Fim "Não sei" (`endAt: null`, `ongoing: false`) e limite de 14 dias mantido | Gravar "agora" ou relaxar o limite | Não inventar dados. Uma crise antiga em andamento vai para a tela de encerramento em vez de gravar uma duração impossível. |
| D12 | Limites de importação de 20 000 crises e 30 MB; Histórico paginado de 60 em 60 | 50 000 crises e 10 MB sem paginação | Com 50 000 crises a interface travava cerca de 10 s, e uma exportação grande não podia ser reimportada. |
| D13 | Recusar abrir dentro de iframe | Nenhuma proteção | `frame-ancestors` não vale em `<meta>` e o GitHub Pages não envia cabeçalhos. |
| D14 | Datas validadas e calculadas por componentes (Date.UTC), sem `Date` local | `Date` local | Resultado independente do fuso e do horário de verão do aparelho. |

## 16. Problemas encontrados, correções e resultados

### Durante a implementação (E2–E3)

| Problema | Causa | Correção |
|---|---|---|
| O service worker nunca era registrado | O registro esperava `window.load`, mas o app monta depois de abrir o IndexedDB, quando o `load` já passou | Registrar na hora se `document.readyState === 'complete'` |
| Recarregar offline falhava ao buscar JS e CSS | Requisições `crossorigin` do Vite com cabeçalho `Vary` não batiam com o cache | `cache.match` com `ignoreVary` e `ignoreSearch` |
| Ids de fixtures repetidos entre sementes | Gerador sintético | Semente incluída no id (o app recusou o arquivo corretamente) |
| "Os 1 crise atuais", "Há 0min", rótulo da média sobre os pontos | Textos e layout | Ajustados |

### Validação multiagente (E4)

- **UX (Agente 2):** 28 achados, 0 críticos e 5 altos. Os altos eram: régua mudava ao rolar, números da régua quase invisíveis, Salvar longe do polegar, duração errada em registro retroativo e título de diálogo errado para leitor de tela.
- **QA (Agente 3):** 12 bugs, 1 alto (editar crise com fim desconhecido gravava "agora"). A suíte própria tinha as reproduções marcadas como falha esperada.
- **Segurança (Agente 5):** nenhum achado crítico ou alto. Os dois médios eram a origem compartilhada em `github.io` e a falta de `autocomplete="off"`. A privacidade foi validada: só requisições à própria origem, 0 violações de CSP e `npm audit` com 0 vulnerabilidades.
- **Duplicidades consolidadas:** UX-04 = QA-01; UX-05 = QA-03.

### Correções (E5)

- **Agente 4:** corrigiu os 6 itens da P1, os 30 da P2 e 11 da P3. SEC-01 e UX-16 viraram texto no app e no README. Ficaram adiados SEC-06 (criptografia do backup), SEC-09 (informativo), a fixação das actions por SHA e o teste em iPhone real.
- **Achado extra do Agente 4:** a CSP sugerida pelo Agente 5 quebrava o modo offline (D10).
- **Revisão do coordenador**, três correções:
  - Hint "Só a intensidade é obrigatória" encostava na legenda da régua: conflito de especificidade de CSS com margem negativa.
  - O valor "Dia com mais registros" era cortado na borda quando havia empate entre dois dias: faltava `min-width: 0` no item flex e o separador ficava dentro de um trecho sem quebra. O E2E de largura agora também detecta texto cortado (confirmado: o teste novo falha na versão anterior).
  - A régua não fica mais travada se o sistema perder o fim de um toque (só o dedo principal conta).

### Resultados finais

| Verificação | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `npx vitest run` | 14 arquivos, 280/280 |
| `npx playwright test` | 10/10; 0 requisições externas, 0 erros de console, CSP ou Trusted Types |
| Suíte QA Playwright (preview na 4173) | 57/57 |
| Build | JS 119 KB (≈ 40 KB gzip), CSS 29 KB (≈ 7 KB gzip), fontes 53 KB, `sw.js` 3 KB |
| Desempenho com 2 000 crises | Todas as etapas abaixo de 300 ms (Início ≈ 80 ms, Análises "Tudo" ≈ 185 ms) |
| Inspeção visual (390×844, claro e escuro) | Início, formulário, Histórico, Análises e Ajustes sem sobreposição nem corte; aviso de nova versão e atualização funcionando |

### Pendências e riscos conhecidos

- **Não testado em iPhone real (Safari/WebKit).** Conferir no aparelho:
  - instalação pela Tela de Início e folha de compartilhamento ao exportar;
  - gesto da régua durante a rolagem e barra fixa com safe area;
  - foco com VoiceOver;
  - `:has()` (Safari ≥ 15.4), `color-mix()` (≥ 16.2) e Trusted Types (≥ 26; versões anteriores ignoram).
- **Antes de publicar:**
  - Fixar as actions do workflow por SHA (instruções no próprio arquivo).
  - Publicar numa origem dedicada.
- **Contraste no tema claro:** as cores de intensidade 0–6 sobre o fundo ficam abaixo de 3:1. Isso é compensado pelo contorno nas marcas e pelo número sempre visível.
- **Nada foi versionado, enviado ou publicado:** a pasta não é um repositório git.
