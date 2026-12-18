# QA_REPORT — Headache Tracker

> Agente 3 — QA e testes (testador independente). Data: 17/12/2026.
> Escopo: build de produção servido em `http://localhost:4173/` (pasta `dist/` de 17/12 22:23) e
> código em `src/`. Nenhum arquivo do app foi alterado; todos os dados usados são sintéticos.

## 1. Resumo

- **12 bugs** encontrados e documentados com testes automatizados que os reproduzem:
  **0 crítico, 1 alto, 2 médios, 9 baixos.**
- O núcleo está sólido. Os números do Início e das Análises batem com um cálculo independente
  (oráculo próprio) em 4 períodos e em mais de 260 registros. Filtros, calendário, exportação,
  importação (substituir/mesclar), deduplicação, atomicidade da transação, validação de arquivos
  ruins, offline, isolamento entre contextos e proteção contra HTML/`__proto__` passaram.
- O bug mais relevante (**QA-01, Alta**) altera dados de saúde sem avisar. Ao editar qualquer campo
  de uma crise importada sem término, o app grava "término = agora". Se a crise tiver mais de 14
  dias, ele bloqueia o salvamento com um erro sobre datas que a pessoa não alterou.
- Desempenho com 2.000 registros (Edge no desktop): todas as etapas levam entre 0,1 s e 0,6 s.
- Testes do QA: **Vitest** 136 (128 passam e 8 são falhas esperadas `it.fails`, que documentam
  bugs). **Playwright** 38 (29 passam e 9 são falhas esperadas `test.fail`). A suíte E2E rodou estável
  em 5 execuções seguidas. A suíte Vitest completa do projeto segue verde: 233 passam e 8 são
  falhas esperadas. `tsc --noEmit` também passa, com `tests/qa` incluído.

| Severidade | Bugs |
|---|---|
| Crítica | — |
| Alta | QA-01 |
| Média | QA-02, QA-03 |
| Baixa | QA-04, QA-05, QA-06, QA-07, QA-08, QA-09, QA-10, QA-11, QA-12 |

## 2. Ambiente e método

| Item | Valor |
|---|---|
| SO / Node | Windows 11 Pro, Node 24.19, fuso do sistema America/Sao_Paulo |
| Navegador | Microsoft Edge (Chromium) do sistema via Playwright 1.66 (`channel: 'msedge'`) |
| Emulação | 390×844, `isMobile`, `hasTouch`, DPR 3, UA de iPhone (Safari 17.5), `pt-BR`, `America/Sao_Paulo`, tema escuro, service worker permitido |
| Unidade/integração | Vitest 5.1 + `fake-indexeddb` (IndexedDB simulado) |
| Servidor | build de produção já em execução em `:4173` (sem `webServer`; não rodei build/preview/dev) |

Método:

1. **Leitura do código** (`src/domain`, `storage`, `backup`, `state`, `ui`, `pwa`) para levantar
   hipóteses de falha.
2. **Oráculo independente** (`tests/qa/qa-helpers.ts`). Recalcula contagens de 7/30/90/365 dias,
   média, máximo, duração média, dia da semana, faixa do dia e dias desde a última crise. Faz isso
   só com aritmética de datas em UTC e não importa nada de `src/domain`. Depois, compara com as
   funções do app (Vitest) e com os números exibidos na tela (Playwright) para os mesmos dados.
3. **Relógio fixo no navegador** (`page.clock.setFixedTime`: 17/12/2026 12:00 em São Paulo), para
   que bordas como "7º dia", "31º dia", meia-noite e virada de ano sejam determinísticas.
4. **Injeção de falhas** no IndexedDB. Simulei `QuotaExceededError`, transação abortada no meio de
   um laço de `put`, `indexedDB` ausente, `open()` lançando `SecurityError`, banco de versão mais
   nova e conexão fechada.
5. **Fusos com horário de verão.** Na unidade, troquei `process.env.TZ` só dentro do arquivo
   (restaurado depois). No E2E, usei `timezoneId: 'America/New_York'`.
