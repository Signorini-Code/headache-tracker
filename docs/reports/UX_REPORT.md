# Relatório de design e usabilidade (Agente 2)

Projeto: Headache Tracker (PWA, Vite + Preact + TypeScript)
Data da avaliação: 2026-12-17
Build avaliado: produção, servido em `http://localhost:4173/`
Escopo: somente leitura do código; nenhum arquivo de `src/`, `tests/`, configs ou `PLAN.md` foi alterado.

## 1. Resumo executivo

O app cumpre a promessa principal: um registro mínimo leva **3 toques** (Registrar crise → régua → Salvar) e marcar o fim da dor leva **1 toque** no Início. A direção visual "quarto escuro com uma luminária" está bem executada no tema escuro: paleta própria, uma única cor quente para ação e uma régua de dor que é de fato o elemento memorável. Não há aparência de template na maior parte das telas, os textos estão em português simples e as "Observações" de Análises não usam linguagem causal.

Os problemas mais importantes estão justamente no elemento central e no fluxo principal:

- **A régua de dor muda de valor quando o usuário rola a página** com o dedo sobre ela (verificado: valor "não escolhido" virou "8, Forte" num gesto de rolagem vertical). Na edição, isso sobrescreve a intensidade sem o usuário ver.
- **Os números 0–10 da régua ficam praticamente invisíveis** antes da escolha e acima do valor escolhido (contraste 1,3–1,5:1), por herdarem a opacidade de 22% do segmento.
- **O botão Salvar fica fora da zona do polegar**: no canto superior direito ou no fim de um formulário de ~1.760 px.
- **Registro retroativo grava duração errada em silêncio**: a data de término vem como "hoje" mesmo quando o início é ontem (verificado: "Durou 1 dia 2h" para uma crise de 2 h).
- **O diálogo "Apagar todos os dados?" é anunciado como "Substituir todos os dados?"** para leitores de tela (ids duplicados).

Contagem: 0 críticos, 5 altos, 11 médios, 12 baixos. Todos têm evidência reproduzível e sugestão de correção com arquivo/seletor.

## 2. Método

**Critérios.** Skill `frontend-design:frontend-design` (identidade visual própria, ousadia concentrada em um elemento, tipografia como personalidade, texto do ponto de vista do usuário, nada de padrões de template, piso de qualidade: responsivo, foco visível, movimento reduzido, acessível); WCAG 2.2 AA (1.4.3 contraste de texto 4,5:1, 1.4.11 contraste não textual 3:1, 2.4.7 foco visível, 2.5.8 tamanho de alvo); diretriz de 44 pt de alvo de toque do iOS; decisões das seções 3, 4 e 10 do `PLAN.md`.

**Ambiente.** Playwright 1.66 com Microsoft Edge instalado (Chromium), contexto móvel emulado: user agent de iPhone (iOS 17, Safari), `isMobile`, `hasTouch`, `deviceScaleFactor: 2`, `locale: pt-BR`, fuso `America/Sao_Paulo`. Scripts e capturas ficaram numa pasta temporária local, fora do repositório.

**Variações testadas.**

| Variável | Valores |
|---|---|
| Largura × altura | 320×568, 375×667, 390×844, 430×932 |
| Tema | escuro e claro (`colorScheme`) |
| Movimento | `reducedMotion: 'reduce'` (duração de animação/transição medida) |
| Dados | vazio; backup sintético de 40 crises (`tests/fixtures/synthetic.mjs`) importado por Ajustes → Juntar |
| Entrada | toque (CDP `Input.dispatchTouchEvent`), mouse, teclado (Tab, setas, Esc) |

**O que foi feito.**

- 77 capturas de tela (tela cheia e viewport) de Início, Registrar, Histórico, Detalhe, Editar, Análises e Ajustes, vazias e com dados, nos dois temas e quatro larguras.
- Fluxos executados: registro mínimo, crise em andamento → "A dor passou", validação sem intensidade, cancelar com descarte, registro retroativo, duas crises em andamento, filtro por dia, detalhe, edição, exclusão, importação (revisão, arquivo inválido, substituir), apagar tudo.
- Medição de todos os elementos interativos com `getBoundingClientRect` (alvos < 44 px).
- Contraste calculado (fórmula WCAG) para os pares de `src/styles/tokens.css` nos dois temas, incluindo a opacidade de 22% dos segmentos apagados.
- Ordem de foco por teclado, visibilidade do anel de foco, `ariaSnapshot` dos diálogos, verificação de overflow horizontal (nenhum em 320/375/430).
- Leitura do código de `src/ui/`, `src/styles/` e `src/domain/insights.ts` para localizar as causas.

