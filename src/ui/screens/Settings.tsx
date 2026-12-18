import { useEffect, useRef, useState } from 'preact/hooks';
import { backupByteLength, backupFileName, buildBackup, deliverBackup, serializeBackup } from '../../backup/export';
import { APP_VERSION, MAX_BACKUP_BYTES, MAX_BACKUP_MB } from '../../backup/format';
import { planMerge, planReplace, type MergeSummary } from '../../backup/merge';
import { parseBackupText, type ParsedBackup } from '../../backup/validate';
import { formatLongDate, toLocalDate } from '../../domain/datetime';
import { THEME_LABELS } from '../../domain/labels';
import { THEMES, type Theme } from '../../domain/types';
import { useStore } from '../../state/store';
import { persistStatus, type PersistStatus } from '../../storage/persist';
import type { ImportPlan } from '../../storage/repo';
import { SingleChips } from '../components/Choice';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { clearLocalPreferences, isIos, isStandalone } from '../platform';
import { applyTheme } from '../theme';

const PERSIST_TEXT: Record<PersistStatus, string> = {
  persisted: 'Protegido contra limpeza automática',
  'best-effort': 'Sem proteção extra: o navegador pode apagar os dados (falta de espaço ou, no Safari, dias sem abrir o site)',
  unsupported: 'Proteção extra indisponível neste navegador',
};