6. **Bugs viram testes** marcados `it.fails`/`test.fail`. A suíte fica verde e esses testes
   passarão a "falhar inesperadamente" quando o bug for corrigido. Isso indica que basta trocar
   `test.fail` por `test`.
7. Em todos os testes E2E, verifiquei automaticamente a ausência de requisições a outras origens e
   de erros no console, inclusive violações de CSP. Nos testes de cadastro, também confirmei que nenhum `alert`/`confirm` foi disparado.

## 3. Matriz de casos

Legenda: ✅ comportamento correto · ❌ bug (ver seção 4). Arquivos em `tests/qa/`.

| Área | Caso | Resultado | Teste |
|---|---|---|---|
| Cadastro | Registro mínimo (só intensidade). Início mostra "Crise em andamento / Começou agora" | ✅ | crud-dates |
| Cadastro | Salvar sem intensidade gera "Escolha a intensidade de 0 a 10." | ✅ | crud-dates |
| Cadastro | Atalhos Há 30 min / 1 h / 2 h e "Outro horário" pré-preenchido | ✅ | crud-dates |
| Cadastro | "Há 30 min" às 00:10 vira "Ontem, 23:40" | ✅ | crud-dates |
| Cadastro | Várias crises em andamento (vindas de mesclagem): título "2 crises em andamento", encerrar uma | ✅ | crud-dates |
| Cadastro | Cota cheia ao salvar: mensagem "Sem espaço…", nada gravado, segunda tentativa funciona | ✅ | backup-storage |
| Dados ausentes | Detalhe "Nenhum detalhe adicional"; Análises com 1 crise ("Ainda sem padrão claro", sem observações) | ✅ | crud-dates |
| Dados ausentes | Blocos opcionais ausentes ou `null` recebem padrões; `null` ≠ `false` | ✅ | qa-dates-validation |
| Datas | 31/02, 29/02 em ano não bissexto, mês 13, 24:00, ano 1899, vazio (formulário e domínio) | ✅ | crud-dates, qa-dates-validation |
| Datas | 29/02/2024 aceito | ✅ | qa-dates-validation |
| Datas | Término antes do início rejeitado; término = início aceito (0 min) | ✅ | ambos |
| Datas | Início/término no futuro rejeitados (tolerância de 5 min) | ✅ | ambos |
| Datas | Duração de exatamente 14 dias aceita; 1 min a mais é rejeitado | ✅ | ambos |
| Datas | Crise que cruza a meia-noite, a virada de mês e a virada de ano: duração, "(+1 dia)", mês de início | ✅ | crud-dates, stats-filters |
| Datas | Início no futuro vindo de **importação** | ❌ QA-04 | crud-dates |
| Datas | Horário de verão (hora inexistente, "Há 1 hora") | ❌ QA-09 | qa-timezone-dst, crud-dates |
| Edição | Intensidade, local, observação e término; `createdAt` mantido; "Última alteração" | ✅ | crud-dates, qa-storage-failures |
| Edição | Editar crise sem término informado | ❌ QA-01 | crud-dates |
| Edição | "A dor passou" em crise em andamento há mais de 14 dias | ❌ QA-02 | crud-dates, qa-storage-failures |
| Exclusão | Cancelar, Esc, toque fora e confirmar; recarregar; link antigo mostra "Esta crise não existe mais." | ✅ | crud-dates |
| Exclusão | "Apagar todos os dados": exige "apagar" (aceita maiúsculas e espaços), limpa tudo e volta ao tema automático | ✅ | backup-storage |
| Exclusão | Nome acessível do diálogo "Apagar todos os dados?" | ❌ QA-03 | backup-storage |
| Filtros | Período 7/30/90/365 × intensidade (sem dor/leve/moderada/forte): 20 combinações conferidas com o oráculo | ✅ | stats-filters |
| Filtros | Intervalo personalizado (pontas inclusivas) e em ordem invertida | ✅ | stats-filters, qa-stats-oracle |
| Filtros | Calendário: contagem do mês, dia de hoje (liga/desliga), voltar 12 meses, 31/12/2025, "Próximo mês" bloqueado no mês atual | ✅ | stats-filters |
| Filtros | Filtro mantido ao abrir um detalhe e voltar | ✅ | pwa-layout-perf |
| Estatísticas | Início: 7 d, 30 d, média de 30 d, total, título "N dias sem crise", faixa de 30 dias | ✅ | stats-filters |
| Estatísticas | Análises 30 d/90 d/12 meses/Tudo: total, média, máximo, duração média, dia da semana, horário, barras por dia, frase de café | ✅ | stats-filters, qa-stats-oracle |
| Estatísticas | Série de frequência (dia/semana/mês) soma o total do período | ✅ | qa-stats-oracle |
| Estatísticas | Série "Tudo" com um registro de ano muito antigo | ❌ QA-07 | qa-stats-oracle |
| Estatísticas | Rótulos do eixo com 2 barras | ❌ QA-11 | pwa-layout-perf |
| Estatísticas | Observações: contagens corretas e nenhuma linguagem causal | ✅ | qa-stats-oracle |
| Exportação | Nome `headache-tracker-backup-2026-12-17.json`, formato, versão, `exportedAt`, ordem cronológica, conteúdo idêntico ao importado | ✅ | backup-storage |
| Exportação | "Último backup" atualizado; lembrete do Início some; exportar desativado sem dados | ✅ | backup-storage |
| Exportação | Reimportar um backup grande exportado pelo próprio app | ❌ QA-05 | qa-backup-files |
| Importação | Substituir: confirmação (cancelar mantém), troca tudo, aplica o tema e mantém "Último backup" | ✅ | backup-storage |
| Importação | Vazio, só espaços, truncado (10/50/90/99,9 %), PNG, HTML, `null`/número/lista, outro app | ✅ | qa-backup-files, backup-storage |
| Importação | `schemaVersion` 0, −1, 2, 999, "1", 1.5, null, 1.0; campos informativos ausentes | ✅ | qa-backup-files, backup-storage |
| Importação | Arquivo > 10 MB, > 50.000 registros, JSON com 200 mil níveis de aninhamento (não trava) | ✅ | qa-backup-files, backup-storage |
| Importação | BOM UTF-8 aceito; UTF-16 com BOM aceito (Chromium) | ✅ | backup-storage |
| Importação | Registro inválido rejeita o arquivo todo e indica "Registro N: campo X" (lista limitada) | ✅ | qa-backup-files, backup-storage |
| Importação | 28 tipos de campo inválido rejeitados com o campo certo | ✅ | qa-dates-validation |
| Importação | Texto da prévia com vários registros ignorados | ❌ QA-06 | backup-storage |
| Mesclagem | Reimportar o mesmo arquivo 2 ou 3 vezes: nada muda e "Juntar" fica desativado | ✅ | qa-backup-files, backup-storage |
| Mesclagem | Backup de "outro aparelho" (mesmo conteúdo, outros ids, notas com caixa/espaços diferentes) é ignorado | ✅ | ambos |
| Mesclagem | Lista duplicada dentro do próprio arquivo entra uma vez | ✅ | ambos |
| Mesclagem | Mesmo id: versão mais nova do arquivo atualiza; mais antiga é ignorada | ✅ | ambos |
| Mesclagem | `updatedAt` com fuso ou sem milissegundos | ❌ QA-08 | qa-backup-files |
| Atomicidade | Transação abortada no meio de substituir (após o `clear`) ou mesclar: banco intacto e "nada foi alterado" é verdade | ✅ | qa-storage-failures, backup-storage |
| Persistência | Recarregar, fechar a aba e abrir outra; fechar e reabrir o banco | ✅ | backup-storage, qa-storage-failures |
| Persistência | Novo contexto ("outro aparelho") não vê os dados | ✅ | backup-storage, qa-storage-failures |
| Persistência | Duas abas: a alteração aparece na outra ao voltar (`visibilitychange`) | ✅ | backup-storage |
| Persistência | Registro corrompido no banco: app abre, avisa "1 registro… não pôde ser lido" e não o exporta | ✅ | backup-storage |
| Falhas de armazenamento | `indexedDB` ausente; `open()` lança `SecurityError`: tela de erro explicativa | ✅ | backup-storage, qa-storage-failures |
| Falhas de armazenamento | Banco criado por versão mais nova gera erro "version"; conexão fechada gera `StorageError` | ✅ | qa-storage-failures |
| Offline | Após o 1º carregamento: todas as abas, link direto, rota inexistente, fonte, registrar, importar, exportar e recarregar, sem nenhuma requisição falha | ✅ | pwa-layout-perf |
| Navegação mobile | 5 abas com `aria-current`; voltar (botão e sistema); formulário sem barra de abas; cancelar sem alterações; período das Análises lembrado; dica de instalação dispensável | ✅ | pwa-layout-perf |
| Telas | 320/360/375/390/414/430, paisagem 844×390, iPad 768×1024 e 1024×768 × 7 telas com textos no máximo (sem espaços): sem rolagem horizontal estável, barra de abas e diálogo cabem | ✅ | pwa-layout-perf |
| Telas | Primeiro quadro a 320 px | ❌ QA-12 | pwa-layout-perf |
| Entradas maliciosas | HTML/`<script>`/`onerror` em notas, locais, tipo, alimentação e remédio: exibidos como texto (detalhe, edição, observações), nenhum script executa | ✅ | crud-dates, qa-dates-validation |
| Entradas maliciosas | `__proto__`/`constructor` no topo, no episódio, em `settings` e em itens: sem poluição de protótipo nem campos injetados | ✅ | backup-storage, qa-backup-files, qa-dates-validation |
| Privacidade | Nenhuma requisição a outra origem e nenhum erro de console/CSP em 38 cenários E2E | ✅ | todos os `.spec.ts` |
| Fuso | São Paulo (atual e 04/11/2018); Nova York: faixa de 30 dias e série diária sem dias repetidos ou pulados | ✅ | qa-timezone-dst |
| Desempenho | 2.000 registros: estatísticas < 300 ms, mesclagem 2.000+2.000 < 1,5 s, IndexedDB < 3 s (unidade) | ✅ | qa-stats-oracle, qa-backup-files, qa-storage-failures |
| Desempenho | 2.000 registros na UI: ver tabela abaixo | ✅ | pwa-layout-perf |

