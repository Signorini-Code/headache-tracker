/**
 * Registrar / editar crise.
 * Caminho mínimo: escolher a intensidade → Salvar (início = agora, ainda com dor).
 * Todo o resto é opcional e fica recolhido em "Mais detalhes".
 */
import { useMemo, useRef, useState } from 'preact/hooks';
import { datePart, formatDuration, formatElapsed, formatRelativeDay, joinDateTime, minutesBetween, timePart, toLocalDate } from '../../domain/datetime';
import { canEndNow, checkEpisodeForSave, durationMinutes, type FormIssue } from '../../domain/episode';
import {
  CAFFEINE_SOURCE_LABELS,
  FOOD_CATEGORY_LABELS,
  LOCATION_LABELS,
  PAIN_TYPE_LABELS,
  SLEEP_LABELS,
  STRESS_LABELS,
  WATER_LABELS,
} from '../../domain/labels';
import {
  CAFFEINE_SOURCES,
  FOOD_CATEGORIES,
  LEVELS,
  LIMITS,
  LOCATIONS,
  PAIN_TYPES,
  SLEEP_QUALITIES,
  type Episode,
  type MedicationItem,
} from '../../domain/types';
import { useStore } from '../../state/store';
import { ValidationError } from '../../storage/repo';
import { MultiChips, SingleChips, YES_NO } from '../components/Choice';
import { ConfirmDialog } from '../components/Dialog';
import { Disclosure } from '../components/Disclosure';
import { Field, Stepper, TimeInput } from '../components/Fields';
import { Icon } from '../components/Icon';
import { IntensityScale } from '../components/IntensityScale';
import { useToast } from '../components/Toast';
import { draftFrom, END_OPTIONS, endDateFor, resolve, snapshot, START_OPTIONS, startAtFor, type Draft, type EndMode, type StartMode } from '../episodeDraft';
import { saveErrorMessage } from '../errors';
import { scrollBehavior } from '../platform';
import { goBack, navigate, PATHS } from '../router';

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((v) => ({ value: v, label: labels[v] }));

const cups = (v: number) => (v === 1 ? 'xícara' : 'xícaras');
const hours = (v: number) => (v === 1 ? 'hora' : 'horas');

