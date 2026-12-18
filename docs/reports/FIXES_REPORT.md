# Relatório de correções (Agente 4)

Base: `docs/reports/CONSOLIDATED.md`. Data: 18/12/2026. Ambiente: Windows 11, Edge do sistema com
emulação de iPhone 13 (Playwright), Vitest com `fake-indexeddb`. O projeto não é um repositório git;
nada foi publicado, versionado ou enviado para fora da máquina.

## 1. Resumo

| | Quantidade | Itens |
|---|---|---|
| Corrigidos — Prioridade 1 | 6 | QA-01/UX-04, UX-01, UX-02, UX-03, UX-05/QA-03, QA-02 |
| Corrigidos — Prioridade 2 | 30 | UX-06, UX-07, UX-08, UX-09, UX-15, UX-26, UX-10, UX-11, UX-12, UX-13, UX-14, UX-16 (texto no app), SEC-02, SEC-03, SEC-04, SEC-05, SEC-07, SEC-08, SEC-10, SEC-11, SEC-12, QA-04, QA-05, QA-06, QA-07, QA-08, QA-09, QA-10, QA-11, QA-12 |
| Documentados no app (texto) | 1 | SEC-01 (frase em Ajustes). README e PLAN ficam com o coordenador |
| Corrigidos — Prioridade 3 | 11 | UX-17, UX-18, UX-19, UX-20, UX-21, UX-22, UX-23, UX-24, UX-25, UX-27, UX-28 |
| Adiados (sem mudança) | 4 | SEC-06, SEC-09, fixação das actions por SHA (parte de SEC-03), teste em iPhone real |

Contagem da P2: os cinco ids de contraste (UX-07/08/09/15/26) contam separadamente. QA-09 inclui os
três sintomas (atalho, horários inexistentes e validade dependente do fuso).

Correção extra, fora da lista: a CSP validada para o SEC-08 (`trusted-types 'none'`) bloqueava
`navigator.serviceWorker.register` ("This document requires 'TrustedScriptURL' assignment"). O app
perdia o modo offline sem mostrar erro na tela, e o E2E pegou isso pelo console. A política passou a
permitir uma única política de Trusted Types, `ht-sw`, que só aceita o endereço `./sw.js`
(`src/pwa/register.ts`). Continua sem nenhuma política para HTML. Detalhes no item SEC-08.

Os 8 `it.fails` do Vitest e os 9 `test.fail` do Playwright do QA viraram testes normais e passam.
Nenhum limite de validação foi afrouxado. Os limites de tamanho e de quantidade mudaram por decisão
da lista (SEC-05: 50 000 → 20 000 registros; QA-05: 10 MB → 30 MB).

## 2. Itens

Legenda do status: **Corrigido**, **Documentado** (texto) ou **Adiado**.

### Prioridade 1

| Id | Status | O que mudou | Arquivos | Teste que cobre |
|---|---|---|---|---|
| QA-01 / UX-04 | Corrigido | A data do término acompanha a data do início até a pessoa editá-la. Se a hora do término for menor que a do início, o término cai no dia seguinte. Novo modo "Não sei" (`endAt: null`, `ongoing: false`) ao lado de "Passou agora" e "Outro horário". Registro sem término abre em "Não sei" e continua assim ao salvar; registro com término abre em "Outro horário" com as datas gravadas. Prévia "Duração: …" (com aviso acima de 24 h) ou "O término fica como não informado.". A lógica do rascunho saiu do componente para `episodeDraft.ts`, que é testável. | `src/ui/episodeDraft.ts` (novo), `src/ui/screens/EpisodeForm.tsx` | `tests/unit/fixes-regression.test.ts` (QA-01, 7 casos); `tests/qa/crud-dates.spec.ts` (QA-01 e QA-01b, antes `test.fail`); `tests/qa/fixes-regression.spec.ts` (QA-01: "Não sei", data acompanhando o início, virada de dia, editar sem inventar término) |
| UX-01 | Corrigido | No toque, o valor só muda com um toque curto (≤ 10 px e ≤ 1 s) ou com um arrasto em que \|dx\| > \|dy\| depois de 10 px. O arrasto mostra prévia e grava ao soltar. `pointercancel` descarta a prévia. Mouse e caneta continuam imediatos e o teclado não mudou. | `src/ui/components/scaleGesture.ts` (novo), `src/ui/components/IntensityScale.tsx` | Unit: `fixes-regression.test.ts` (UX-01, 3 casos). E2E com toque real via CDP: `tests/qa/fixes-regression.spec.ts` ("rolar na vertical sobre a régua não escolhe…") |
| UX-02 | Corrigido | Os números 0–10 saíram de dentro dos segmentos e ficam numa linha própria abaixo da trilha, em `--ink-soft` (6,76:1 escuro, 5,21:1 claro). Segmentos apagados deixaram de usar `opacity`: usam `color-mix(--ic 30%, --room)` com contorno `--edge` (≥ 3:1). | `src/ui/components/IntensityScale.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-02: números fora dos segmentos e abaixo deles); teste de contraste E2E |
| UX-03 | Corrigido | Barra fixa inferior com "Salvar crise" no formulário, com fundo translúcido, borda superior e `env(safe-area-inset-bottom)`. O "Salvar" do topo continua. O aviso (toast) sobe acima da barra e o `scroll-padding` evita que campos focados fiquem atrás dela. | `src/styles/screens.css`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-03: botão inteiro visível no topo, no meio e no fim da página) |
| UX-05 / QA-03 | Corrigido | Id do título do diálogo gerado com `useId()`. | `src/ui/components/Dialog.tsx` | `tests/qa/backup-storage.spec.ts` (QA-03, antes `test.fail`, agora também confere ids únicos); o teste de "apagar todos os dados" passou a localizar o diálogo pelo nome acessível |
| QA-02 | Corrigido | O limite de 14 dias **continua**. "A dor passou" numa crise com mais de 14 dias não tenta gravar "agora": leva a `#/crise/:id/encerrar`, que abre a edição com "Já passou" e "Não sei" marcados e uma nota explicando o que fazer. Início e Detalhe mostram uma nota curta no cartão. O aviso de outra crise em andamento no formulário (UX-13) segue a mesma regra. Se a loja receber o pedido mesmo assim, lança `EndTooLateError` com a mensagem "Esta crise começou há mais de 14 dias. Toque em Editar para informar quando a dor passou.". Os erros de salvar passam por `saveErrorMessage`, sem nomes internos de campos. | `src/domain/episode.ts`, `src/state/store.tsx`, `src/ui/router.ts`, `src/app.tsx`, `src/ui/errors.ts` (novo), `src/ui/screens/Home.tsx`, `src/ui/screens/EpisodeDetail.tsx`, `src/ui/screens/EpisodeForm.tsx` | `tests/qa/qa-storage-failures.test.ts` (QA-02, antes `it.fails`, reescrito, ver seção 5); `fixes-regression.test.ts` (QA-02); `crud-dates.spec.ts` (QA-02, antes `test.fail`, adaptado); `fixes-regression.spec.ts` (QA-02 a partir do Detalhe) |