**Desempenho com 2.000 registros (Edge, desktop; faixa observada em 4 execuções):**

| Etapa | Tempo |
|---|---|
| Ler e validar o arquivo (prévia) | 0,21–0,29 s |
| Gravar ("Juntar") | 0,21–0,33 s |
| Recarregar o app (ler 2.000 do IndexedDB) | 0,14–0,26 s |
| Abrir o Início | ~0,1 s |
| Histórico com 2.000 linhas (sem virtualização) | 0,47–0,60 s |
| Filtro de intensidade | ~0,1 s |
| Análises "Tudo" | ~0,2 s |
| Exportar | ~0,1 s |

Num iPhone real, espere de 3× a 5× mais tempo. O ponto mais pesado é o Histórico, que monta
todas as linhas de uma vez.

## 4. Bugs encontrados

### QA-01 — Editar uma crise sem término inventa "término = agora" (ou impede salvar) · **Alta**

- **Passos:**
  1. Importe um backup com uma crise de 14/12 08:00, `ongoing: false` e `endAt: null`. O formato
     documentado permite esse caso, o app mostra "término não informado" e o gerador
     `tests/fixtures/synthetic.mjs` cria cerca de 15 % dos registros assim.
  2. Abra a crise e toque em Editar.
  3. Mude só a intensidade e salve.
