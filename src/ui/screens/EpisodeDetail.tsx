import { useState } from 'preact/hooks';
import {
  datePart,
  formatDuration,
  formatElapsed,
  formatLongDate,
  formatNumber,
  formatRelativeDay,
  timePart,
} from '../../domain/datetime';
import { canEndNow, durationMinutes, elapsedMinutes } from '../../domain/episode';
import {
  CAFFEINE_SOURCE_LABELS,
  FOOD_CATEGORY_LABELS,
  intensityLabel,
  LOCATION_LABELS,
  PAIN_TYPE_LABELS,
  SLEEP_LABELS,
  STRESS_LABELS,
  WATER_LABELS,
} from '../../domain/labels';
import type { Episode } from '../../domain/types';
import { useStore } from '../../state/store';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { IntensityBadge } from '../components/IntensityBadge';
import { useToast } from '../components/Toast';
import { saveErrorMessage } from '../errors';
import { goBack, navigate, PATHS } from '../router';

const yesNo = (v: boolean | null) => (v === null ? null : v ? 'Sim' : 'Não');

interface Row {
  label: string;
  value: string | null;
  multiline?: boolean;
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  const filled = rows.filter((r) => r.value);
  if (filled.length === 0) return null;
  return (
    <section class="section detail-group" aria-label={title}>
      <h2 class="section-title">{title}</h2>
      <dl class="group">
        {filled.map((r) => (
          <div key={r.label} class={`kv${r.multiline ? ' kv-multi' : ''}`}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function formatIso(iso: string, now: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  const local = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return `${formatRelativeDay(local, now).toLowerCase()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function EpisodeDetail({ episode: e }: { episode: Episode }) {
  const { deleteEpisode, endEpisodeNow } = useStore();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const d = durationMinutes(e);

  const when = e.endAt
    ? `${timePart(e.startAt)} até ${timePart(e.endAt)}${datePart(e.endAt) !== datePart(e.startAt) ? ` de ${formatLongDate(e.endAt, now)}` : ''}`
    : `Começou às ${timePart(e.startAt)}`;

  const locations = [
    ...e.locations.filter((l) => l !== 'other').map((l) => LOCATION_LABELS[l]),
    ...(e.locations.includes('other') ? [e.locationOther || LOCATION_LABELS.other] : []),
  ].join(', ');
  const types = [
    ...e.painTypes.filter((t) => t !== 'other').map((t) => PAIN_TYPE_LABELS[t]),
    ...(e.painTypes.includes('other') ? [e.painTypeOther || PAIN_TYPE_LABELS.other] : []),
  ].join(', ');

  const coffee =
    e.caffeine.coffee === true
      ? [
          'Sim',
          e.caffeine.coffeeCups !== null ? `${formatNumber(e.caffeine.coffeeCups)} ${e.caffeine.coffeeCups === 1 ? 'xícara' : 'xícaras'}` : '',
          e.caffeine.coffeeTime ? `às ${e.caffeine.coffeeTime}` : '',
        ].filter(Boolean).join(', ')
      : yesNo(e.caffeine.coffee);

  const meds =
    e.medication.taken === true
      ? e.medication.items.length
        ? e.medication.items.map((m) => (m.time ? `${m.name} às ${m.time}` : m.name)).join('\n')
        : 'Sim'
      : yesNo(e.medication.taken);

  const detailGroups = [
    {
      title: 'A dor',
      rows: [
        { label: 'Onde', value: locations || null },
        { label: 'Como', value: types || null },
      ],
    },
    {
      title: 'Alimentação',
      rows: [
        { label: 'Comeu antes', value: yesNo(e.food.ate) },
        { label: 'Última refeição', value: e.food.lastMealTime ? `às ${e.food.lastMealTime}` : null },
        { label: 'Categorias', value: e.food.categories.map((c) => FOOD_CATEGORY_LABELS[c]).join(', ') || null },
        { label: 'O que comeu', value: e.food.description || null, multiline: true },
      ],
    },
    {
      title: 'Café e cafeína',
      rows: [
        { label: 'Café', value: coffee },
        { label: 'Outras fontes', value: e.caffeine.otherSources.map((s) => CAFFEINE_SOURCE_LABELS[s]).join(', ') || null },
      ],
    },
    {
      title: 'Sono e rotina',
      rows: [
        { label: 'Sono', value: e.factors.sleepQuality ? SLEEP_LABELS[e.factors.sleepQuality] : null },
        {
          label: 'Horas dormidas',
          value: e.factors.sleepHours !== null ? `${formatNumber(e.factors.sleepHours)} ${e.factors.sleepHours === 1 ? 'hora' : 'horas'}` : null,
        },
        { label: 'Água', value: e.factors.water ? WATER_LABELS[e.factors.water] : null },
        { label: 'Estresse', value: e.factors.stress ? STRESS_LABELS[e.factors.stress] : null },
        { label: 'Atividade física', value: yesNo(e.factors.exercise) },
        { label: 'Muito tempo em telas', value: yesNo(e.factors.screens) },
      ],
    },
    { title: 'Remédios', rows: [{ label: 'Tomou', value: meds, multiline: true }] },
    { title: 'Observações', rows: [{ label: 'Anotação', value: e.notes || null, multiline: true }] },
  ];
  const anyDetail = detailGroups.some((g) => g.rows.some((r) => r.value));

  const remove = async () => {
    setBusy(true);
    try {
      await deleteEpisode(e.id);
      setConfirm(false);
      toast('Crise excluída');
      navigate(PATHS.history, { replace: true });
    } catch (err) {
      setBusy(false);
      toast(`Não foi possível excluir. ${(err as Error).message ?? ''}`, 'error');
    }
  };

  const endNow = async () => {
    // Passaria do limite de 14 dias: abre a edição já em "Já passou" para informar o término.
    if (!canEndNow(e, new Date())) {
      navigate(PATHS.finish(e.id));
      return;
    }
    setBusy(true);
    try {
      const saved = await endEpisodeNow(e.id);
      toast(`Término registrado. Duração: ${formatElapsed(durationMinutes(saved))}`);
    } catch (err) {
      toast(saveErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="screen">
      <header class="nav-bar">
        <button type="button" class="btn-text btn-back" onClick={() => goBack(PATHS.history)}>
          <Icon name="chevronLeft" size={22} /> Voltar
        </button>
        <button type="button" class="btn-text btn-text-strong" onClick={() => navigate(PATHS.edit(e.id))}>
          Editar
        </button>
      </header>

      <header class="detail-head">
        <IntensityBadge value={e.intensity} size="lg" />
        <div>
          <h1 class="title detail-title">{formatLongDate(e.startAt, now)}</h1>
          <p class="muted num">{when}</p>
          <p class="detail-sub">
            {intensityLabel(e.intensity)}
            {', '}
            {e.ongoing ? `em andamento há ${formatElapsed(elapsedMinutes(e, now))}` : d !== null ? `durou ${formatDuration(d)}` : 'término não informado'}
          </p>
        </div>
      </header>

      {e.ongoing ? (
        <>
          <button type="button" class="btn btn-lamp btn-block detail-end" disabled={busy} onClick={() => void endNow()}>
            A dor passou
          </button>
          {!canEndNow(e, now) ? (
            <p class="muted small detail-end-note" role="note">
              Esta crise começou há mais de 14 dias. Ao tocar em <strong>A dor passou</strong>, informe quando terminou.
            </p>
          ) : null}
        </>
      ) : null}

      {anyDetail ? (
        detailGroups.map((g) => <Group key={g.title} title={g.title} rows={g.rows} />)
      ) : (
        <p class="section muted">
          Nenhum detalhe adicional. Toque em <strong>Editar</strong> para completar com alimentação, sono, remédios e
          outras informações.
        </p>
      )}

      <p class="section caption">
        Registrado {formatIso(e.createdAt, now)}
        {e.updatedAt !== e.createdAt ? `. Última alteração ${formatIso(e.updatedAt, now)}` : ''}.
      </p>

      <div class="section">
        <button type="button" class="btn btn-danger-quiet btn-block" onClick={() => setConfirm(true)}>
          <Icon name="trash" size={20} /> Excluir crise
        </button>
      </div>

      <ConfirmDialog
        open={confirm}
        title="Excluir esta crise?"
        confirmLabel="Excluir"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void remove()}
      >
        <p>
          O registro de {formatLongDate(e.startAt, now)}, às {timePart(e.startAt)}, será apagado deste aparelho. Isso não
          pode ser desfeito.
        </p>
      </ConfirmDialog>
    </div>
  );
}