**Capturas mais citadas** (em `...\ux-agent\shots\`): `dark-390-empty-form.png`, `light-430-vp-form.png`, `dark-320-vp-form-i7.png`, `dark-320-vp-home.png`, `light-375-vp-home.png`, `dark-375-vp-history.png`, `flow-6-history-day-tapped.png`, `flow-2-home-ongoing.png`, `misc-two-ongoing.png`, `retro-form.png`, `flow-10-wipe-dialog.png`, `focus-dark-eprow.png`, `focus-light-disclosure.png`, `light-430-vp-analysis.png`, `dark-390-data-analysis.png`, `dark-320-vp-analysis.png`, `light-390-empty-analysis.png`, `misc-import-review.png`.

**Limitações.** Chromium não é WebKit: seletores nativos de data/hora do iOS, folha de compartilhamento, comportamento de foco ao tocar e política de armazenamento do Safari não foram observados em aparelho real. VoiceOver não foi usado; a acessibilidade foi avaliada pela árvore de acessibilidade e pelo código.

## 3. Contagem de toques

| Tarefa | Caminho | Toques |
|---|---|---|
| Registro mínimo (dor agora, em andamento) | Registrar crise → régua → Salvar | **3** (verificado) |
| Marcar o fim da dor | Início → "A dor passou" | **1** (verificado) |
| Crise que acabou de passar | Registrar crise → régua → Já passou → Salvar ("Passou agora" já vem marcado) | 4 |
| Registro detalhado típico | Registrar crise → régua → Há 1 hora → Testa → Pulsante → Café e cafeína → Sim → + (1 xícara) → Remédios → Sim → campo do nome (+ digitar) → Sono e rotina → Ruim → Salvar | 14 + digitação |
| Registro retroativo (ontem, 14h–16h) | Registrar crise → régua → Outro horário → data (≈2) → hora (≈2) → Já passou → Outro horário → data do término (≈2, necessária na prática, ver UX-04) → hora do término (≈2) → Salvar | ≈14 |
| Ver uma crise | Histórico → linha | 2 |
| Corrigir a intensidade | Histórico → linha → Editar → régua → Salvar | 5 |
| Excluir | Histórico → linha → Excluir crise → Excluir | 4 |
| Filtrar por um dia | Histórico → dia no calendário → rolar até a lista | 2 + rolagem (ver UX-12) |
| Exportar backup | Ajustes → Exportar backup → folha do iOS | 2 + iOS |

O caminho mínimo bate com o `PLAN.md`. O custo real do terceiro toque é de alcance, não de quantidade (UX-03).

## 4. Contraste dos pares principais

Calculado a partir de `src/styles/tokens.css`. AA exige 4,5:1 para texto normal, 3:1 para texto grande (≥ 24 px ou ≥ 18,7 px em negrito) e para limites e estados de componentes.

| Par | Uso | Escuro | Claro |
|---|---|---|---|
| `--ink` / `--room` | texto principal | 12,56 ok | 12,91 ok |
| `--ink-soft` / `--room` | texto secundário | 6,76 ok | 5,21 ok |
| `--ink-soft` / `--wall` | texto em grupos | 5,91 ok | 5,68 ok |
| `--ink-faint` / `--room` | abas inativas (11 px), "opcional", ticks de gráfico, dicas | **4,13 falha** | **3,35 falha** |
| `--ink-faint` / `--wall` | "Opcional" nas seções recolhidas | **3,61 falha** | **3,65 falha** |
| `--lamp-ink` / `--lamp` | botão principal, chip selecionado | 9,54 ok | 9,54 ok |
| "Salvar"/"Editar" (`.btn-text-strong`) / `--room` | ação do topo | 9,00 ok (`--lamp`) | **3,73 falha** (`--focus`) |
| `--danger` / `--danger-wall` | Excluir, Apagar | 5,93 ok | 4,81 ok |
| `--room` / `--ink` | toast | 12,56 ok | 12,91 ok |
| `--seam` / `--room` | borda de campo e chip | **1,54 falha** | **1,24 falha** |
| tick da régua apagado (`--ink-soft` a 22%) | números 0–10 | **1,52 falha** | **1,34 falha** |
| segmento apagado (`--iN` a 22%) / `--room` | régua sem escolha | **1,21–1,83 falha** | **1,09–1,42 falha** |
| número no badge, intensidade 7 | lista, calendário | 6,09 ok | **4,35 falha** |
| número no badge, intensidade 8 / 9 / 10 | lista, calendário | **3,26 / 3,86 / 4,48 falha** | 4,70 / 5,79 / 7,06 ok |
| `--i0`…`--i6` / `--room` | marcas de intensidade | 6,42–11,74 ok | **1,47–2,87 falha** |
| `--lamp` / `--room` | chip selecionado (estado) | 9,00 ok | **1,48 falha** |
| foco (`--focus`) / `--room` | anel de foco | 9,00 ok | 3,73 ok (≥ 3) |

## 5. Problemas encontrados

Severidade: **Crítica** impede a tarefa ou perde dados sem aviso; **Alta** compromete o fluxo principal, a integridade do registro ou a acessibilidade de uma ação destrutiva; **Média** atrapalha de forma recorrente ou reprova WCAG AA; **Baixa** é polimento.

Nenhum problema crítico foi encontrado.

### Alta

#### UX-01 — A régua muda a intensidade durante a rolagem da página
- **Tela:** Registrar e Editar.
- **Descrição:** `onPointerDown` grava o valor imediatamente (`src/ui/components/IntensityScale.tsx`, linhas 68–72). Com `touch-action: pan-y`, um gesto vertical que começa sobre a régua rola a página **e** define a intensidade pelo ponto de contato. A régua ocupa a largura toda no topo do formulário (350×76 px em 390 px), justo onde o polegar apoia para rolar. Na edição, o valor salvo é trocado sem o usuário ver, porque a página já rolou para baixo.
- **Evidência:** script `s9_scrollruler.mjs`: antes `aria-valuetext="Não escolhida"`; depois de um toque com arrasto vertical de 300 px (página rolou 454 px), `aria-valuetext="8, Forte"`.
- **Sugestão:** confirmar o valor só quando o gesto for um toque ou um arrasto horizontal. Em `pointerdown`, guardar `x/y` iniciais e o valor anterior. Em `pointermove`, só entrar em modo arrasto se `|dx| > 6` e `|dx| > |dy|`. Em `pointerup` sem arrasto, aplicar `valueAt(x)`. Em `pointercancel` (o navegador assumiu a rolagem), restaurar o valor anterior.

#### UX-02 — Números 0–10 e segmentos apagados da régua quase invisíveis
- **Tela:** Registrar e Editar, nos dois temas, pior no claro.
- **Descrição:** `.scale-tick` fica dentro de `.scale-seg`, que tem `opacity: 0.22` quando apagado (`src/styles/components.css`, linhas 358–384). Os números herdam a opacidade. Antes da primeira escolha, todos os 11 números ficam a 1,3–1,5:1. Depois, os que estão acima do valor também. Os segmentos apagados ficam a 1,1–1,8:1 do fundo. É o controle central do app, usado por alguém que pode estar com a visão turva.
- **Evidência:** `light-430-vp-form.png` e `dark-390-empty-form.png` (números quase invisíveis); `dark-320-vp-form-i7.png` (8, 9 e 10 apagados); tabela da seção 4.
- **Sugestão:** tirar o número de dentro do segmento (ex.: `<span class="scale-tick">` como irmão, num grid próprio abaixo da trilha) e deixá-lo sempre em `--ink-soft` (≥ 5,2:1). Para o estado apagado, trocar `opacity` por cor misturada, `background: color-mix(in srgb, var(--ic) 30%, var(--room))`, mais um contorno `box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ic) 70%, var(--room))` para cada segmento ter limite visível. A metáfora "apagado → aceso" continua.

#### UX-03 — "Salvar" fora da zona do polegar
- **Tela:** Registrar e Editar.
- **Descrição:** o formulário esconde a barra inferior. As duas saídas são "Salvar" no canto superior direito (390×844: y = 4–52 px) e "Salvar crise" no fim da página (y ≈ 1.653 px num documento de 1.761 px). Com uma mão, deitado ou no escuro, o terceiro toque do caminho mínimo pede esticar o polegar até o canto oposto ou rolar a página inteira. O `PLAN.md` justifica a barra com botão central justamente para manter o registro "no alcance do polegar".
- **Evidência:** medição em `s4_flows.mjs`; `dark-390-empty-form.png`.
- **Sugestão:** fixar o botão principal embaixo. Ex.: `.form-submit { position: sticky; bottom: 0; padding: 12px 0 calc(var(--safe-bottom) + 12px); background: var(--room-veil); backdrop-filter: blur(18px); }` (`src/styles/screens.css`), com o rótulo "Salvar crise" e o mesmo `btn-lamp`. Manter "Salvar" no topo é opcional. Com isso, o caminho mínimo fica todo na metade de baixo da tela: Registrar (barra) → régua → Salvar (rodapé). Avaliar também subir a régua para mais perto do centro em telas altas.

#### UX-04 — Registro retroativo grava duração errada sem avisar
- **Tela:** Registrar.
- **Descrição:** ao escolher "Outro horário" no início e mudar a data para ontem, a "Data do término" continua com a data de hoje (`draftFrom`, `endDate: toLocalDate(now)` em `src/ui/screens/EpisodeForm.tsx`). Quem informa só a hora do término (o natural para uma crise de 2 h) salva uma crise de 26 h. A validação aceita até 14 dias, e o formulário não mostra a duração calculada.
- **Evidência:** `s10_retro.mjs`: início 16/12 14:00, término informado 16:00 (data não alterada: 17/12). Toast "Crise registrada"; Início mostra "Ontem, 14:00 · Durou 1 dia 2h". Captura `retro-form.png`.
- **Sugestão:** (1) ao abrir o término personalizado, preencher `endDate` com a data do início e mantê-la sincronizada enquanto o usuário não a editar; (2) mostrar abaixo dos campos uma linha calculada, "Duração: 2h" (classe `.resolved`, já usada para o início); (3) se a duração passar de 24 h, mostrar aviso não bloqueante: "A crise durou mais de 1 dia. Confira a data do término."

#### UX-05 — Diálogo "Apagar todos os dados?" anunciado com o título errado
- **Tela:** Ajustes.
- **Descrição:** `ConfirmDialog` usa `id="dialog-title"` fixo (`src/ui/components/Dialog.tsx`). Ajustes renderiza dois diálogos (substituir e apagar), então há dois elementos com o mesmo id e `aria-labelledby` resolve para o primeiro. O leitor de tela anuncia "Substituir todos os dados?" ao abrir o diálogo de apagar tudo, a ação mais destrutiva do app.
- **Evidência:** `s4_flows.mjs`: `[id="dialog-title"]` → `['Substituir todos os dados?', 'Apagar todos os dados?']`; `ariaSnapshot` do diálogo aberto: `dialog "Substituir todos os dados?"` com `heading "Apagar todos os dados?"`.
- **Sugestão:** gerar o id por instância com `useId()` de `preact/hooks` e usá-lo no `aria-labelledby` e no `<h2>`. Considerar também `aria-describedby` apontando para `.dialog-text`.

### Média

#### UX-06 — Rótulo "Registrar crise" quebra em duas linhas e encosta na borda
- **Tela:** barra inferior, todas as telas.
- **Descrição:** cada aba tem 1/5 da largura (61 px em 320, 75 px em 390). "Registrar crise" quebra em 320 e 375 px (iPhone SE 1ª–3ª geração, sem área segura inferior). A segunda linha termina exatamente na borda da tela (320×568: base do rótulo em y = 568). Em 390 px cabe numa linha, mas fica 3 px abaixo dos outros rótulos. O `PLAN.md` fala em aba "Registrar".
- **Evidência:** `dark-320-vp-home.png`, `light-375-vp-home.png`, `dark-375-vp-history.png`; medição em `s3_targets.mjs` (altura do rótulo 32 px vs 16 px).
- **Sugestão:** em `src/ui/components/TabBar.tsx`, linha 44, mostrar "Registrar" e pôr `aria-label="Registrar crise"` no link. Em `.tab span`, usar `white-space: nowrap`. Alinhar a base do rótulo central com as demais (o `margin-top: -26px` do `.lamp-button` empurra o texto).

#### UX-07 — Texto em `--ink-faint` abaixo de 4,5:1
- **Tela:** barra inferior (abas inativas, 11 px), Registrar ("opcional", "Opcional" das seções), Análises (eixos dos gráficos, 12 px), dicas de campo e placeholders.
- **Descrição:** `--ink-faint` dá 4,13:1 (escuro) e 3,35:1 (claro) sobre `--room`, e 3,6:1 sobre `--wall`. São justamente os textos menores do app, e os rótulos das abas são a navegação principal.
- **Evidência:** seção 4; `dark-390-empty-home.png` (abas "Histórico", "Análises", "Ajustes").
- **Sugestão:** em `tokens.css`, escuro `--ink-faint: #849c8f` (5,38 sobre room, 4,70 sobre wall); claro `--ink-faint: #53695e` (4,97 e 5,42). O ativo continua diferenciado por `--ink` e peso. Se a diferença ficar pequena demais, usar `--ink-soft` nas abas inativas e marcar a ativa com peso 700 e um traço de 3 px acima do ícone.