- **Esperado:** continuar com "término não informado".
- **Obtido:** "Moderada, durou 3 dias 4h", com término gravado às 12:00 de hoje
  (`08:00 até 12:00 de quinta-feira, 17 de dezembro`). As estatísticas de duração ficam
  distorcidas sem aviso. Numa crise com mais de 14 dias (por exemplo, de 01/10), basta editar a
  observação para o app bloquear com "A crise não pode durar mais de 14 dias. Confira as datas.",
  embora a pessoa não tenha mexido nas datas.
- **Causa provável:** `src/ui/screens/EpisodeForm.tsx:94` (`endMode: e.endAt ? 'custom' : 'now'`)
  combinado com a linha 107 (`if (!d.ongoing) endAt = d.endMode === 'now' ? nowLocal : …`). Falta
  um estado "já passou, horário não informado".
- **Testes:** `crud-dates.spec.ts` → `QA-01` e `QA-01b`.

### QA-02 — "A dor passou" falha em crise em andamento há mais de 14 dias, com mensagem técnica · **Média**

- **Passos:** registre uma crise "Ainda estou com dor" e não a encerre por mais de 14 dias (no
  teste, uma crise iniciada em 20/11). No Início, toque em **A dor passou**.
- **Esperado:** registrar o término ou orientar a editar a data de término. Esquecer de encerrar
  uma crise é um cenário plausível.
