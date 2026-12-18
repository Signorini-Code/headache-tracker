# Consolidação dos relatórios de validação (E3)

Fontes: `UX_REPORT.md` (Agente 2), `QA_REPORT.md` (Agente 3) e `SECURITY_REPORT.md` (Agente 5).
Este documento junta os achados, resolve duplicidades e registra a decisão de cada item. É a lista de trabalho do Agente 4.

Duplicidades:

- UX-04 = QA-01 (data de fim padrão em registro retroativo e edição com fim desconhecido).
- UX-05 = QA-03 (id fixo do título do diálogo).

Legenda da decisão: **Corrigir** · **Documentar** (sem mudança de código, só texto em README/PLAN/app) · **Adiar** (fora do escopo atual, registrado em limitações conhecidas).

## Prioridade 1 — corrigir obrigatoriamente

| Id | Problema | Decisão |
|---|---|---|
| QA-01 / UX-04 | O fim é gravado com a data de hoje em registro retroativo. Em uma crise antiga com fim desconhecido, editar grava "fim = agora"; depois de 14 dias, salvar fica bloqueado. | **Corrigir.** A data do fim acompanha a data do início até ser editada à mão. Novo modo de fim "Não sei" (endAt = null, ongoing = false). Na edição, um registro sem fim abre em "Não sei" e fica assim. Testes de regressão. |
| UX-01 | Rolar a tela com o dedo sobre a régua troca a intensidade. | **Corrigir.** No toque, o valor só muda com um toque curto (soltar com pouco deslocamento) ou com um arrasto horizontal acima de um limiar (\|dx\| > \|dy\|). `pointercancel` não altera nada. Mouse e caneta continuam imediatos. Teclado sem mudança. |
| UX-02 | Os números 0–10 da régua quase não aparecem (contraste 1,3–1,5:1, herdam a opacidade do segmento apagado). | **Corrigir.** Rótulos fora do elemento com opacidade, ou com cor própria de pelo menos 4,5:1. |
| UX-03 | "Salvar" fica fora do alcance do polegar. | **Corrigir.** Barra fixa inferior com "Salvar crise" no formulário, respeitando a safe area. O "Salvar" do topo pode ficar. |
| UX-05 / QA-03 | Título do diálogo com id fixo `dialog-title` repetido. O leitor de tela anuncia o título errado. | **Corrigir** com `useId()`. |
| QA-02 | "A dor passou" numa crise em andamento há mais de 14 dias dá erro técnico. | **Corrigir.** Mensagem clara com caminho de saída ("Toque em Editar para informar quando terminou"). Na tela, o botão leva à edição quando passa do limite. |

## Prioridade 2 — corrigir

| Id | Problema | Decisão |
|---|---|---|
| UX-06 | O rótulo "Registrar crise" da barra quebra em 320/375 px. | **Corrigir.** Rótulo visível "Registrar", `aria-label` "Registrar crise". |
| UX-07, UX-08, UX-09, UX-15, UX-26 | Contraste: `--ink-faint` < 4,5:1; Salvar/Editar no tema claro com 3,73:1; número do badge em 8–10 (escuro) e 7 (claro); intensidades baixas e chip selecionado no claro < 3:1; bordas de campos e chips com 1,2–1,5:1. | **Corrigir** os tokens. Texto ≥ 4,5:1; bordas e elementos gráficos ≥ 3:1 (criar `--edge`); `--ic-ink` por nível ≥ 4,5:1. Medir de novo com o mesmo método do relatório e registrar os valores. |
| UX-10 | O anel de foco é cortado por `overflow: hidden`. | **Corrigir.** Outline interno (`outline-offset` negativo) nas linhas agrupadas, ou retirar o overflow. |
| UX-11 | No calendário, o número no círculo é o dia e não a intensidade, e não há legenda. | **Corrigir.** Legenda curta abaixo do calendário (cor = intensidade máxima do dia) e rótulo acessível por dia com a intensidade. |
| UX-12 | Depois de tocar num dia do calendário, a lista fica atrás da barra inferior. | **Corrigir.** Rolar até o resultado; respeitar `prefers-reduced-motion`. |
| UX-13 | Não há aviso ao registrar com outra crise em andamento. | **Corrigir.** Aviso no formulário com atalho para encerrar a outra. O registro continua permitido. |
| UX-14 | O botão "Abrir" do gráfico some no blur e mede 35×22 px. | **Corrigir.** Manter a seleção no blur e alvo de pelo menos 44 px. |
| UX-16 | O risco de perda de dados no Safari está descrito de forma incompleta. | **Corrigir o texto** em Ajustes, na dica de instalação e no README: o WebKit pode apagar dados de sites que não são abertos por 7 dias quando o app não está na Tela de Início; instalar e fazer backup reduzem o risco. Sem afirmar garantias. |
| SEC-01 | Todos os sites do mesmo usuário em `*.github.io` dividem a origem e podem ler o IndexedDB. | **Documentar** no README, no PLAN e numa frase em Ajustes: publicar numa origem dedicada (domínio próprio ou conta/organização só para o app). |
| SEC-02 | Faltava `autocomplete="off"`; o Edge guardou valores digitados. | **Corrigir** no `<form>` e nos campos de texto e de número. |
| SEC-04 | Não há proteção contra clickjacking. | **Corrigir.** Em `main.tsx`, se `window.top !== window.self`, mostrar aviso e não abrir o banco. A CSP em `<meta>` não suporta `frame-ancestors`; registrar isso. |
| SEC-05 | Com 50 mil registros, o Histórico trava cerca de 10 s. | **Corrigir.** `MAX_EPISODES` passa a 20 000 e a lista do Histórico fica paginada (~60 itens e "Mostrar mais"). |
| QA-04 | O import aceita início no futuro e a Home mostra "Teve crise hoje". | **Corrigir.** Na validação do backup, rejeitar início mais de 2 dias à frente do relógio local, com mensagem. |
| QA-07 | O gráfico "Tudo" corta depois de 400 períodos; um registro de 1926 esconde os recentes. | **Corrigir.** Manter os períodos mais recentes (ou agrupar mais) e nunca esconder dados recentes. Teste. |
| QA-08 | O merge compara `updatedAt` como texto. | **Corrigir** com `Date.parse`. |
| QA-09 | DST: "Há 1 hora" errado; horários inexistentes rejeitados; validade do backup depende do fuso. | **Corrigir.** Aritmética pura de componentes (Date.UTC) em duração e validação; nada de `Date` local para validar. Dentro do possível, sem quebrar a lógica de horário local ingênuo. |
| QA-10 | Datas ISO impossíveis (31/02) são aceitas. | **Corrigir.** Validar os componentes. |
| QA-11 | Com 2 barras, o gráfico de frequência repete o primeiro rótulo. | **Corrigir.** Remover índices de rótulo duplicados. |
| QA-12 | Overflow horizontal no primeiro quadro em 320 px. | **Corrigir.** Medir com `useLayoutEffect` ou largura inicial segura. |
| SEC-03 | Workflow: permissões em nível de workflow, `persist-credentials` ausente. | **Corrigir.** Permissões por job, `persist-credentials: false`, `.github/dependabot.yml` (npm e github-actions). **Documentar** que as actions devem ser fixadas por SHA; não inventar SHAs. |
| SEC-07 | Itens faltando no `.gitignore`. | **Corrigir.** Acrescentar `.npmrc`, `.claude/settings.local.json`, `*.har`, `backups/`. |
| SEC-08 | A CSP pode ser mais estrita. | **Corrigir.** Adotar a CSP validada pelo Agente 5: `default-src 'none'`, `img-src 'self'`, `base-uri 'none'`, `require-trusted-types-for 'script'`, mantendo o resto. Rodar o E2E (0 violações). |
| SEC-10 | Caracteres bidi e de largura zero são mantidos; `updatedAt` aceito até o ano 9999. | **Corrigir.** `cleanText` remove controles de direção bidi (U+202A–202E, U+2066–2069). Timestamps só no intervalo 1900–2200. |
| SEC-11 | Apagar tudo deixa um banco vazio e as chaves `ht-*` no localStorage. | **Corrigir.** Apagar as chaves `ht-*` no wipe. Banco vazio aberto é aceitável; documentar. |
| SEC-12 | O E2E captura requisições por página e perde as do SW; o scan não lê `dist/`. | **Corrigir.** Captura por contexto (`context.on('request')`) e scan de `dist/` quando existir. |
| QA-05 | Exportação maior que 10 MB não pode ser reimportada. | **Corrigir.** Limite de import em 30 MB e aviso na exportação quando o arquivo passar do limite. |
| QA-06 | Erro de gramática "seráão". | **Corrigir.** |