#### UX-08 — "Salvar" e "Editar" no tema claro reprovam contraste
- **Tela:** Registrar, Editar, Detalhe (tema claro).
- **Descrição:** `.btn-text-strong` usa `--focus` (#b0651f) no claro: 3,73:1 sobre `--room`, para texto de 17 px em negrito (não conta como texto grande).
- **Evidência:** `light-375-vp-form-i7.png`; seção 4.
- **Sugestão:** em `components.css` (regras `:root[data-theme='light'] .btn-text-strong` e a equivalente em `prefers-color-scheme`), usar um tom mais escuro da luminária, `#8a4a12` (5,75:1). `--focus` pode continuar como cor do anel.

#### UX-09 — Número dentro do badge de intensidade com contraste insuficiente
- **Tela:** Histórico (linhas e dias do calendário), Início (última crise), Detalhe.
- **Descrição:** no escuro, intensidades 8, 9 e 10 usam texto claro `#fff5f0` sobre `--i8/9/10`: 3,26 / 3,86 / 4,48:1 para números de 15–17 px em negrito. No claro, a intensidade 7 usa texto escuro sobre `#cf573c`: 4,35:1. O número é a pista que não depende de cor, então precisa ser o mais legível.
- **Evidência:** seção 4; `dark-375-vp-history.png` (dia 10 em coral).
- **Sugestão:** no escuro, `[data-i='8'] { --ic-ink: var(--i-ink-dark) }` (5,14:1); `--i9: #d6606a` com texto escuro (4,92:1); `--i10: #b03c74` com texto claro (5,23:1). No claro, `--i7: #d45f43` com texto escuro (4,73:1). Conferir de novo a progressão de luminosidade da escala depois do ajuste.

#### UX-10 — Anel de foco cortado em linhas agrupadas
- **Tela:** Histórico (linhas de crise), Início (última crise), Registrar (seções recolhidas).
- **Descrição:** `.group` e `.disclosures` têm `overflow: hidden`, e o foco usa `outline-offset: 2px`. O anel das linhas `.ep-row` e dos botões `.disclosure-btn` é cortado e só aparece um traço na borda inferior.
- **Evidência:** `focus-dark-eprow.png`, `focus-light-disclosure.png`.
- **Sugestão:** em `components.css`, `.group :focus-visible, .disclosures :focus-visible { outline-offset: -3px; border-radius: inherit; }`, ou trocar o `overflow: hidden` por `border-radius` no primeiro e no último filho.

#### UX-11 — No calendário, o número no círculo colorido é o dia, não a intensidade
- **Tela:** Histórico.
- **Descrição:** no resto do app, círculo colorido com número é sempre a intensidade (`IntensityBadge`). No calendário, o mesmo desenho mostra o dia do mês. "10" em coral pode ser lido como "intensidade 10", e não há legenda dizendo que a cor é a maior intensidade do dia.
- **Evidência:** `dark-375-vp-history.png` (dias 2, 6, 7, 10 e 14 preenchidos).
- **Sugestão:** em `.cal-day.has-ep`, manter o número do dia em `--ink` e marcar a intensidade com um anel (`box-shadow: inset 0 0 0 3px var(--ic)`) ou uma barra inferior de 4 px, como `.ep-bar`. Adicionar uma legenda curta abaixo da grade: "Cor: maior intensidade do dia." A visão geral continua visível e a régua passa a ser a única linguagem para intensidade.

#### UX-12 — Tocar num dia do calendário não mostra o resultado
- **Tela:** Histórico.
- **Descrição:** o calendário ocupa a primeira tela inteira. Ao tocar num dia, a lista filtrada fica abaixo da dobra e atrás da barra inferior. O único retorno visível é o anel no dia e a pílula do filtro.
- **Evidência:** `flow-6-history-day-tapped.png` (375×667): primeira linha da lista em y = 617, e a barra inferior começa em 607.
- **Sugestão:** depois de `onSelect`, rolar até `.result-line` (`scrollIntoView({ block: 'start' })`, sem `smooth` com movimento reduzido), ou mostrar as crises do dia logo abaixo do calendário. Avaliar um calendário mais compacto (células de 40 px de altura em vez de quadradas) para a lista aparecer na primeira tela.

#### UX-13 — Nenhum aviso ao registrar com outra crise em andamento
- **Tela:** Registrar, Início.
- **Descrição:** com uma crise em andamento, tocar de novo em "Registrar crise" abre um formulário vazio, sem menção à crise aberta. Quem esqueceu que já registrou (situação provável com dor) cria duplicatas que distorcem contagens e análises.
- **Evidência:** `s6_misc.mjs`: o formulário não contém "andamento"; o Início passou a mostrar "2 crises em andamento" com dois cartões idênticos (`misc-two-ongoing.png`).
- **Sugestão:** em `EpisodeForm`, quando `!isEdit && store.episodes.some(e => e.ongoing)`, mostrar no topo um aviso com a crise aberta ("Crise em andamento desde 22:30, intensidade 6") e duas ações: "A dor passou" (encerra e volta ao Início) e "Registrar outra". Não bloquear.

#### UX-14 — Botão "Abrir" do gráfico some antes de ser tocado
- **Tela:** Análises → Intensidade de cada crise.
- **Descrição:** ao tocar num ponto, a leitura mostra "Abrir". Mas `Scrub` limpa a seleção em `onBlur` (`src/ui/components/charts.tsx`, linha 109). Ao tocar no botão, a área do gráfico perde o foco, a leitura volta ao texto padrão e o botão desaparece antes do clique. Pelo teclado, o botão também some ao sair do gráfico. Além disso, ele mede 35×22 px.
- **Evidência:** `s8_chart2.mjs`: depois do toque em "Abrir", a URL continua `#/analises` e a leitura volta a "Toque no gráfico para ver cada crise". No Safari real, o foco ao tocar pode se comportar de outro jeito, mas teclado e Chromium falham.
- **Sugestão:** não limpar a seleção no `blur` quando `relatedTarget` estiver dentro do `<figure>` (ou simplesmente não limpar no `blur`). Dar ao botão `min-height: 44px` e padding horizontal, e chamá-lo de "Ver crise".

#### UX-15 — Tema claro: cores de intensidade e estado selecionado com pouco contraste
- **Tela:** Início (faixa de 30 dias), Histórico (calendário), formulário (chips), tema claro.
- **Descrição:** intensidades 0–6 ficam entre 1,47 e 2,87:1 do fundo. Na faixa de 30 dias, um dia leve (`--i1`) fica a 1,18:1 de um dia vazio (`--seam`) e só a matiz os separa. O chip selecionado (`--lamp`) fica a 1,48:1 do fundo. O número protege badges e calendário, mas a faixa de 30 dias não tem número.
- **Evidência:** seção 4; `light-375-vp-home.png`.
- **Sugestão:** no claro, dar às células com crise da `DayStrip` um contorno de 1,5 px em `--ink-soft`, ou desenhar os dias vazios como traços finos (2 px de altura) em vez de blocos: a presença passa a ser forma, não só cor. Nos chips selecionados do claro, adicionar `border-color: var(--focus)` (3,73:1).

#### UX-16 — Risco de perda no Safari descrito de forma incompleta
- **Tela:** Ajustes (Armazenamento), Início (dica de instalação).
- **Descrição:** no Safari do iPhone (fora do app instalado), o WebKit pode apagar armazenamento de sites que o usuário não visita por 7 dias de uso do navegador (política documentada pelo WebKit; apps adicionados à Tela de Início ficam de fora). O texto atual diz apenas "Pode ser limpo pelo sistema se faltar espaço". A dica de instalação diz que os dados do Safari e do app são separados, mas não que os registros feitos no Safari não passam para o app instalado.
- **Evidência:** `PERSIST_TEXT['best-effort']` em `src/ui/screens/Settings.tsx`; `InstallHint.tsx`. Não reproduzível no Chromium: depende da política do WebKit e precisa ser confirmado num iPhone.
- **Sugestão:** quando `isIos() && !isStandalone()`, mostrar em Ajustes e no Início (uma vez, dispensável): "No Safari, o iPhone pode apagar estes dados se você ficar alguns dias sem abrir o site. Instale na Tela de Início e, se já registrou aqui, exporte um backup e importe no app." Em Ajustes, trocar o texto de status por um que diga em que modo o app está (Safari ou app instalado).

### Baixa

#### UX-17 — Alvos de toque abaixo de 44 px
- **Telas e medidas (390 px):** "Ver análises" (Início) 85×20; "Limpar filtros" (Histórico) 94×22; "Exportar os dados atuais antes" (diálogo de substituir) 244×25; opções do seletor de período em Análises 85×42; selects de filtro 181×42 e 214×42 (dentro de uma pílula de 44); dias com crise no calendário 42×42 (40×40 em 320 px, sem espaço entre si); "Abrir" do gráfico 35×22. Todos passam no mínimo de 24 px da WCAG 2.5.8, mas não nos 44 pt do iOS.
- **Evidência:** `s3_targets.mjs`, `s11.mjs`.
- **Sugestão:** `.link-btn` e `.total-line a` com `display: inline-flex; min-height: 44px; align-items: center`; `.segment` e `.pill-select select` com `min-height: 44px`; nos dias, manter o círculo visual menor e dar 44 px de área ao botão.

#### UX-18 — Vocabulário inconsistente
- **Descrição:** "Observações" nomeia duas coisas diferentes: o campo de texto livre do formulário e a seção de frases geradas em Análises. O formulário e o detalhe dizem "Remédios"; Análises diz "Medicamentos" (`INSIGHT_GROUP_LABELS.medication`). O nome do remédio aparece em minúsculas nas Análises ("remédio c"), diferente do que foi digitado. O nome do app e o rótulo da Tela de Início estão em inglês ("Headache Tracker", "Headache") num app todo em pt-BR.
- **Evidência:** `dark-390-data-analysis.png`, `src/domain/insights.ts` (linhas 32 e 261), `index.html` (`apple-mobile-web-app-title`).
- **Sugestão:** renomear a seção de Análises para "O que aparece nos seus registros" e manter "Observações" para o texto livre. Usar "Remédios" em todo o app. Comparar nomes de remédio sem diferenciar maiúsculas, mas exibir a grafia mais usada. Decidir com o dono do produto um nome em português para a Tela de Início (ex.: "Dor de cabeça" ou "Diário de dor").

#### UX-19 — Observações: regras de amostra diferentes do PLAN e comparações frágeis
- **Descrição:** a linguagem não sugere causa nem diagnóstico (busca por "gatilho", "causa", "provoca", "devido", "associado", "piora" em `src/`: só aparecem no comentário de regras e no aviso). Mas há três desvios: (a) "Outras fontes de cafeína … aparecem em 1 dos 28 registros do período" usa como denominador todos os registros, não os informados, e aparece com 1 ocorrência, contra a regra "nenhuma observação com menos de 5 registros informativos"; (b) o remédio mais registrado exige só 3 registros (`MIN_GROUP_SAMPLE`); (c) comparações de intensidade com grupos de 3 ("6,3 nas crises com café (11) e 5,7 nas sem café (7)") colocam lado a lado diferenças pequenas que convidam a uma leitura causal. O aviso fixo aparece só no topo de uma lista de 14 frases.
- **Evidência:** `dark-390-data-analysis.png`; `src/domain/insights.ts`, linhas 153–161 e 263.
- **Sugestão:** aplicar `MIN_INSIGHT_SAMPLE` às duas frases e usar "com essa informação" como denominador. Mostrar comparações só com ≥ 5 registros por grupo. Repetir uma linha curta do aviso no fim da seção ("São contagens dos seus registros, não indicam causa.").

#### UX-20 — Toast é a superfície mais clara do tema escuro e some rápido
- **Descrição:** `.toast` usa `background: var(--ink)` (#DCE8E0), uma placa quase branca de 350×70 px que aparece logo depois de salvar. É o momento em que a pessoa com fotofobia está olhando a tela, e contradiz o conceito "quarto escuro". Mensagens de sucesso somem em 2,8 s (ex.: "Crise registrada. Marque quando a dor passar.").
- **Evidência:** `flow-2-home-ongoing.png`.
- **Sugestão:** `background: var(--wall-strong); color: var(--ink); border: 1px solid var(--seam)` com o ícone em `--lamp`; duração de 4–5 s para sucesso e erros persistentes até tocar.

#### UX-21 — Rótulo "média" do gráfico encoberto pelos pontos
- **Descrição:** o texto "média 6" é desenhado antes dos pontos e fica coberto por eles ("nédia ʋ" no tema claro).
- **Evidência:** `light-430-vp-analysis.png`.
- **Sugestão:** em `IntensityChart`, desenhar o `<g>` da média depois dos `<circle>`, ou posicioná-lo à direita (`text-anchor="end"` em `width - padR`), onde há menos pontos.

#### UX-22 — Quebras de linha e desalinhamentos
- **Descrição:** (a) Início: "Crises em 30 dias" e "Intensidade média" quebram em duas linhas e "Crises em 7 dias" não, então os números 1 / 11 / 6,1 ficam em alturas diferentes (`dark-390-data-home.png`); (b) Análises em 320 px: "12 meses" quebra dentro do seletor (`dark-320-vp-analysis.png`); (c) Histórico: "23:05–00:05 (+1 dia)" quebra no meio; (d) Análises: "quarta-feira" e "(0h–6h)" quebram no hífen.
- **Sugestão:** (a) `.figure { display: grid; grid-template-rows: auto 1fr; } .figure dd { align-self: end; }` ou rótulos mais curtos ("7 dias", "30 dias", "Média"); (b) "1 ano"; (c, d) `white-space: nowrap` em `.ep-time` e nas faixas de horário.

#### UX-23 — Textos de estado fora de contexto
- **Descrição:** (a) Análises sem nenhum registro mostra o seletor de período e "Nenhuma crise neste período.", como se o problema fosse o período (`light-390-empty-analysis.png`); (b) Ajustes → "Instalar no iPhone" mostra "Abra este endereço no Safari" mesmo com o app já instalado; (c) toast "Término registrado. Duração: 0min"; (d) cartão em andamento repete "Começou agora / Começou hoje às 22:30".
- **Sugestão:** (a) com `episodes.length === 0`, esconder o seletor e dizer "Os números aparecem depois do primeiro registro."; (b) com `isStandalone()`, trocar a seção por "App instalado. Abra sempre pelo ícone."; (c) "menos de 1 min"; (d) linha principal "Há 12 min" ou "Agora mesmo" e secundária "Desde 22:30".

#### UX-24 — "Opcional" repetido sete vezes no formulário
- **Descrição:** "opcional" ao lado de "Onde dói", "Como é a dor" e "Mais detalhes", mais o texto "Preencha só o que quiser", mais "Opcional" em cada uma das cinco seções recolhidas. Repetição sem informação nova.
- **Evidência:** `dark-390-empty-form.png`.
- **Sugestão:** manter o aviso uma vez ("Só a intensidade é necessária. O resto é opcional.") logo abaixo da régua. Nas seções recolhidas, mostrar o resumo só quando houver algo preenchido.

#### UX-25 — Navegação pouco anunciada para tecnologias assistivas e movimento via JS
- **Descrição:** ao trocar de tela, o foco não vai para o novo título e `document.title` continua "Headache Tracker", então o VoiceOver não anuncia a nova tela. Ao abrir o formulário, o foco cai no `body` porque a barra de abas é removida. O seletor de período (`role="radiogroup"`) não responde às setas. Na validação, `scrollIntoView({ behavior: 'smooth' })` ignora `prefers-reduced-motion` (o CSS só neutraliza animações e transições, confirmado: 0,001 s).
- **Sugestão:** em `useRoute`, depois da troca, focar o `h1` da tela (`tabIndex={-1}`) e atualizar `document.title` ("Histórico · Headache Tracker"). Setas e foco itinerante no `.segmented`. Usar `behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`.

#### UX-26 — Bordas de campos e chips quase invisíveis
- **Descrição:** `--seam` como borda de `.input`, `.stepper`, `.chip` e `.pill` dá 1,54:1 (escuro) e 1,24:1 (claro). O rótulo identifica o campo, mas o limite do campo de texto e dos chips não selecionados fica fraco, sobretudo no claro.
- **Sugestão:** criar `--edge` para limites de controles: escuro `#5b7a6c` (3,35:1), claro `#6c8579` (3,35:1). Manter `--seam` só para divisores.

#### UX-27 — Seletor de período com estado selecionado discreto e fora da linguagem do app
- **Descrição:** em Análises, o segmento ativo usa `--wall-strong` sobre `--wall` (≈ 1,1:1) com borda `--seam`. Em todo o resto do app, a seleção é a luz da luminária (chips em `--lamp`).
- **Evidência:** `light-430-vp-analysis.png`.
- **Sugestão:** usar o mesmo estado dos chips (`--lamp` / `--lamp-ink`) ou um sublinhado de 3 px em `--lamp`. Assim "selecionado" tem uma única aparência no app.

#### UX-28 — Leitura vazia da régua parece um placeholder quebrado
- **Descrição:** antes da escolha, o número grande mostra um traço fino "–" (peso 300, 68 px) sobre uma linha, desalinhado do texto "Toque na régua para escolher".
- **Evidência:** `dark-390-empty-form.png`, `light-430-vp-form.png`.
- **Sugestão:** no estado vazio, esconder `.scale-number` e mostrar só a instrução em `--fs-heading` com `--ink`, por exemplo "Quanto dói agora? Toque na régua."

## 6. Melhorias priorizadas

1. **Régua confiável e legível** (UX-01, UX-02): gesto de rolagem não altera o valor; números 0–10 sempre legíveis; segmentos apagados com contorno.
2. **Salvar no polegar** (UX-03): botão "Salvar crise" fixo no rodapé do formulário.
3. **Datas coerentes no registro retroativo** (UX-04): término herda a data do início, prévia de duração e aviso acima de 24 h.
4. **Rótulos acessíveis dos diálogos** (UX-05): `useId()` no `ConfirmDialog`.
5. **Contraste de texto** (UX-07, UX-08, UX-09): ajustes em `tokens.css` e `components.css` (valores verificados na seção 5).
6. **Barra inferior em iPhone SE** (UX-06): "Registrar" + `aria-label`.
7. **Prevenir duplicatas** (UX-13): aviso de crise em andamento no formulário.
8. **Histórico mais legível** (UX-11, UX-12): o calendário não reaproveita o desenho de badge e o toque num dia leva à lista.
9. **Foco visível completo** (UX-10) e **navegação anunciada** (UX-25).
10. **Comunicação de risco no Safari** (UX-16), confirmada num iPhone real.
11. **Gráfico "Abrir"** (UX-14) e rótulo da média (UX-21).
12. **Polimento de linguagem e estados** (UX-18 a UX-24, UX-26 a UX-28).

Sugestão de direção, sem urgência: os três números do Início ("Crises em 7 dias / 30 dias / Intensidade média") são o tratamento padrão de número grande com rótulo pequeno, a parte mais "de template" da tela. Integrá-los à legenda da faixa de 30 dias, que é o elemento próprio do app (ex.: "11 dias com crise · média 6,1 · 1 nesta semana" logo acima da faixa), reduziria repetição e reforçaria a régua como linguagem única.

## 7. Pontos fortes a manter

- **Identidade visual própria e coerente com o tema.** Verde-musgo profundo, sem branco puro, e uma única luz quente (`--lamp`) para ação e seleção. Evita os padrões comuns (creme com terracota, preto com verde-ácido, kit de cards SaaS). O tema escuro é o desenho principal, como deve ser para quem tem fotossensibilidade.
- **A régua de dor como elemento memorável.** Segmentos que acendem do frio ao quente, número grande, palavra âncora ("Moderada", "Forte") e extremos "Sem dor / Pior possível". A mesma escala reaparece na barra lateral das linhas, na faixa de 30 dias, nos pontos do gráfico e nos badges. A cor nunca é a única pista: o número está sempre presente.
- **Tipografia funcional.** Atkinson Hyperlegible Next numa única família, hierarquia por peso e tamanho, números tabulares, zero cortado que evita confundir 0 e O. Campos com 17 px, o que evita o zoom do iOS.
- **Caminho mínimo de 3 toques e fim em 1 toque.** Padrões certos ("Agora", "Ainda estou com dor"), detalhes recolhidos, prévia "Hoje, 22:26" do horário resolvido, validação que foca a régua com mensagem clara ("Escolha a intensidade de 0 a 10.").
- **Proteções sensatas contra erro.** Descartar com confirmação só se algo mudou; excluir com confirmação que cita data e hora; apagar tudo exige digitar "apagar"; foco inicial no botão seguro; importação com prévia (novas, atualizadas, ignoradas) e erro que diz o que fazer ("Escolha um arquivo exportado em Ajustes → Exportar backup.") e que nada mudou.
- **Transparência sobre os dados.** Linha com cadeado no Início vazio, seção "Onde ficam seus dados" em Ajustes, aviso de backup no Início, alerta de que o backup contém dados de saúde, separação Safari/app explicada.
- **Linguagem de Análises descritiva.** Toda frase traz a contagem que a sustenta, só conta registros informados e há aviso explícito de que não indica causa nem substitui avaliação médica. Nenhum termo causal no código da interface.
- **Acessibilidade de base bem feita.** Régua com `role="slider"`, `aria-valuetext` e teclado (setas, Home/End, PageUp/Down); badges com texto para leitor de tela; gráficos com tabela equivalente e leitura em `aria-live`; dias do calendário com rótulos completos; `<dialog>` nativo; `prefers-reduced-motion` respeitado no CSS; anel de foco espesso em cor de destaque; sem overflow horizontal em 320, 375 e 430 px.
- **Movimento contido.** Só a entrada do formulário, o diálogo e o toast se movem, sempre em resposta a uma ação, como pede o `frontend-design`.