- **Obtido:** toast `Não foi possível salvar. Registro: o campo "endAt" indica duração maior que 14 dias.`
  A mensagem cita o nome interno do campo e não diz o que fazer. O mesmo acontece no detalhe. O
  Início continua mostrando "Crise em andamento — Há 27 dias 4h".
- **Causa provável:** `src/state/store.tsx:89-95` (`endEpisodeNow` grava término = agora) e a regra
  dos 14 dias em `src/domain/validation.ts:187`. As mensagens vêm de `Home.tsx:69` e
  `EpisodeDetail.tsx:162`, que mostram `err.message` cru.
- **Testes:** `crud-dates.spec.ts` → `QA-02`; `qa-storage-failures.test.ts` → `QA-02`.

### QA-03 — Diálogo "Apagar todos os dados?" é anunciado como "Substituir todos os dados?" · **Média**

- **Passos:** em Ajustes, com dados, toque em **Apagar todos os dados** e inspecione o nome
  acessível do diálogo, como faria um leitor de tela.
- **Esperado:** diálogo com nome "Apagar todos os dados?".
- **Obtido:** a árvore de acessibilidade mostra `dialog "Substituir todos os dados?"`. Os dois
  `ConfirmDialog` da tela de Ajustes usam o mesmo `id="dialog-title"`, e `aria-labelledby` aponta
  para o primeiro. Quem usa VoiceOver ouve o título errado numa ação destrutiva e irreversível.
- **Causa provável:** `src/ui/components/Dialog.tsx:52` e `:63` (id fixo). Faltaria um id único
  por instância.
- **Teste:** `backup-storage.spec.ts` → `QA-03`.

### QA-04 — Importação aceita crise com início no futuro; Início diz "Teve crise hoje" · **Baixa**

- **Passos:** importe (mesclar) um backup com uma crise em 01/03/2027 (hoje é 17/12/2026).
- **Esperado:** rejeitar ou sinalizar, como o formulário faz ("O início não pode estar no futuro.").
- **Obtido:** a importação aceita. O título do Início vira "Teve crise hoje" e "Última crise" mostra
  "seg, 1 mar 2027". Em Análises → Tudo, o total conta 2 crises, mas o gráfico de frequência só
  conta 1.
- **Causa provável:** `src/domain/validation.ts` (`parseEpisode` não checa futuro) e
  `src/domain/stats.ts:105` (`Math.max(0, …)` transforma "dias negativos" em "hoje").
- **Teste:** `crud-dates.spec.ts` → `QA-04`.

### QA-05 — O app exporta backups que ele mesmo não consegue importar (> 10 MB) · **Baixa**

- **Passos:** tenha cerca de 1.800 crises com textos longos (observação de 2.000 caracteres,
  alimentação de 1.000 e "outro local" de 200, com acentos) e exporte.
- **Esperado:** todo backup exportado pode ser reimportado, ou a exportação avisa antes.
- **Obtido:** arquivo de 13,4 MB (7,6 milhões de caracteres). A importação o recusa com "O arquivo
  é grande demais… (limite de 10 MB)", porque a interface mede bytes. Com textos típicos
  (cerca de 1 KB por registro), o limite fica perto de 10.000 registros, bem abaixo dos 50.000
  documentados.
- **Causa provável:** a exportação não tem limite (`src/backup/export.ts:23/42`) e a importação
  limita a 10 MB (`src/ui/screens/Settings.tsx:78`, `src/backup/format.ts:11`). Detalhe extra:
  `validate.ts:41` mede caracteres e a interface mede bytes.