export function EpisodeForm({ existing, finishing = false }: { existing: Episode | null; finishing?: boolean }) {
  const store = useStore();
  const toast = useToast();
  const now = useMemo(() => new Date(), []);
  const initial = useMemo(() => draftFrom(existing, now, finishing), [existing, now, finishing]);
  const [d, setD] = useState<Draft>(initial);
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [endingOther, setEndingOther] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const isEdit = existing !== null;
  // Crise em andamento há mais de 14 dias (o término "agora" não é aceito).
  const staleOngoing = existing !== null && existing.ongoing && !canEndNow(existing, now);
  // Outra crise ainda em andamento ao registrar uma nova (provável registro duplicado).
  const otherOngoing = isEdit ? [] : store.episodes.filter((x) => x.ongoing);
  const latestOngoing = otherOngoing[0] ?? null;

  const e = d.base;
  const patch = (p: Partial<Draft>) => setD((cur) => ({ ...cur, ...p }));
  const patchEp = (p: Partial<Episode>) => setD((cur) => ({ ...cur, base: { ...cur.base, ...p } }));
  const issueFor = (f: FormIssue['field']) => issues.find((i) => i.field === f)?.message;

  const medNames = useMemo(() => {
    const set = new Set<string>();
    for (const ep of store.episodes) for (const m of ep.medication.items) set.add(m.name);
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, 30);
  }, [store.episodes]);

  const dirty = snapshot(d) !== snapshot(initial);

  const leave = () => {
    if (isEdit) goBack(PATHS.detail(existing.id));
    else goBack(PATHS.home);
  };

  const cancel = () => (dirty ? setConfirmDiscard(true) : leave());

  const submit = async (ev?: Event) => {
    ev?.preventDefault();
    if (saving) return;
    const at = new Date();
    const candidate = resolve(d, at);
    const found = d.intensity === null
      ? [{ field: 'intensity' as const, message: 'Escolha a intensidade de 0 a 10.' }, ...checkEpisodeForSave({ ...candidate, intensity: 0 }, at)]
      : checkEpisodeForSave(candidate, at);
    setIssues(found);
    if (found.length > 0) {
      const first = found[0]!.field;
      const el = formRef.current?.querySelector<HTMLElement>(
        first === 'intensity' ? '#intensity' : first === 'startAt' ? '#start-date, #start-chips button' : '#end-date, #end-chips button',
      );
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
      return;
    }
    setSaving(true);
    try {
      const saved = await store.saveEpisode(candidate);
      toast(isEdit ? 'Alterações salvas' : saved.ongoing ? 'Crise registrada. Marque quando a dor passar.' : 'Crise registrada');
      if (isEdit) goBack(PATHS.detail(saved.id));
      else navigate(PATHS.home, { replace: true });
    } catch (err) {
      setSaving(false);
      toast(
        err instanceof ValidationError ? 'Não foi possível salvar: alguns dados não são válidos. Confira as datas e tente de novo.' : saveErrorMessage(err),
        'error',
      );
    }
  };

  /** Encerra a outra crise em andamento ("A dor passou") sem sair do formulário. */
  const endOther = async (other: Episode) => {
    if (!canEndNow(other)) {
      navigate(PATHS.finish(other.id));
      return;
    }
    setEndingOther(true);
    try {
      const ended = await store.endEpisodeNow(other.id);
      toast(`Crise anterior encerrada. Duração: ${formatElapsed(durationMinutes(ended))}`);
    } catch (err) {
      toast(saveErrorMessage(err), 'error');
    } finally {
      setEndingOther(false);
    }
  };

  const renderNow = new Date();
  const startPreview =
    d.startMode === 'custom'
      ? null
      : (() => {
          const at = startAtFor(d, renderNow);
          return `${formatRelativeDay(at, renderNow)}, ${timePart(at)}`;
        })();
  const endDateShown = endDateFor(d, renderNow);
  const endPreview = (() => {
    if (d.ongoing) return null;
    if (d.endMode === 'unknown') return { text: 'O término fica como não informado.', long: false };
    if (d.endMode !== 'custom') return null;
    const m = minutesBetween(startAtFor(d, renderNow), joinDateTime(endDateShown, d.endTime));
    if (m === null || m < 0) return null;
    return { text: `Duração: ${formatDuration(m)}`, long: m > 24 * 60 };
  })();

  const foodSummary = [
    e.food.ate === true ? 'Comeu' : e.food.ate === false ? 'Não comeu' : '',
    e.food.categories.length ? `${e.food.categories.length} categoria${e.food.categories.length > 1 ? 's' : ''}` : '',
    e.food.description ? 'descrição' : '',
  ].filter(Boolean).join(', ');
  const caffeineSummary = [
    e.caffeine.coffee === true ? `Café${e.caffeine.coffeeCups ? `, ${e.caffeine.coffeeCups} ${cups(e.caffeine.coffeeCups)}` : ''}` : e.caffeine.coffee === false ? 'Sem café' : '',
    e.caffeine.otherSources.map((s) => CAFFEINE_SOURCE_LABELS[s].toLowerCase()).join(', '),
  ].filter(Boolean).join(', ');
  const f = e.factors;
  const routineCount = [f.sleepQuality, f.sleepHours, f.water, f.stress, f.exercise, f.screens].filter((v) => v !== null).length;
  const medSummary =
    e.medication.taken === true
      ? e.medication.items.filter((i) => i.name.trim()).map((i) => i.name).join(', ') || 'Tomou'
      : e.medication.taken === false
        ? 'Não tomou'
        : '';

  const setMedItems = (items: MedicationItem[]) => patchEp({ medication: { ...e.medication, items } });

  return (
    <div class="screen screen-form">
      <header class="form-bar">
        <button type="button" class="btn-text" onClick={cancel}>
          Cancelar
        </button>
        <h1 class="form-bar-title">{isEdit ? 'Editar crise' : 'Nova crise'}</h1>
        <button type="button" class="btn-text btn-text-strong" onClick={() => void submit()} disabled={saving}>
          Salvar
        </button>
      </header>

      <form ref={formRef} class="form" onSubmit={submit} noValidate autocomplete="off">
        {latestOngoing ? (
          <aside class="notice notice-ongoing" aria-label="Crise em andamento">
            <Icon name="history" size={22} />
            <div class="notice-body">
              <p>
                {otherOngoing.length > 1 ? `Já existem ${otherOngoing.length} crises em andamento. A mais recente começou` : 'Já existe uma crise em andamento, desde'}{' '}
                {formatRelativeDay(latestOngoing.startAt, renderNow).toLowerCase()} às {timePart(latestOngoing.startAt)} (intensidade{' '}
                {latestOngoing.intensity}).
              </p>
              <p class="muted">Se a dor é a mesma, não é preciso registrar de novo. Se aquela já passou, encerre-a antes.</p>
              <button type="button" class="btn btn-quiet btn-small" disabled={endingOther} onClick={() => void endOther(latestOngoing)}>
                {endingOther ? 'Salvando…' : 'A dor passou'}
              </button>
            </div>
          </aside>
        ) : null}

        <section class="form-block" aria-labelledby="lbl-intensity">
          <h2 id="lbl-intensity" class="block-title">
            Intensidade da dor
          </h2>
          <IntensityScale
            value={d.intensity}
            invalid={Boolean(issueFor('intensity'))}
            onChange={(v) => {
              patch({ intensity: v });
              setIssues((is) => is.filter((i) => i.field !== 'intensity'));
            }}
          />
          {issueFor('intensity') ? <p class="field-error" role="alert">{issueFor('intensity')}</p> : null}
          <p class="block-note optional-note">Só a intensidade é obrigatória. Todo o resto é opcional.</p>
        </section>

        <section class="form-block" aria-labelledby="lbl-start">
          <h2 id="lbl-start" class="block-title">
            Quando começou
          </h2>
          {!isEdit ? (
            <div id="start-chips">
              <SingleChips
                label="Quando a dor começou"
                options={START_OPTIONS}
                value={d.startMode}
                clearable={false}
                onChange={(v) => {
                  const mode = (v ?? 'now') as StartMode;
                  if (mode === 'custom' && d.startMode !== 'custom') {
                    const at = startAtFor(d, new Date());
                    patch({ startMode: mode, startDate: datePart(at), startTime: timePart(at) });
                  } else {
                    patch({ startMode: mode });
                  }
                }}
              />
            </div>
          ) : null}
          {startPreview ? <p class="resolved num">{startPreview}</p> : null}
          {d.startMode === 'custom' ? (
            <div class="row-2">
              <Field label="Data" htmlFor="start-date">
                <input
                  id="start-date"
                  class="input"
                  type="date"
                  value={d.startDate}
                  max={toLocalDate(new Date())}
                  onInput={(ev) => patch({ startDate: (ev.currentTarget as HTMLInputElement).value })}
                />
              </Field>
              <Field label="Hora" htmlFor="start-time">
                <input
                  id="start-time"
                  class="input"
                  type="time"
                  value={d.startTime}
                  onInput={(ev) => patch({ startTime: (ev.currentTarget as HTMLInputElement).value })}
                />
              </Field>
            </div>
          ) : null}
          {issueFor('startAt') ? <p class="field-error" role="alert">{issueFor('startAt')}</p> : null}
        </section>

        <section class="form-block" aria-labelledby="lbl-end">
          <h2 id="lbl-end" class="block-title">
            A dor já passou?
          </h2>
          {staleOngoing ? (
            <p class="block-note" role="note">
              Esta crise começou há mais de 14 dias e ainda está marcada como em andamento. Em <strong>Já passou</strong>,
              informe quando a dor passou em <strong>Outro horário</strong> ou escolha <strong>Não sei</strong>.
            </p>
          ) : null}
          <SingleChips
            label="A dor já passou?"
            options={[
              { value: 'ongoing', label: 'Ainda estou com dor' },
              { value: 'ended', label: 'Já passou' },
            ]}
            value={d.ongoing ? 'ongoing' : 'ended'}
            clearable={false}
            onChange={(v) => patch({ ongoing: v === 'ongoing' })}
          />
          {!d.ongoing ? (
            <div class="sub-block">
              <div id="end-chips">
                <SingleChips
                  label="Quando a dor passou"
                  options={END_OPTIONS}
                  value={d.endMode}
                  clearable={false}
                  onChange={(v) => patch({ endMode: (v ?? 'now') as EndMode })}
                />
              </div>
              {d.endMode === 'custom' ? (
                <div class="row-2">
                  <Field label="Data do término" htmlFor="end-date">
                    <input
                      id="end-date"
                      class="input"
                      type="date"
                      value={endDateShown}
                      max={toLocalDate(new Date())}
                      onInput={(ev) => patch({ endDate: (ev.currentTarget as HTMLInputElement).value, endDateEdited: true })}
                    />
                  </Field>
                  <Field label="Hora do término" htmlFor="end-time">
                    <input
                      id="end-time"
                      class="input"
                      type="time"
                      value={d.endTime}
                      onInput={(ev) => patch({ endTime: (ev.currentTarget as HTMLInputElement).value })}
                    />
                  </Field>
                </div>
              ) : null}
              {endPreview ? (
                <p class="resolved num" id="end-preview">
                  {endPreview.text}
                  {endPreview.long ? ' Confira se a data do término está certa.' : ''}
                </p>
              ) : null}
            </div>
          ) : null}
          {issueFor('endAt') ? <p class="field-error" role="alert">{issueFor('endAt')}</p> : null}
        </section>

        <section class="form-block" aria-labelledby="lbl-where">
          <h2 id="lbl-where" class="block-title">
            Onde dói
          </h2>
          <MultiChips
            label="Onde dói"
            options={opts(LOCATIONS, LOCATION_LABELS)}
            selected={e.locations}
            onChange={(locations) => patchEp({ locations })}
          />
          {e.locations.includes('other') ? (
            <Field label="Qual lugar?" htmlFor="location-other">
              <input
                id="location-other"
                autocomplete="off"
                class="input"
                type="text"
                maxLength={LIMITS.shortText}
                value={e.locationOther}
                onInput={(ev) => patchEp({ locationOther: (ev.currentTarget as HTMLInputElement).value })}
              />
            </Field>
          ) : null}
        </section>

        <section class="form-block" aria-labelledby="lbl-type">
          <h2 id="lbl-type" class="block-title">
            Como é a dor
          </h2>
          <MultiChips
            label="Como é a dor"
            options={opts(PAIN_TYPES, PAIN_TYPE_LABELS)}
            selected={e.painTypes}
            onChange={(painTypes) => patchEp({ painTypes })}
          />
          {e.painTypes.includes('other') ? (
            <Field label="Como você descreveria?" htmlFor="type-other">
              <input
                id="type-other"
                autocomplete="off"
                class="input"
                type="text"
                maxLength={LIMITS.shortText}
                value={e.painTypeOther}
                onInput={(ev) => patchEp({ painTypeOther: (ev.currentTarget as HTMLInputElement).value })}
              />
            </Field>
          ) : null}
        </section>

        <section class="form-block" aria-labelledby="lbl-more">
          <h2 id="lbl-more" class="block-title">
            Mais detalhes
          </h2>
          <p class="block-note">Dá para completar depois, editando a crise.</p>

          <div class="disclosures">
            <Disclosure id="food" title="Alimentação" summary={foodSummary}>
              <Field label="Comeu antes da crise?">
                <SingleChips label="Comeu antes da crise?" options={YES_NO} value={e.food.ate} onChange={(ate) => patchEp({ food: { ...e.food, ate } })} />
              </Field>
              <Field label="Horário aproximado da última refeição" htmlFor="meal-time">
                <TimeInput id="meal-time" value={e.food.lastMealTime} onChange={(lastMealTime) => patchEp({ food: { ...e.food, lastMealTime } })} />
              </Field>
              <Field label="O que comeu">
                <MultiChips
                  label="Categorias de alimentos"
                  options={opts(FOOD_CATEGORIES, FOOD_CATEGORY_LABELS)}
                  selected={e.food.categories}
                  onChange={(categories) => patchEp({ food: { ...e.food, categories } })}
                />
              </Field>
              <Field label="Descreva, se quiser" htmlFor="food-desc">
                <textarea
                  id="food-desc"
                  autocomplete="off"
                  class="input textarea"
                  rows={2}
                  maxLength={LIMITS.foodDescription}
                  placeholder="Ex.: pão com queijo e suco"
                  value={e.food.description}
                  onInput={(ev) => patchEp({ food: { ...e.food, description: (ev.currentTarget as HTMLTextAreaElement).value } })}
                />
              </Field>
            </Disclosure>

            <Disclosure id="caffeine" title="Café e cafeína" summary={caffeineSummary}>
              <Field label="Tomou café?">
                <SingleChips
                  label="Tomou café?"
                  options={YES_NO}
                  value={e.caffeine.coffee}
                  onChange={(coffee) => patchEp({ caffeine: { ...e.caffeine, coffee } })}
                />
              </Field>
              {e.caffeine.coffee === true ? (
                <div class="row-2 row-2-wide">
                  <Field label="Quantidade">
                    <Stepper
                      id="coffee-cups"
                      label="Xícaras de café"
                      value={e.caffeine.coffeeCups}
                      min={0.5}
                      max={LIMITS.coffeeCupsMax}
                      step={0.5}
                      start={1}
                      unit={cups}
                      onChange={(coffeeCups) => patchEp({ caffeine: { ...e.caffeine, coffeeCups } })}
                    />
                  </Field>
                  <Field label="Horário do último café" htmlFor="coffee-time">
                    <TimeInput id="coffee-time" value={e.caffeine.coffeeTime} onChange={(coffeeTime) => patchEp({ caffeine: { ...e.caffeine, coffeeTime } })} />
                  </Field>
                </div>
              ) : null}
              <Field label="Outras fontes de cafeína">
                <MultiChips
                  label="Outras fontes de cafeína"
                  options={opts(CAFFEINE_SOURCES, CAFFEINE_SOURCE_LABELS)}
                  selected={e.caffeine.otherSources}
                  onChange={(otherSources) => patchEp({ caffeine: { ...e.caffeine, otherSources } })}
                />
              </Field>
            </Disclosure>

            <Disclosure id="routine" title="Sono e rotina" summary={routineCount ? `${routineCount} preenchido${routineCount > 1 ? 's' : ''}` : ''}>
              <Field label="Qualidade do sono">
                <SingleChips label="Qualidade do sono" options={opts(SLEEP_QUALITIES, SLEEP_LABELS)} value={f.sleepQuality} onChange={(sleepQuality) => patchEp({ factors: { ...f, sleepQuality } })} />
              </Field>
              <Field label="Horas dormidas">
                <Stepper
                  id="sleep-hours"
                  label="Horas dormidas"
                  value={f.sleepHours}
                  min={0}
                  max={LIMITS.sleepHoursMax}
                  step={0.5}
                  start={7}
                  unit={hours}
                  onChange={(sleepHours) => patchEp({ factors: { ...f, sleepHours } })}
                />
              </Field>
              <Field label="Água ao longo do dia">
                <SingleChips label="Água ao longo do dia" options={opts(LEVELS, WATER_LABELS)} value={f.water} onChange={(water) => patchEp({ factors: { ...f, water } })} />
              </Field>
              <Field label="Estresse">
                <SingleChips label="Estresse" options={opts(LEVELS, STRESS_LABELS)} value={f.stress} onChange={(stress) => patchEp({ factors: { ...f, stress } })} />
              </Field>
              <Field label="Fez atividade física?">
                <SingleChips label="Fez atividade física?" options={YES_NO} value={f.exercise} onChange={(exercise) => patchEp({ factors: { ...f, exercise } })} />
              </Field>
              <Field label="Passou muito tempo em telas?">
                <SingleChips label="Passou muito tempo em telas?" options={YES_NO} value={f.screens} onChange={(screens) => patchEp({ factors: { ...f, screens } })} />
              </Field>
            </Disclosure>

            <Disclosure id="medication" title="Remédios" summary={medSummary}>
              <Field label="Tomou algum remédio para a dor?">
                <SingleChips
                  label="Tomou algum remédio para a dor?"
                  options={YES_NO}
                  value={e.medication.taken}
                  onChange={(taken) =>
                    patchEp({
                      medication: {
                        taken,
                        items: taken === true && e.medication.items.length === 0 ? [{ name: '', time: null }] : e.medication.items,
                      },
                    })
                  }
                />
              </Field>
              {e.medication.taken === true ? (
                <div class="med-list">
                  {e.medication.items.map((it, i) => (
                    <div class="med-item" key={i}>
                      <Field label={`Remédio ${i + 1}`} htmlFor={`med-name-${i}`}>
                        <input
                          id={`med-name-${i}`}
                          class="input"
                          type="text"
                          list="med-names"
                          autocomplete="off"
                          maxLength={LIMITS.shortText}
                          placeholder="Nome do remédio"
                          value={it.name}
                          onInput={(ev) =>
                            setMedItems(e.medication.items.map((x, j) => (j === i ? { ...x, name: (ev.currentTarget as HTMLInputElement).value } : x)))
                          }
                        />
                      </Field>
                      <Field label="Horário" htmlFor={`med-time-${i}`}>
                        <TimeInput
                          id={`med-time-${i}`}
                          value={it.time}
                          onChange={(time) => setMedItems(e.medication.items.map((x, j) => (j === i ? { ...x, time } : x)))}
                        />
                      </Field>
                      <button
                        type="button"
                        class="icon-btn med-remove"
                        aria-label={`Remover remédio ${i + 1}`}
                        onClick={() => setMedItems(e.medication.items.filter((_, j) => j !== i))}
                      >
                        <Icon name="close" />
                      </button>
                    </div>
                  ))}
                  {e.medication.items.length < LIMITS.medicationItems ? (
                    <button type="button" class="btn btn-quiet btn-small" onClick={() => setMedItems([...e.medication.items, { name: '', time: null }])}>
                      <Icon name="plus" size={20} /> Adicionar remédio
                    </button>
                  ) : null}
                  <datalist id="med-names">
                    {medNames.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </div>
              ) : null}
            </Disclosure>

            <Disclosure id="notes" title="Observações" summary={e.notes ? 'Preenchido' : ''}>
              <Field label="Algo mais que queira lembrar" htmlFor="notes">
                <textarea
                  id="notes"
                  autocomplete="off"
                  class="input textarea"
                  rows={4}
                  maxLength={LIMITS.notes}
                  value={e.notes}
                  onInput={(ev) => patchEp({ notes: (ev.currentTarget as HTMLTextAreaElement).value })}
                />
              </Field>
            </Disclosure>
          </div>
        </section>

        <div class="form-submit">
          <button type="submit" class="btn btn-lamp btn-block" disabled={saving}>
            {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Salvar crise'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDiscard}
        title={isEdit ? 'Descartar alterações?' : 'Descartar este registro?'}
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        tone="danger"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          leave();
        }}
      >
        <p>O que você preencheu não será salvo.</p>
      </ConfirmDialog>
    </div>
  );
}