### Prioridade 2

| Id | Status | O que mudou | Arquivos | Teste que cobre |
|---|---|---|---|---|
| UX-06 | Corrigido | Rótulo visível "Registrar" com `aria-label="Registrar crise"`. Rótulos das abas sem quebra (`white-space: nowrap`) e alinhados pela base. Textos que mandavam tocar em "Registrar crise" foram ajustados. | `src/ui/components/TabBar.tsx`, `src/styles/base.css`, `src/ui/screens/Home.tsx`, `src/ui/screens/History.tsx` | `fixes-regression.spec.ts` (UX-06: nome acessível, texto visível e as cinco abas com a mesma altura) |
| UX-07 | Corrigido | `--ink-faint`: escuro `#849c8f`, claro `#53695e`. | `src/styles/tokens.css` | `fixes-regression.spec.ts` (contraste medido no app, dois temas) |
| UX-08 | Corrigido | Novo token `--action-ink` para Salvar e Editar no topo (escuro `#f2b880`, claro `#8a4a12`). As regras específicas do tema claro foram removidas. | `src/styles/tokens.css`, `src/styles/components.css` | Idem |
| UX-09 | Corrigido | Escuro: 8 e 9 com número escuro, `--i9: #d6606a`, `--i10: #be427c` com número claro. Claro: `--i7: #d45f43` com número escuro e 8–9 com número claro. | `src/styles/tokens.css` | Idem (número do badge de 0 a 10, nos dois temas) |
| UX-15 | Corrigido | Tema claro: dias com crise na faixa de 30 dias ganham contorno `--mark-edge` de 1,5 px, e no calendário um contorno interno. O chip selecionado ganha borda `--action-ink`. No escuro, `--mark-edge` é transparente porque as cores já passam de 3:1. | `src/styles/tokens.css`, `src/styles/components.css` | Idem; valores na seção 4 |
| UX-26 | Corrigido | Novo token `--edge` para limites de chips, campos, stepper e pílulas (escuro `#608072`, claro `#6c8579`). `--seam` ficou só para divisores. | `src/styles/tokens.css`, `src/styles/components.css` | Idem |
| UX-10 | Corrigido | `outline-offset: -3px` no foco dentro de `.group` e em `.disclosure-btn`. O anel fica dentro do elemento e não é cortado. | `src/styles/components.css` | Sem teste automático (exige comparação visual); conferido por leitura do CSS |
| UX-11 | Corrigido | Legenda abaixo do calendário com amostras de cor: "Cor do dia = intensidade máxima registrada nele. O número é o dia do mês.". O rótulo acessível de cada dia inclui "intensidade máxima N (leve/moderada/forte/…)". | `src/ui/components/Calendar.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-11/UX-12) |
| UX-12 | Corrigido | Ao escolher um dia, a tela rola até a linha de resultado (`scroll-margin-top`), com `behavior` conforme `prefers-reduced-motion`. | `src/ui/screens/History.tsx`, `src/ui/platform.ts`, `src/styles/screens.css` | `fixes-regression.spec.ts` (resultado fora da tela antes do toque e visível depois) |
| UX-13 | Corrigido | No formulário de nova crise, aviso quando já há crise em andamento (início e intensidade da mais recente) com o botão "A dor passou". O registro continua permitido. | `src/ui/screens/EpisodeForm.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-13: aviso, encerrar a outra e o aviso sumir) |
| UX-14 | Corrigido | A seleção do gráfico não é mais limpa no blur. Esc limpa pelo teclado e o mouse limpa ao sair da área. O botão passou a se chamar "Ver crise" e tem 44 px de altura. | `src/ui/components/charts.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-14: teclado com Shift+Tab e Enter; toque com `tap`; altura ≥ 44 px) |
| UX-16 | Corrigido (texto no app) | Ajustes explica que, fora do app instalado, o Safari pode apagar dados de sites que ficam cerca de 7 dias sem ser abertos, e que instalar e fazer backup reduzem o risco, sem garantia. No Safari (iPhone fora do app instalado), aparece uma nota pedindo para instalar e levar os dados com exportar/importar. A dica de instalação diz o mesmo. **O README fica com o coordenador.** | `src/ui/screens/Settings.tsx`, `src/ui/components/InstallHint.tsx` | `fixes-regression.spec.ts` (SEC-01/UX-16) |
| SEC-01 | Documentado (app) | Frase em Ajustes → Sobre: o app deve ser publicado num endereço só dele (domínio próprio ou conta dedicada), porque outras páginas no mesmo endereço conseguiriam ler os registros. **README e PLAN ficam com o coordenador.** | `src/ui/screens/Settings.tsx` | `fixes-regression.spec.ts` (SEC-01/UX-16) |
| SEC-02 | Corrigido | `autocomplete="off"` no `<form>` e nos campos de texto livre (outro local, outro tipo, descrição da comida, observações). Os campos de nome de remédio já tinham. | `src/ui/screens/EpisodeForm.tsx` | `tests/unit/security-scan.test.ts` (varre os `.tsx`: formulários e inputs de texto/textarea/número exigem o atributo); `fixes-regression.spec.ts` (SEC-02, no navegador) |
| SEC-03 | Corrigido (SHA adiado) | Permissões por job: o workflow só tem `contents: read`; o build tem `contents: read`; o deploy tem `pages: write` e `id-token: write`. `persist-credentials: false` no checkout. Novo `.github/dependabot.yml` (npm e github-actions, semanal). Um comentário no workflow explica como fixar as actions por SHA; nenhum SHA foi inventado. | `.github/workflows/deploy.yml`, `.github/dependabot.yml` (novo) | Sem teste automático (CI não roda localmente); revisado por leitura |
| SEC-04 | Corrigido | Se `window.top !== window.self` (ou se o acesso der erro), o app mostra "Abra o app numa aba própria" com um link que abre em nova aba, **antes** de abrir o IndexedDB. Fica registrado em `vite.config.ts` que `frame-ancestors` não funciona via `<meta>`. | `src/main.tsx`, `vite.config.ts` | `security-scan.test.ts` (a verificação de iframe vem antes de `Repository.open`); `fixes-regression.spec.ts` (SEC-04: iframe real, sem banco criado) |
| SEC-05 | Corrigido | `MAX_EPISODES` = 20 000. O Histórico mostra 60 crises por vez, com "Mostrando X de Y crises." e "Mostrar mais N". A paginação volta a 60 quando o filtro muda. A contagem e o calendário continuam usando a lista inteira. | `src/backup/format.ts`, `src/ui/screens/History.tsx`, `src/styles/screens.css` | `qa-backup-files.test.ts` (20 001 recusado, 20 000 aceito); `security-scan.test.ts` (`MAX_EPISODES ≤ 20000`); `fixes-regression.spec.ts` (SEC-05); `stats-filters.spec.ts` e o teste de desempenho com 2 000 registros (ajustados, ver seção 5) |
| SEC-07 | Corrigido | Linhas acrescentadas ao `.gitignore`: `.npmrc`, `.claude/settings.local.json`, `*.har`, `backups/`. Nenhuma configuração do Claude ou da IDE foi alterada. | `.gitignore` | `security-scan.test.ts` (padrões obrigatórios do `.gitignore`) |
| SEC-08 | Corrigido | CSP: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types ht-sw`. A única diferença em relação à versão validada é `trusted-types ht-sw` no lugar de `'none'`: sem uma política, o Chromium bloqueia `serviceWorker.register` e o app perde o modo offline. A política `ht-sw` só aceita `./sw.js` e é criada uma vez. Não há `createHTML`, então `innerHTML` continua bloqueado. | `vite.config.ts`, `src/pwa/register.ts` | `security-scan.test.ts` (diretivas na configuração e em `dist/index.html`; `createPolicy` só em `register.ts`; sem `allow-duplicates` nem `*`); `fixes-regression.test.ts` (SEC-08: a política recusa outros endereços); E2E com 0 violações de CSP e de Trusted Types e o teste offline passando |
| SEC-10 | Corrigido | `cleanText` também remove U+202A–202E e U+2066–2069. Timestamps só valem com data real, ano entre 1900 e 2200, hora ≤ 23, minuto e segundo ≤ 59 e fuso ≤ ±23:59. | `src/domain/validation.ts`, `src/domain/datetime.ts` | `fixes-regression.test.ts` (SEC-10, 3 casos); `qa-dates-validation.test.ts` |
| SEC-11 | Corrigido | Apagar tudo também remove as chaves `ht-*` do localStorage (`clearLocalPreferences`), depois de voltar o tema para automático. O banco vazio continua existindo: é aceitável pela lista, e a nota de Ajustes explica como remover tudo pelo navegador ("Limpar dados do site"). | `src/ui/platform.ts`, `src/ui/screens/Settings.tsx` | `fixes-regression.test.ts` (SEC-11); `fixes-regression.spec.ts` (SEC-11, no navegador) |
| SEC-12 | Corrigido | Os E2E capturam requisições no **contexto** (`context.on('request')`), o que inclui as do service worker, marcadas como `[service worker]`. O scan de segurança lê `dist/` quando ele existe: CSP no `<meta>`, nenhum host externo no bundle (os namespaces XML do w3.org usados pelo Preact estão numa lista permitida) e nenhuma API de rede ou de injeção no JS do app. | `tests/e2e/app.spec.ts`, `tests/qa/e2e-helpers.ts`, `tests/unit/security-scan.test.ts` | Os próprios testes |
| QA-04 | Corrigido | A importação recusa `startAt` ou `endAt` mais de 2 dias à frente do relógio do aparelho, com a mensagem `Registro N: o campo "startAt" está no futuro (valor). Confira a data e o relógio do aparelho.`. | `src/backup/validate.ts`, `src/backup/format.ts` | `qa-backup-files.test.ts` (QA-04, 3 casos); `crud-dates.spec.ts` (QA-04, antes `test.fail`, agora confere a mensagem) |
| QA-05 | Corrigido | Limite de importação: 30 MB (`MAX_BACKUP_MB`). Ao exportar, se o arquivo passar do limite, Ajustes mostra um aviso. As mensagens citam o limite real. | `src/backup/format.ts`, `src/backup/validate.ts`, `src/backup/export.ts`, `src/ui/screens/Settings.tsx` | `qa-backup-files.test.ts` (QA-05, antes `it.fails`, e `exceedsImportLimit`); `backup-storage.spec.ts` (arquivo de 31 MB recusado com a mensagem nova) |
| QA-06 | Corrigido | "seráão" corrigido; singular "1 já existente será ignorada", plural "N já existentes serão ignoradas". | `src/ui/screens/Settings.tsx` | `backup-storage.spec.ts` (QA-06, antes `test.fail`, agora com singular e plural) |
| QA-07 | Corrigido | A série de frequência é montada **de trás para frente** a partir do período atual, então os períodos recentes nunca somem. Com mais de 120 meses, a granularidade passa a "ano". O limite de 400 barras continua. | `src/domain/stats.ts`, `src/ui/components/charts.tsx` | `qa-stats-oracle.test.ts` (QA-07, antes `it.fails`; testes 1900–2200 e 120 meses) |
| QA-08 | Corrigido | A mesclagem compara `updatedAt` com `Date.parse` (instante), não como texto. | `src/backup/merge.ts` | `qa-backup-files.test.ts` (QA-08, antes `it.fails`) |
| QA-09 | Corrigido | Durações, `addMinutes`, `addDays`, diferença de dias, dia da semana e validação passaram a usar aritmética de componentes (`Date.UTC`), sem `Date` local. Os atalhos "Há X min" usam o instante real (`minutesAgoLocal`): às 03:10 do início do horário de verão em Nova York, "Há 1 hora" dá 01:10. Um registro válido no Brasil também é válido em Nova York. | `src/domain/datetime.ts`, `src/ui/episodeDraft.ts`, `src/ui/components/charts.tsx`, `src/ui/components/Calendar.tsx`, `src/ui/screens/History.tsx` | `qa-timezone-dst.test.ts` (QA-09, antes `it.fails`, mais um bloco de regressão em 6 fusos); `crud-dates.spec.ts` (QA-09 em `America/New_York`, antes `test.fail`); `fixes-regression.test.ts` (complementos) |
| QA-10 | Corrigido | `isValidIsoTimestamp` valida os componentes (31/02, 24:00, minuto 60, fuso +24:00 etc. são recusados). | `src/domain/datetime.ts` | `qa-dates-validation.test.ts` (QA-10, antes `it.fails`, com casos extras válidos e inválidos) |
| QA-11 | Corrigido | Os índices dos rótulos do eixo passam por `Set`: com 2 barras, não há rótulo repetido. | `src/ui/components/charts.tsx` | `pwa-layout-perf.spec.ts` (QA-11, antes `test.fail`) |
| QA-12 | Corrigido | Os gráficos começam com largura mínima segura (200 px) e medem o contêiner em `useLayoutEffect`, antes da primeira pintura. | `src/ui/components/charts.tsx` | `pwa-layout-perf.spec.ts` (QA-12, antes `test.fail`: nenhum quadro com rolagem horizontal em 320 px) |