- **Teste:** `qa-backup-files.test.ts` → `QA-05`.

### QA-06 — Erro de português na prévia da mesclagem: "seráão ignoradas" · **Baixa**

- **Passos:** importe um backup em que 2 ou mais registros já existam.
- **Esperado:** "13 já existentes **serão** ignoradas."
- **Obtido:** "13 já existentes **seráão** ignoradas."
- **Causa:** `src/ui/screens/Settings.tsx:242` concatena `será` + `ão`.
- **Teste:** `backup-storage.spec.ts` → `QA-06`.

### QA-07 — Gráfico de frequência "Tudo" para de contar depois de ~400 intervalos · **Baixa**

- **Passos:** registre ou importe uma crise com o ano digitado errado (1926 em vez de 2026). O
  formulário aceita, porque o campo de data não tem `min`. Depois abra Análises → Tudo.
- **Esperado:** o gráfico conta todas as crises.
- **Obtido:** a série é cortada em 401 meses (1926–1960). As crises recentes somem do gráfico
  (soma 1 de 3), embora "Crises no período" mostre 3.
- **Causa:** `src/domain/stats.ts:196` (`if (buckets.length > 400) break;`).
- **Teste:** `qa-stats-oracle.test.ts` → `QA-07`.

### QA-08 — Mesclagem compara `updatedAt` como texto · **Baixa**

- **Passos:** um backup traz o mesmo `id` com `updatedAt: "2026-12-12T12:00:00+05:00"` (07:00 UTC),
  e o registro local tem `"2026-12-12T10:00:00.000Z"`. O validador aceita fusos explícitos.
- **Esperado:** manter o registro local, que é mais novo.
- **Obtido:** a versão do arquivo é tratada como mais nova e sobrescreve a local. Um empate (o mesmo
  instante escrito sem e com milissegundos, `…T10:00:00Z` × `…T10:00:00.000Z`) também conta como
  "mais novo" (análise do código; só o caso com fuso tem teste). Backups gerados pelo app sempre
  usam `toISOString()`, então o risco aparece com arquivos editados à mão ou de outras ferramentas.
- **Causa:** `src/backup/merge.ts:28` (`inc.updatedAt > local.updatedAt`). Seria preciso comparar
  `Date.parse`.
- **Teste:** `qa-backup-files.test.ts` → `QA-08`.

### QA-09 — Horário de verão: atalho "Há 1 hora" errado e horas inexistentes recusadas · **Baixa**

- **Passos:**
  1. Aparelho em `America/New_York`, 08/03/2026 às 03:10. Em Registrar, toque em **Há 1 hora**.
  2. Crise de 02:30 às 03:00 nesse dia.
  3. Em `America/Sao_Paulo`: crise de 04/11/2018 00:30–01:00 (antigo horário de verão).
- **Esperado:** (1) 01:10; (2) e (3) 30 min, aceitas.
- **Obtido:**
  1. Mostra "Hoje, 03:10", o próprio "agora".
  2. "O término precisa ser depois do início."
  3. O backup inteiro é recusado ("`endAt` é anterior ao início").
  A validade de um backup passa a depender do fuso do aparelho que importa. Além disso, um
  registro já gravado pode virar "ilegível" se a pessoa mudar de fuso. No Brasil atual (sem
  horário de verão) o impacto é nulo; afeta Portugal, EUA, viagens e registros de antes de 2019.
- **Causa:** `src/domain/datetime.ts:66` (`parseLocalDateTime` usa `new Date(y, m, d, h, min)`
  local), `:94` (`minutesBetween`) e `:103-106` (`addMinutes` com `setMinutes` no relógio local).
- **Testes:** `qa-timezone-dst.test.ts` → 3 × `QA-09`; `crud-dates.spec.ts` → `QA-09`.

### QA-10 — Datas ISO impossíveis em `createdAt`/`updatedAt` são aceitas · **Baixa**

- **Passos:** importe um registro com `createdAt: "2026-02-31T10:00:00Z"`.
- **Esperado:** rejeitar, como acontece com `startAt` 31/02.
- **Obtido:** aceita. `Date.parse` converte a data para 03/03 e o detalhe mostra "Registrado …"
  em 03/03.
