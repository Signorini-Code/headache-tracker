# Formato do arquivo de backup — Headache Tracker

> **Atenção:** o backup contém dados pessoais de saúde. Guarde em local seguro. Nunca versione
> arquivos de backup reais (o `.gitignore` bloqueia `headache-tracker-backup-*.json`).

- **Nome do arquivo:** `headache-tracker-backup-AAAA-MM-DD.json` (data local da exportação)
- **Codificação:** UTF-8, JSON com indentação de 2 espaços
- **Tamanho máximo aceito na importação:** 30 MB, até 20.000 registros. O app avisa na exportação
  se o arquivo gerado passar do limite de importação.

## Estrutura (esquema v1)

```json
{
  "format": "headache-tracker-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-17T21:00:00.000Z",
  "app": { "name": "Headache Tracker", "version": "1.0.0" },
  "description": "Backup do Headache Tracker. Contém dados pessoais de saúde...",
  "settings": { "theme": "system" },
  "episodeCount": 1,
  "episodes": [ { "...": "ver abaixo" } ]
}
```

| Campo | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `format` | `"headache-tracker-backup"` | sim | Identificação do formato. Outros valores são rejeitados. |
| `schemaVersion` | inteiro | sim | Versão do esquema. Mais nova que a do app → rejeitado. Mais antiga → migrada. |
| `exportedAt` | ISO 8601 (UTC) | sim | Momento da exportação. |
| `app` | objeto | não | Nome e versão do app que exportou (informativo). |
| `description` | texto | não | Lembrete legível para quem abrir o arquivo (informativo). |
| `settings.theme` | `"system" \| "light" \| "dark"` | não | Aplicado apenas ao **substituir**. Inválido → ignorado com aviso. |
| `episodeCount` | inteiro | não | Informativo; a importação usa o tamanho real de `episodes`. |
| `episodes` | lista | sim | Registros de crises (abaixo). |

### Episódio

Datas do episódio usam **hora local sem fuso** (`AAAA-MM-DDTHH:mm`), como num diário: o dia e o
horário não mudam se a pessoa viajar. Horários aproximados usam `HH:mm`. `null` = "não informado"
(diferente de `false`, que significa "não").

| Campo | Tipo | Regras |
|---|---|---|
| `id` | texto | 1–64 caracteres `[A-Za-z0-9_-]`; único no arquivo |
| `createdAt`, `updatedAt` | ISO 8601 com fuso (`Z` ou `±hh:mm`) | data real (ano 1900–2200), hora ≤ 23, minutos e segundos ≤ 59, fuso ≤ ±23:59; `updatedAt` decide qual versão vence na mesclagem (comparado como instante) |
| `startAt` | `AAAA-MM-DDTHH:mm` | data real válida (ano 1900–2200); no máximo 2 dias à frente do relógio do aparelho na importação |
| `endAt` | `AAAA-MM-DDTHH:mm` ou `null` | ≥ `startAt`; duração ≤ 14 dias; no máximo 2 dias à frente do relógio na importação |
| `ongoing` | booleano | `true` exige `endAt: null` |
| `intensity` | inteiro 0–10 | obrigatório |
| `locations` | lista de `frontal`, `temporal_right`, `temporal_left`, `behind_eyes`, `top`, `nape`, `diffuse`, `other` | sem repetição |
| `locationOther` | texto ≤ 200 | só mantido se `other` estiver em `locations` |
| `painTypes` | lista de `pressure`, `throbbing`, `stabbing`, `tightening`, `other` | |
| `painTypeOther` | texto ≤ 200 | só mantido se `other` estiver em `painTypes` |
| `notes` | texto ≤ 2000 | |
| `food.ate` | booleano ou `null` | comeu antes da crise |
| `food.lastMealTime` | `HH:mm` ou `null` | |
| `food.description` | texto ≤ 1000 | |
| `food.categories` | lista de `light_meal`, `heavy_meal`, `bread_pasta`, `sweets`, `dairy`, `processed_meat`, `fried`, `fast_food`, `fruit`, `alcohol`, `other` | |
| `caffeine.coffee` | booleano ou `null` | |
| `caffeine.coffeeCups` | número 0–20 (passo 0,5) ou `null` | |
| `caffeine.coffeeTime` | `HH:mm` ou `null` | |
| `caffeine.otherSources` | lista de `tea`, `soda`, `energy_drink`, `other` | |
| `factors.sleepQuality` | `bad`, `ok`, `good` ou `null` | |
| `factors.sleepHours` | número 0–24 (passo 0,5) ou `null` | |
| `factors.water` | `low`, `medium`, `high` ou `null` | |
| `factors.stress` | `low`, `medium`, `high` ou `null` | |
| `factors.exercise` | booleano ou `null` | |
| `factors.screens` | booleano ou `null` | tempo prolongado em telas |
| `medication.taken` | booleano ou `null` | |
| `medication.items` | lista (≤ 10) de `{ "name": texto ≤ 200, "time": "HH:mm" \| null }` | itens sem nome são descartados |

Blocos opcionais (`food`, `caffeine`, `factors`, `medication`) ausentes recebem valores padrão.
Campos presentes com tipo errado fazem o arquivo ser rejeitado. Chaves desconhecidas são
descartadas. Caracteres de controle e de direção de texto (U+202A–U+202E, U+2066–U+2069) são
removidos dos textos.

Durações e dias são calculados pelos componentes da data e hora de parede, sem passar pelo fuso
do aparelho: o mesmo arquivo dá os mesmos resultados em qualquer fuso, inclusive em dias de
horário de verão.

## Regras de importação

1. O arquivo é lido como texto e interpretado com `JSON.parse` (nunca executado).
2. Formato, versão e **todos** os registros são validados antes de qualquer gravação. Um único
   registro inválido rejeita o arquivo inteiro, com a lista dos problemas (registro e campo).
3. **Mesclar:** mesmo `id` → fica a versão com `updatedAt` mais recente (comparado como instante,
   então `Z` e `-03:00` funcionam juntos); `id` diferente com o
   mesmo conteúdo (início, término, intensidade, locais, tipos e observações) → ignorado como
   duplicado. Nenhum registro local é apagado. Reimportar o mesmo arquivo não muda nada.
4. **Substituir:** apaga os registros atuais e grava os do arquivo; exige confirmação.
5. A gravação acontece em **uma única transação** do IndexedDB. Se algo falhar, nada muda.

## Versionamento e migrações

- A versão do esquema do backup acompanha a versão do modelo de dados (`DATA_SCHEMA_VERSION`).
- Para criar a versão 2: incrementar `DATA_SCHEMA_VERSION` em `src/storage/db.ts`, adicionar a
  migração do IndexedDB, registrar `MIGRATIONS[1]` em `src/backup/migrations.ts` (transforma um
  arquivo v1 em v2), documentar aqui e cobrir com testes. Backups antigos continuam importáveis.