### Prioridade 3

| Id | Status | O que mudou | Arquivos | Teste que cobre |
|---|---|---|---|---|
| UX-17 | Corrigido | `.link-btn` e os links da linha de total com `inline-flex` e 44 px de altura; segmentos do seletor de período e selects de filtro com 44 px; dias do calendário com até 44 px de área; "Ver crise" com 44 px. | `src/styles/components.css`, `src/styles/screens.css` | `fixes-regression.spec.ts` (altura de "Ver crise") |
| UX-18 | Corrigido | Análises dizem "Remédios" e "remédio". A seção de frases geradas passou a se chamar "Nos seus registros". O nome do remédio aparece com a grafia registrada mais comum, comparado sem diferenciar maiúsculas. O nome do app não mudou. | `src/domain/insights.ts`, `src/ui/screens/Analysis.tsx` | `fixes-regression.test.ts` (UX-18/UX-19); `fixes-regression.spec.ts` (UX-18/UX-23); `crud-dates.spec.ts` e `app.spec.ts` (textos atualizados) |
| UX-19 | Corrigido | O remédio mais registrado só aparece com pelo menos 5 crises com nome (`MIN_INSIGHT_SAMPLE`). | `src/domain/insights.ts` | `fixes-regression.test.ts` (com 4, nada; com 5, a frase) |
| UX-20 | Corrigido | O toast usa `--wall-strong` com texto `--ink` e borda `--edge`. O erro usa `--danger-wall` com texto `--danger`. Duração: 4,2 s (sucesso) e 8 s (erro). Tocar fecha antes. | `src/ui/components/Toast.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-20: cor de fundo e visível após 3,3 s) |
| UX-21 | Corrigido | A média virou legenda abaixo do gráfico ("Média do período: N", com traço de amostra), fora da área dos pontos. | `src/ui/components/charts.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-14/UX-21) |
| UX-22 | Corrigido | Números do Início alinhados pela base (`grid` + `align-self: end`); "12 meses" virou "1 ano"; `white-space: nowrap` no horário das linhas, nos dias da semana e nas faixas de horário. | `src/styles/screens.css`, `src/styles/components.css`, `src/styles/base.css`, `src/ui/screens/Analysis.tsx` | `stats-filters.spec.ts` e `pwa-layout-perf.spec.ts` (rótulo "1 ano"); o restante é visual |
| UX-23 | Corrigido | Análises sem registros mostram "Ainda não há registros." sem o seletor de período; Ajustes no app instalado dizem "App instalado. Abra sempre pelo ícone da Tela de Início."; "menos de 1 min" no lugar de "0min" nos avisos e no detalhe; cartão em andamento com "Agora mesmo"/"Há X" e "Desde HH:mm". | `src/ui/screens/Analysis.tsx`, `src/ui/screens/Settings.tsx`, `src/ui/screens/Home.tsx`, `src/ui/screens/EpisodeDetail.tsx`, `src/ui/screens/EpisodeForm.tsx`, `src/domain/datetime.ts` (`formatElapsed`) | `fixes-regression.test.ts` (UX-23); `fixes-regression.spec.ts` (UX-18/UX-23); `crud-dates.spec.ts` (textos atualizados) |
| UX-24 | Corrigido | "Só a intensidade é obrigatória. Todo o resto é opcional." aparece uma vez, logo abaixo da régua. Os "opcional" dos títulos e o "Opcional" das seções recolhidas foram retirados; as seções só mostram resumo quando há algo preenchido. | `src/ui/screens/EpisodeForm.tsx`, `src/ui/components/Disclosure.tsx`, `src/styles/screens.css` | `fixes-regression.spec.ts` (UX-24: uma ocorrência) |
| UX-25 | Corrigido | Ao trocar de tela, `document.title` passa a "Tela · Headache Tracker" e o foco vai para o `h1` da tela nova (`tabindex="-1"`). Na primeira abertura, o foco não é movido. O seletor de período responde a setas, Home e End (foco itinerante). Rolagens por script seguem `prefers-reduced-motion`. | `src/app.tsx`, `src/ui/screens/Analysis.tsx`, `src/ui/platform.ts`, `src/ui/screens/EpisodeForm.tsx`, `src/ui/screens/History.tsx` | `fixes-regression.spec.ts` (UX-25) |
| UX-27 | Corrigido | O segmento escolhido usa `--lamp` com `--lamp-ink` (9,54:1) e um contorno `--action-ink`, igual aos chips. | `src/styles/components.css` | Visual; o contraste está na seção 4 |
| UX-28 | Corrigido | Régua vazia mostra só "Toque na régua para escolher". | `src/ui/components/IntensityScale.tsx`, `src/styles/components.css` | `fixes-regression.spec.ts` (UX-01, início do teste) |