- **Causa:** `src/domain/datetime.ts:40-45` (`isValidIsoTimestamp` confia em `Date.parse`).
- **Teste:** `qa-dates-validation.test.ts` → `QA-10`.

### QA-11 — Gráfico de frequência com 2 barras desenha o primeiro rótulo duas vezes · **Baixa**

- **Passos:** tenha crises em 2 dias consecutivos (16 e 17/12) e abra Análises → Tudo.
- **Esperado:** rótulos "qua, 16 dez" … "qui, 17 dez".
- **Obtido:** `qua, 16 dez | qua, 16 dez | qui, 17 dez`. Os dois primeiros ficam sobrepostos e
  ilegíveis ("qua, 16 ćqua, 16 dez").
- **Causa:** `src/ui/components/charts.tsx:375`. Para `n = 2`, `labelIdx = [0, 0, 1]`, o que também
  gera `key` duplicada no Preact.
- **Teste:** `pwa-layout-perf.spec.ts` → `QA-11`.

### QA-12 — Rolagem horizontal momentânea a 320 px ao abrir o Início/Análises · **Baixa**

- **Passos:** viewport de 320 px (iPhone SE de 1ª geração ou Android compacto), com dados. Abra ou
  recarregue o Início.
- **Esperado:** nenhum quadro mais largo que a tela.
- **Obtido:** no primeiro quadro, `scrollWidth` é 340 px. Os SVG nascem com 320 px num contêiner de
  cerca de 288 px, e a barra de abas fixa chega a 340 px. Isso se corrige no quadro seguinte. No
  iOS, pode causar um "salto" ou zoom horizontal na abertura. O estado estável não tem estouro em
  nenhuma largura testada.
- **Causa:** `src/ui/components/charts.tsx:29` (`useState(320)` em `useWidth`, medido só depois em
  `useEffect`).
- **Teste:** `pwa-layout-perf.spec.ts` → `QA-12`, que amostra todos os quadros com
  `requestAnimationFrame`.

## 5. Observações (não classificadas como bug)

1. **Duração em dia de mudança de horário** usa o relógio de parede. Por exemplo, em Lisboa,
   00:30→01:30 no dia em que o horário de verão termina conta 60 min, embora possam ter passado
   2 h. A decisão está no código, mas o comentário de `minutesBetween` diz que isso evita
   distorção, e na prática acontece o contrário.
2. **Deduplicação por "impressão digital"** (início, término, intensidade, locais, tipos e notas)
   ignora alimentação, café, sono e remédios. Se a mesma crise foi registrada em dois aparelhos com
   detalhes diferentes, os detalhes do arquivo são descartados sem aviso. Isso segue a
   especificação, mas vale avisar na prévia.
3. **`settings: null`** no backup, no modo substituir, volta o tema para "Automático" em vez de
   ignorar o campo (`validate.ts`: `!== undefined`).
4. **Registros ilegíveis no banco** são preservados e avisados, mas não entram no backup. Se todos
   forem ilegíveis, o botão "Apagar todos os dados" fica desativado (`Settings.tsx`: só olha
   `episodes.length` e `lastBackupAt`).
5. **"Agora"/"Há X"** é calculado no momento de salvar, mas a prévia ("Hoje, 10:00") só se atualiza
   quando há outra interação. Se a pessoa demorar, o horário salvo difere do exibido.
6. **Histórico e Análises** fixam o "agora" ao abrir a tela (`useMemo`). Isso foi visto no código,
   não testado. Se a tela ficar aberta depois da meia-noite, "Últimos 7 dias" continua usando o dia
   anterior até a pessoa navegar.
7. Os diálogos abrem no quadro seguinte ao toque (`useEffect`). Não é bug, mas automações precisam
   esperar o diálogo ficar visível.

## 6. Riscos não testáveis neste ambiente