## Prioridade 3 — corrigir se o tempo permitir, sem risco

| Id | Problema | Decisão |
|---|---|---|
| UX-17 | Alvos de toque menores que 44 px. | Corrigir os que o relatório lista. |
| UX-18 | Vocabulário. | Usar "Remédios" em todo lugar. Renomear a seção de Análises para "Nos seus registros", para não repetir "Observações". Nome do app sem mudança (decisão do usuário no briefing). |
| UX-19 | `medicationName` com amostra menor que 5. | Exigir ≥ 5 registros com nome, igual ao `MIN_INSIGHT_SAMPLE`. |
| UX-20 | O toast é a superfície mais clara e some em 2,8 s. | Fundo `--wall-strong` (ou equivalente) e cerca de 4 s. |
| UX-21 | O rótulo da média fica coberto pelos pontos. | Mostrar a média como legenda fora da área do gráfico. |
| UX-22, UX-23 | Quebras de linha, alinhamento, textos fora de contexto. | Corrigir os casos citados. |
| UX-24 | "Opcional" repetido. | Dizer uma vez, no topo das seções opcionais. |
| UX-25 | Navegação pouco anunciada; rolagem suave ignora movimento reduzido. | Foco no `h1` da tela nova (tabindex -1) e `behavior` conforme `prefers-reduced-motion`. |
| UX-27 | O seletor de período mostra pouco o estado escolhido. | Estado ativo visível quando o filtro não é o padrão. |
| UX-28 | Régua vazia mostra "–" sublinhado. | Mostrar só o convite. |

## Adiado / fora do escopo (vai para "Limitações conhecidas")

- **SEC-06** Criptografia do backup: fora do escopo. O app já avisa que o JSON contém dados pessoais.
- **SEC-09** Metadados visíveis fora do app (nome do arquivo, título da aba): informativo.
- Fixação das actions por SHA (parte de SEC-03): depende de consultar os SHAs atuais na hora de publicar; fica documentado.
- Teste em iPhone real com Safari/WebKit: não há dispositivo disponível. Os testes usam o Edge com emulação de iPhone 13; um projeto WebKit opcional existe (`PW_WEBKIT=1`).

## Regras para o Agente 4

- Não esconder erros nem remover funcionalidades. Não afrouxar validações para fazer testes passarem.
- Cada correção da P1 e da P2 ganha teste de regressão, unitário ou E2E. As reproduções marcadas `it.fails` / `test.fail` em `tests/qa/` viram testes normais que passam.
- Rodar tudo no fim: `npx tsc --noEmit`, `npx vitest run`, `npx playwright test` e a suíte QA (`npx playwright test -c tests/qa/playwright.qa.config.ts`, com `npm run preview` na porta 4173).
- Apenas dados sintéticos. Sem commit, push ou deploy.