### Adiados (sem mudança)

| Id | Motivo |
|---|---|
| SEC-06 | Criptografia do backup está fora do escopo. O app já avisa que o arquivo contém dados pessoais de saúde. |
| SEC-09 | Informativo: nome do arquivo e título da aba ficam visíveis fora do app. |
| SEC-03 (SHA) | Fixar as actions por SHA exige consultar os SHAs atuais na hora de publicar. Ficou documentado no workflow e nenhum SHA foi inventado. |
| iPhone real | Não há dispositivo. Os testes usam Edge com emulação de iPhone 13. |

## 3. Revisão de código (além da lista)

Corrigido durante o trabalho:

| Severidade | Achado | Correção |
|---|---|---|
| Alta | A CSP do SEC-08 com `trusted-types 'none'` bloqueava o registro do service worker, e o app ficava sem modo offline. O teste de viabilidade do relatório de segurança não pegou isso porque filtrava só mensagens com "Content Security Policy"/"Refused". | Política `ht-sw` restrita a `./sw.js`; o E2E agora também filtra mensagens de Trusted Types. |
| Média | Pelo atalho "Há X min", `startAt` passava por `addMinutes` no relógio de parede; no dia de horário de verão, o resultado podia ser um horário inexistente. | `minutesAgoLocal` usa o instante real (QA-09). |
| Baixa | O nome do remédio nas Análises aparecia em minúsculas, diferente do que foi digitado. | Exibe a grafia registrada mais comum. |
| Baixa | `parseLocalDate` e `parseLocalDateTime` eram usados em cálculos, e o resultado dependia do fuso. | Agora só servem para exibição; os cálculos usam componentes. |