- **Safari/WebKit real do iPhone.** Os testes usam Edge/Chromium com UA de iPhone; o motor WebKit
  não foi baixado. Pontos sem verificação:
  - `<dialog>` (iOS 15.0–15.3 não tem `showModal`; nesse caso o diálogo fica não modal);
  - seletores nativos de data e hora (o iOS ignora `max`);
  - `navigator.share` com arquivo e "Salvar em Arquivos";
  - decodificação de BOM UTF-16 em `Blob.text()`;
  - `100dvh`, safe areas e notch;
  - teclado virtual cobrindo campos;
  - zoom automático do iOS ao focar campos (depende do tamanho real da fonte no WebKit).
- **Modo "Tela de Início" (standalone)** e a separação de dados entre o Safari e o app instalado.
- **Remoção automática de armazenamento no iOS** (ITP: dados de sites não instalados podem ser
  apagados após 7 dias sem uso) e efeito real de `navigator.storage.persist()`.
- **Fluxo de atualização do service worker** ("Nova versão disponível → Atualizar"): exige um
  segundo build ou deploy, o que não era permitido aqui.
- **GitHub Pages real:** subcaminho, HTTPS, cabeçalhos `Vary` e cache HTTP.
- **Cota real cheia, tela bloqueada e app suspenso durante uma gravação.** Só simulei por injeção
  de erro.
- **Desempenho em aparelho real:** todas as medições foram feitas em desktop.
- **Leitores de tela reais (VoiceOver/TalkBack).** Só verifiquei nomes e papéis pela árvore de
  acessibilidade.
- **Gestos reais** (arrastar a régua de dor, toque e arraste nos gráficos): só eventos sintéticos.
- **Mudança de fuso ou do relógio do sistema com o app aberto.** Simulei apenas com fuso fixo por
  teste.
- **Migração real de banco** (`DB_VERSION` 2 ainda não existe) com várias abas abertas.

## 7. Como rodar os testes do QA

```bash
# Unidade/integração do QA (Vitest + fake-indexeddb)
npx vitest run tests/qa

# Suíte Vitest completa do projeto (inclui tests/qa)
npx vitest run

# E2E do QA: precisa do build de produção servido em http://localhost:4173/
# (ex.: em outro terminal, `npm run build` e depois `npm run preview`)
npx playwright test -c tests/qa/playwright.qa.config.ts
# usar o Chrome em vez do Edge:
PW_CHANNEL=chrome npx playwright test -c tests/qa/playwright.qa.config.ts

# Checagem de tipos (o `npm run build` também verifica tests/qa)
npx tsc --noEmit
```

Quando um bug for corrigido, o teste correspondente passa a ser reportado como "expected to fail,
but passed". Basta trocar `it.fails` por `it` ou remover a linha `test.fail(...)`, e ele vira um
teste de regressão.

**Arquivos criados** (todos em `tests/qa/`, mais este relatório):

| Arquivo | Conteúdo |
|---|---|
| `qa-helpers.ts` | episódio sintético e oráculo estatístico independente |
| `qa-stats-oracle.test.ts` | estatísticas e filtros × oráculo; QA-07 |
| `qa-dates-validation.test.ts` | datas incorretas, campos inválidos, HTML, `__proto__`; QA-10 |
| `qa-backup-files.test.ts` | arquivos ruins, versões, mesclagem e duplicados; QA-05, QA-08 |
| `qa-storage-failures.test.ts` | persistência, cota, abort, versão, indisponível; QA-02 |
| `qa-timezone-dst.test.ts` | São Paulo, Nova York, Lisboa; QA-09 |
| `playwright.qa.config.ts` | config E2E sem `webServer` (`testDir: '.'`, relativo a `tests/qa`) |
| `e2e-helpers.ts` | guardas (rede/console), importação por buffer, formatação |
| `stats-filters.spec.ts` | Início/Histórico/Análises × oráculo, calendário |
| `crud-dates.spec.ts` | cadastro, edição, exclusão, datas, XSS; QA-01, QA-02, QA-04, QA-09 |
| `backup-storage.spec.ts` | exportar, importar, mesclar, arquivos ruins, falhas, persistência; QA-03, QA-06 |
| `pwa-layout-perf.spec.ts` | offline, navegação, tamanhos de tela, 2.000 registros; QA-11, QA-12 |

Os artefatos do Playwright vão para `test-results/qa/`, que já está no `.gitignore`.