const crises = (n: number) => (n === 1 ? '1 crise' : `${n} crises`);
const megabytes = (bytes: number) => (bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** "1 já existente será ignorada" / "3 já existentes serão ignoradas" (QA-06). */
function skippedPhrase(n: number): string {
  return n === 1 ? '1 já existente será ignorada' : `${n} já existentes serão ignoradas`;
}
const currentPhrase = (n: number) => (n === 1 ? 'A crise registrada neste aparelho será' : `As ${n} crises registradas neste aparelho serão`);

interface Review {
  file: ParsedBackup;
  merge: { plan: ImportPlan; summary: MergeSummary };
}

function isoToLocalDate(iso: string): string {
  return toLocalDate(new Date(iso));
}

export function Settings() {
  const store = useStore();
  const toast = useToast();
  const now = new Date();
  const fileRef = useRef<HTMLInputElement>(null);
  const [persist, setPersist] = useState<PersistStatus | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importError, setImportError] = useState<{ title: string; errors: string[] } | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeText, setWipeText] = useState('');
  const [exportWarning, setExportWarning] = useState<string | null>(null);
  const safariTab = isIos() && !isStandalone();

  useEffect(() => {
    void persistStatus().then(setPersist);
  }, [store.episodes.length]);

  const exportNow = async () => {
    setExporting(true);
    try {
      const at = new Date();
      const content = serializeBackup(buildBackup(store.episodes, store.settings, at));
      const bytes = backupByteLength(content);
      const method = await deliverBackup(content, backupFileName(at));
      if (method) {
        await store.updateSettings({ lastBackupAt: at.toISOString() });
        toast(method === 'share' ? 'Backup pronto. Guarde o arquivo em local seguro.' : 'Backup baixado. Guarde o arquivo em local seguro.');
        // QA-05: o arquivo foi entregue (os dados são da pessoa), mas passa do limite de importação.
        setExportWarning(
          bytes > MAX_BACKUP_BYTES
            ? `Este backup tem ${megabytes(bytes)} MB, mais que o limite de ${MAX_BACKUP_MB} MB que o app aceita ao importar. Guarde o arquivo: ele tem todos os seus registros, mas não poderá ser importado de volta inteiro.`
            : null,
        );
      }
    } catch (err) {
      toast(`Não foi possível exportar. ${(err as Error).message ?? ''}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const onFile = async (ev: Event) => {
    const input = ev.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite escolher o mesmo arquivo de novo
    setImportError(null);
    setReview(null);
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setImportError({ title: `O arquivo é grande demais para ser um backup deste app (limite de ${MAX_BACKUP_MB} MB).`, errors: [] });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportError({ title: 'Não foi possível ler o arquivo.', errors: ['Tente escolher o arquivo novamente.'] });
      return;
    }
    const res = parseBackupText(text);
    if (!res.ok) {
      setImportError({ title: res.title, errors: res.errors });
      return;
    }
    setReview({ file: res.value, merge: planMerge(store.episodes, res.value.episodes) });
  };

  const runImport = async (plan: ImportPlan, done: string) => {
    setBusy(true);
    try {
      await store.applyImport(plan);
      if (plan.mode === 'replace' && plan.settings) applyTheme(plan.settings.theme);
      setReview(null);
      setConfirmReplace(false);
      toast(done);
    } catch (err) {
      toast(`A importação falhou e nada foi alterado. ${(err as Error).message ?? ''}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const setTheme = async (t: Theme) => {
    applyTheme(t);
    try {
      await store.updateSettings({ theme: t });
    } catch {
      toast('Não foi possível salvar o tema.', 'error');
    }
  };

  const wipe = async () => {
    setBusy(true);
    try {
      await store.clearAll();
      applyTheme('system');
      // SEC-11: também as preferências guardadas fora do banco (tema, dica de instalação).
      clearLocalPreferences();
      setConfirmWipe(false);
      setWipeText('');
      toast('Todos os dados foram apagados deste aparelho');
    } catch (err) {
      toast(`Não foi possível apagar. ${(err as Error).message ?? ''}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const m = review?.merge.summary;

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 class="title">Ajustes</h1>
      </header>

      <section aria-labelledby="h-data">
        <h2 id="h-data" class="section-title">
          Onde ficam seus dados
        </h2>
        <div class="prose">
          <p class="privacy-line">
            <Icon name="lock" size={20} />
            <span>
              Tudo fica salvo <strong>só neste aparelho</strong>, dentro deste navegador. Não há conta, servidor nem envio
              para a internet.
            </span>
          </p>
          <p class="muted small">
            Se você limpar os dados do navegador, remover o app da Tela de Início ou trocar de aparelho sem um backup, o
            histórico será perdido. No iPhone, o Safari e o app instalado guardam dados separados: o que foi registrado
            num não aparece no outro.
          </p>
          <p class="muted small">
            No iPhone, fora do app instalado, o Safari pode apagar os dados de sites que ficam cerca de 7 dias sem ser
            abertos. Instalar na Tela de Início e fazer backups reduz esse risco, mas nenhum navegador garante que os
            dados nunca serão apagados.
          </p>
          {safariTab ? (
            <p class="notice notice-static small" role="note">
              Você está usando o app pelo Safari. Para não perder registros, instale na Tela de Início (veja abaixo). Se já
              registrou crises aqui, exporte um backup e importe no app instalado.
            </p>
          ) : null}
        </div>
        <dl class="group section-gap">
          <div class="kv">
            <dt>Crises registradas</dt>
            <dd class="num">{store.episodes.length}</dd>
          </div>
          <div class="kv">
            <dt>Último backup</dt>
            <dd>{store.settings.lastBackupAt ? formatLongDate(isoToLocalDate(store.settings.lastBackupAt), now) : 'Nunca'}</dd>
          </div>
          <div class="kv">
            <dt>Armazenamento</dt>
            <dd class="small">{persist ? PERSIST_TEXT[persist] : '…'}</dd>
          </div>
        </dl>
        {store.skipped > 0 ? (
          <p class="notice notice-static small" role="note">
            {store.skipped === 1 ? '1 registro salvo' : `${store.skipped} registros salvos`} neste aparelho não pôde ser lido e
            não aparece no app. Ele continua guardado e não foi alterado.
          </p>
        ) : null}
      </section>

      <section class="section" aria-labelledby="h-backup">
        <h2 id="h-backup" class="section-title">
          Backup
        </h2>
        <p class="section-note">
          O arquivo de backup contém seus dados de saúde. Guarde em local seguro (por exemplo, no app Arquivos ou no seu
          computador) e não envie para quem não deve vê-lo.
        </p>
        <div class="stack">
          <button type="button" class="btn btn-lamp btn-block" onClick={() => void exportNow()} disabled={exporting || store.episodes.length === 0}>
            <Icon name="export" size={20} /> {exporting ? 'Preparando…' : 'Exportar backup'}
          </button>
          <button type="button" class="btn btn-quiet btn-block" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Icon name="import" size={20} /> Importar backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            class="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(ev) => void onFile(ev)}
          />
        </div>
        {store.episodes.length === 0 ? <p class="caption section-gap">Exportar fica disponível depois do primeiro registro.</p> : null}
        {exportWarning ? (
          <p class="notice notice-static small" role="status">
            {exportWarning}
          </p>
        ) : null}

        {importError ? (
          <div class="import-panel import-error" role="alert">
            <p class="import-title">{importError.title}</p>
            {importError.errors.length ? (
              <ul class="error-list small">
                {importError.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            ) : null}
            <p class="small muted">Seus dados atuais não foram alterados.</p>
            <button type="button" class="btn btn-quiet btn-small" onClick={() => setImportError(null)}>
              Fechar
            </button>
          </div>
        ) : null}

        {review && m ? (
          <div class="import-panel" role="region" aria-label="Revisar importação">
            <p class="import-title">
              Backup de {formatLongDate(isoToLocalDate(review.file.exportedAt), now)} com {crises(review.file.episodes.length)}.
            </p>
            {review.file.warnings.map((w) => (
              <p key={w} class="small muted">
                {w}
              </p>
            ))}
            <div class="import-option">
              <p class="import-option-title">Juntar com os dados atuais</p>
              <p class="small muted">
                {m.added === 0 && m.updated === 0
                  ? 'Todos os registros do arquivo já estão neste aparelho. Nada mudaria.'
                  : `${m.added === 1 ? '1 crise nova' : `${m.added} crises novas`}${m.updated ? `, ${m.updated} atualizada${m.updated > 1 ? 's' : ''}` : ''}${m.skipped ? `. ${skippedPhrase(m.skipped)}` : ''}. Nenhum registro atual é apagado.`}
              </p>
              <button
                type="button"
                class="btn btn-lamp btn-block"
                disabled={busy || (m.added === 0 && m.updated === 0)}
                onClick={() => void runImport(review.merge.plan, `Backup importado: ${m.added} nova${m.added === 1 ? '' : 's'}, ${m.updated} atualizada${m.updated === 1 ? '' : 's'}`)}
              >
                Juntar
              </button>
            </div>
            <div class="import-option">
              <p class="import-option-title">Substituir tudo pelo backup</p>
              <p class="small muted">
                {store.episodes.length > 0
                  ? `${currentPhrase(store.episodes.length)} apagad${store.episodes.length === 1 ? "a e trocada" : "as e trocadas"} pelas do arquivo.`
                  : 'Os registros do arquivo passam a ser os dados do app.'}
              </p>
              <button type="button" class="btn btn-danger-quiet btn-block" disabled={busy} onClick={() => setConfirmReplace(true)}>
                Substituir
              </button>
            </div>
            <button type="button" class="btn btn-quiet btn-small" disabled={busy} onClick={() => setReview(null)}>
              Cancelar importação
            </button>
          </div>
        ) : null}
      </section>

      <section class="section" aria-labelledby="h-theme">
        <h2 id="h-theme" class="section-title">
          Aparência
        </h2>
        <SingleChips
          label="Tema"
          options={THEMES.map((t) => ({ value: t, label: THEME_LABELS[t] }))}
          value={store.settings.theme}
          clearable={false}
          onChange={(t) => t && void setTheme(t)}
        />
        <p class="caption section-gap">Automático segue o modo claro ou escuro do aparelho.</p>
      </section>

      <section class="section" aria-labelledby="h-install">
        <h2 id="h-install" class="section-title">
          Instalar no iPhone
        </h2>
        {isStandalone() ? (
          <p class="section-note">App instalado. Abra sempre pelo ícone da Tela de Início.</p>
        ) : (
        <ol class="steps">
          <li>Abra este endereço no Safari.</li>
          <li>
            Toque em <strong>Compartilhar</strong> <Icon name="share" size={18} class="inline-icon" />.
          </li>
          <li>
            Escolha <strong>Adicionar à Tela de Início</strong>.
          </li>
          <li>Abra o app pelo novo ícone. Depois do primeiro acesso, ele funciona sem internet.</li>
        </ol>
        )}
      </section>

      <section class="section" aria-labelledby="h-wipe">
        <h2 id="h-wipe" class="section-title">
          Apagar dados
        </h2>
        <p class="section-note">
          Remove todas as crises e ajustes deste aparelho. Faça um backup antes, se quiser guardar o histórico. Para não
          deixar nenhum vestígio do app no navegador, use também "Limpar dados do site" nos ajustes do navegador ou remova
          o app da Tela de Início.
        </p>
        <button type="button" class="btn btn-danger-quiet btn-block" onClick={() => setConfirmWipe(true)} disabled={store.episodes.length === 0 && !store.settings.lastBackupAt}>
          <Icon name="trash" size={20} /> Apagar todos os dados
        </button>
      </section>

      <section class="section about" aria-labelledby="h-about">
        <h2 id="h-about" class="section-title">
          Sobre
        </h2>
        <div class="prose small muted">
          <p>
            Headache Tracker {APP_VERSION}. Uma ferramenta pessoal de registro. Não é um dispositivo médico, não faz
            diagnóstico e não indica tratamento.
          </p>
          <p>
            Se as crises ficarem mais frequentes, mais fortes ou diferentes do habitual, procure um profissional de saúde. Os
            registros e o backup podem ajudar nessa conversa.
          </p>
          <p>
            Os dados ficam ligados ao endereço deste site. Por isso o app deve ser publicado num endereço só dele (domínio
            próprio ou conta dedicada): outras páginas no mesmo endereço conseguiriam ler os registros. Se o endereço mudar,
            exporte um backup e importe no novo.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReplace}
        title="Substituir todos os dados?"
        confirmLabel="Substituir"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() =>
          review && void runImport(planReplace(review.file.episodes, review.file.settings, store.settings), `Dados substituídos: ${crises(review.file.episodes.length)} importadas`)
        }
      >
        <p>
          {store.episodes.length > 0
            ? `${currentPhrase(store.episodes.length)} apagad${store.episodes.length === 1 ? "a" : "as"} e substituíd${store.episodes.length === 1 ? "a" : "as"} por ${crises(review?.file.episodes.length ?? 0)} do arquivo. Isso não pode ser desfeito.`
            : 'Os registros do arquivo passarão a ser os dados do app.'}
        </p>
        {store.episodes.length > 0 ? (
          <p>
            <button type="button" class="link-btn" onClick={() => void exportNow()} disabled={exporting}>
              Exportar os dados atuais antes
            </button>
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmWipe}
        title="Apagar todos os dados?"
        confirmLabel="Apagar tudo"
        tone="danger"
        busy={busy}
        confirmDisabled={wipeText.trim().toLowerCase() !== 'apagar'}
        onCancel={() => {
          setConfirmWipe(false);
          setWipeText('');
        }}
        onConfirm={() => void wipe()}
      >
        <p>
          {crises(store.episodes.length)} e os ajustes serão removidos deste aparelho. Sem um backup, não há como recuperar.
        </p>
        <label class="field">
          <span class="field-label">Digite apagar para confirmar</span>
          <input
            class="input"
            type="text"
            autocomplete="off"
            autocapitalize="off"
            value={wipeText}
            onInput={(ev) => setWipeText((ev.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