Não corrigido (registrado):

| Severidade | Achado | Observação |
|---|---|---|
| Baixa | Tema claro: o ícone `--lamp` dos avisos sobre `--wall-strong` dá 1,52:1. | Decorativo: o texto do aviso carrega a informação. Pode virar `--action-ink` num ajuste futuro. |
| Baixa | Tema escuro: `--i10` sobre `--wall` dá 2,81:1 (sobre `--room`, 3,21:1). | Onde aparece sobre `--wall`, sempre traz o número dentro (4,59:1), então a informação não depende só da cor. |
| Baixa | Tema claro: as cores 0–6 sobre o fundo continuam entre 1,47 e 2,87:1. | Atenuado pelo contorno `--mark-edge` (3,35:1) na faixa de 30 dias e no calendário, e pelo número nos badges. Mudar a escala inteira alteraria a identidade visual. |
| Baixa | `html:has(.app-form)` define o `scroll-padding` do formulário. | Navegadores sem `:has` (Safari < 15.4) não terão o espaçamento extra; o campo focado ainda pode ficar parcialmente atrás da barra fixa. |
| Baixa | `color-mix()` nos segmentos apagados. | Navegadores antigos (Safari < 16.2) usam o fallback `--wall-strong`, com o mesmo contorno `--edge`. |
| Informativa | Duas instâncias do formulário podem encerrar a mesma crise ao mesmo tempo (duas abas). | A última gravação vence, como no resto do app; o evento `visibilitychange` recarrega os dados. |

## 4. Contraste

Método: mesma fórmula da WCAG 2.x usada no relatório de UX (luminância relativa sRGB), calculada
sobre os valores de `src/styles/tokens.css`. O E2E `fixes-regression.spec.ts` lê os valores
computados no navegador e confere os mínimos nos dois temas.

### Tema escuro

| Par | Antes | Depois | Mínimo |
|---|---|---|---|
| `--ink-faint` (`#849c8f`) sobre `--room` | 4,13 | 5,38 | 4,5 |
| `--ink-faint` sobre `--wall` | 3,6 | 4,70 | 4,5 |
| Salvar/Editar (`--action-ink` `#f2b880`) sobre `--room` | — | 9,00 | 4,5 |
| `--edge` (`#608072`) sobre `--room` / `--wall` (bordas) | 1,54 (`--seam`) | 3,64 / 3,18 | 3 |
| Números da régua (`--ink-soft`) sobre `--room` | 1,3–1,5 (com opacidade) | 6,76 | 4,5 |
| Número do badge 8 (escuro sobre `#e0605d`) | 3,26 | 5,14 | 4,5 |
| Número do badge 9 (escuro sobre `--i9` `#d6606a`) | 3,86 | 4,92 | 4,5 |
| Número do badge 10 (claro sobre `--i10` `#be427c`) | 4,48 | 4,59 | 4,5 |
| `--i10` sobre `--room` (marca) | — | 3,21 | 3 |
| Toast: `--ink` sobre `--wall-strong` | 12,56 (antes, placa clara) | 9,59 | 4,5 |
| Toast de erro: `--danger` sobre `--danger-wall` | — | 5,93 | 4,5 |
| Segmento escolhido: `--lamp-ink` sobre `--lamp` | ≈ 1,1 (estado) | 9,54 | 4,5 |

### Tema claro

| Par | Antes | Depois | Mínimo |
|---|---|---|---|
| `--ink-faint` (`#53695e`) sobre `--room` / `--wall` | 3,35 | 4,97 / 5,42 | 4,5 |
| Salvar/Editar (`--action-ink` `#8a4a12`) sobre `--room` | 3,73 | 5,75 | 4,5 |
| `--edge` (`#6c8579`) sobre `--room` / `--wall` (bordas) | 1,24 (`--seam`) | 3,35 / 3,65 | 3 |
| Números da régua (`--ink-soft`) sobre `--room` | 1,3–1,5 (com opacidade) | 5,21 | 4,5 |
| Borda do chip selecionado (`--action-ink`) sobre `--room` | 1,48 (só `--lamp`) | 5,75 | 3 |
| Número do badge 7 (escuro sobre `--i7` `#d45f43`) | 4,35 | 4,73 | 4,5 |
| Número do badge 8 (claro sobre `#bf4549`) | — | 4,70 | 4,5 |
| Número do badge 9 (claro sobre `#a8385a`) | — | 5,79 | 4,5 |
| Número do badge 10 (claro sobre `#902e67`) | — | 7,06 | 4,5 |
| Contorno das marcas (`--mark-edge`) sobre `--room` | — | 3,35 | 3 |
| Toast: `--ink` sobre `--wall-strong` | — | 13,26 | 4,5 |
| Toast de erro: `--danger` sobre `--danger-wall` | — | 4,81 | 4,5 |

Pares que não mudaram e continuam abaixo de 3:1: as cores 0–6 do tema claro sobre o fundo
(1,47–2,87) e o ícone `--lamp` sobre `--wall-strong` (1,52). Os dois estão na seção 3.

## 5. Resultados dos testes

### Antes (linha de base, medida no início do trabalho)

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `npx vitest run` | 13 arquivos; 241 testes: 233 passam, 8 falhas esperadas (`it.fails`) |
| `npx playwright test` | 10 testes (segundo o relatório do QA, todos passando) |
| Suíte QA Playwright | 38 testes: 29 passam, 9 falhas esperadas (`test.fail`), segundo o relatório do QA |
| `npm run build` | JS 108,85 kB (36,30 kB gzip), CSS 27,08 kB (6,50 kB gzip), `index.html` 1,78 kB. Medido compilando a cópia dos fontes originais numa pasta temporária |

### Depois

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `npx vitest run` | 14 arquivos, **280 testes, 280 passam**, nenhuma falha esperada. Também passou com `--no-file-parallelism` (280/280) |
| `npm run build` | JS 119,37 kB (39,76 kB gzip), CSS 29,02 kB (6,87 kB gzip), `index.html` 1,83 kB (0,76 kB gzip), `sw.js` 3,15 kB, fontes 19,09 + 33,99 kB (sem mudança) |
| `npx playwright test` (porta 4174) | **10 testes, 10 passam**, com 0 requisições externas (inclusive as do service worker) e 0 erros de console, de CSP ou de Trusted Types |
| Suíte QA (`npm run preview` na 4173 + `npx playwright test -c tests/qa/playwright.qa.config.ts`) | **57 testes, 57 passam**: os 38 do QA (com os 9 `test.fail` convertidos) e 19 novos em `tests/qa/fixes-regression.spec.ts`. O servidor de preview foi encerrado pelo PID no fim |

Tempos do teste de desempenho com 2 000 registros na última execução do QA (ms): ler e validar 232,
gravar 265, recarregar 159, Início 72, Histórico (60 primeiras linhas) 62, "Mostrar mais 60" 42,
filtro 18, Análises "Tudo" 162, exportar 102. O limite de 5 000 ms por etapa não mudou.

Testes novos: `tests/unit/fixes-regression.test.ts` (24 casos) e `tests/qa/fixes-regression.spec.ts`
(19 casos E2E). Também há casos novos em `qa-backup-files`, `qa-timezone-dst`,
`qa-dates-validation`, `qa-stats-oracle` e `security-scan`.

### Testes alterados e por quê

- **`qa-storage-failures.test.ts` (QA-02):** a reprodução original esperava que "A dor passou" gravasse
  o término "agora" numa crise com mais de 14 dias. Isso contraria a decisão da lista de manter a
  validação de 14 dias. O teste agora confere o comportamento decidido: `canEndNow` falso, a
  validação ainda recusa duração acima de 14 dias, a loja lança `EndTooLateError` com mensagem clara
  e as saídas (informar o término real ou "Não sei") funcionam.
- **`crud-dates.spec.ts` (QA-02):** pelo mesmo motivo, o E2E espera ir para a tela de encerramento e
  salvar o término informado, em vez do toast "Término registrado". Depois de salvar, o app volta
  para onde a pessoa estava (o Início), e o teste abre o detalhe para conferir a duração.
- **`backup-storage.spec.ts` (registro corrompido):** o teste usava `getByRole('note')` sem filtro.
  Com a nota nova de Ajustes para quem usa o Safari fora do app instalado (UX-16, também `role="note"`),
  o seletor passou a achar dois elementos. Agora filtra pelo texto do aviso; a asserção não mudou.
- **`pwa-layout-perf.spec.ts` (QA-12):** o script de amostragem do próprio teste lia
  `document.documentElement` antes de o documento existir e gerava um erro de console. Isso estava
  escondido pelo `test.fail`. Agora o script ignora esses quadros iniciais e a medida não mudou.
- **`qa-timezone-dst.test.ts` ("Há 1 hora"):** o teste chamava `addMinutes` para simular o atalho.
  O atalho passou a usar `minutesAgoLocal` (instante real), e `addMinutes` virou aritmética pura de
  relógio de parede, que é o comportamento certo para durações. O teste agora cobre o atalho de
  verdade (`minutesAgoLocal` → 01:10) e documenta `addMinutes` (02:10 de parede).
- **`qa-timezone-dst.test.ts` (Nova York):** o teste afirmava, como bug, que um registro válido no
  Brasil era inválido em Nova York. Agora afirma o contrário: o registro é válido nos dois fusos.
- **`qa-backup-files.test.ts`:** o caso de 50 001 registros virou 20 001 (novo limite do SEC-05), com
  um caso de exatamente 20 000 aceito. O caso de 30 MB confere a mensagem nova.
- **`backup-storage.spec.ts` ("gigante.json"):** o arquivo tinha 10 MB, que agora está dentro do
  limite de 30 MB (QA-05). Passou a ter 31 MB e confere a mensagem com o limite.
- **`stats-filters.spec.ts` e `pwa-layout-perf.spec.ts` (desempenho):** esperavam todas as linhas do
  Histórico de uma vez (266 e 2 000). Com a paginação do SEC-05, conferem as 60 primeiras, o texto
  "Mostrando X de Y" e o "Mostrar mais" até a lista completa. O limite de 5 s por etapa não mudou.
- **Textos alterados de propósito:** "Observações nos seus registros" → "Nos seus registros" (UX-18),
  "medicamento" → "remédio" (UX-18), "12 meses" → "1 ano" (UX-22), "Começou agora" → "Agora mesmo"
  e "Começou ontem às 23:40" → "Desde ontem, 23:40" (UX-23), "0min" → "menos de 1 min" (UX-23).
- **`app.spec.ts` e `e2e-helpers.ts`:** captura de requisições no contexto (SEC-12); o filtro de CSP
  também pega erros de Trusted Types. No contexto aparecem também as requisições da página interna
  de downloads do Edge (`edge://downloads-hub/...`), aberta quando o teste baixa o backup. Elas não
  são do app nem saem para a rede, por isso URLs `edge:`/`chrome:`/`devtools:` são ignoradas. O resto
  da regra continua igual: qualquer outra origem, exceto `data:` e `blob:`, reprova o teste.

Nenhum teste foi apagado e nenhum limite de tempo foi afrouxado.

## 6. Riscos e o que não pôde ser verificado

- **Safari/WebKit real:** não foi testado. Pontos que dependem do motor: gesto da régua (toque e
  `pointercancel` durante a rolagem), barra fixa com `env(safe-area-inset-bottom)`, foco programático
  no `h1` com o VoiceOver, `:has()` (Safari ≥ 15.4), `color-mix()` (Safari ≥ 16.2) e Trusted Types
  (Safari ≥ 26; versões anteriores ignoram as diretivas e registram o service worker com o texto).
- **CSP com `trusted-types ht-sw`:** difere em uma diretiva da versão validada pelo Agente 5. Foi
  validada pelos E2E no Edge (0 violações de CSP e de Trusted Types, offline funcionando).
- **Testes de desempenho sob carga:** a máquina estava com uso alto de CPU (jogo e Discord abertos).
  O teste "2.000 registros em menos de 300 ms" (`qa-stats-oracle.test.ts`) falhou em execuções
  intermediárias da suíte paralela (704 ms e 2 229 ms). Passou sempre isolado (3 de 3), sem
  paralelismo de arquivos e na execução final em paralelo. Comparei o código original e o novo com os mesmos dados: `buildInsights` com 2 000
  registros leva 14,6 ms no original e 15,7 ms no novo. Não há regressão; o limite não foi alterado.
- **Workflow do GitHub:** não roda localmente; revisado só por leitura.
- **Tamanho do bundle:** o JS cresceu 10,5 kB (3,5 kB gzip), por causa da lógica do formulário, do
  gesto, da paginação e da proteção contra iframe.
- **Banco vazio após "Apagar tudo":** continua existindo (decisão da lista). Ajustes explica como
  remover tudo pelo navegador.

## 7. Pendências para o coordenador

- README e PLAN: SEC-01 (origem dedicada), UX-16 (texto do Safari), SEC-03 (fixar actions por SHA),
  SEC-08 (diretiva `trusted-types ht-sw` e o motivo), novos limites de importação (30 MB, 20 000
  registros, datas no futuro) e "Limitações conhecidas" com os itens adiados. O
  `docs/BACKUP_FORMAT.md` já foi atualizado (limites, datas futuras, remoção de bidi, componentes dos
  timestamps, comparação de `updatedAt` como instante).
- Nome do app: sem mudança, como no briefing.
