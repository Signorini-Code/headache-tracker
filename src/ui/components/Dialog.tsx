/**
 * Diálogo de confirmação acessível sobre <dialog> nativo (foco preso, Esc fecha, fundo inerte).
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';

interface Props {
  open: boolean;
  title: string;
  children?: ComponentChildren;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'default',
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Id único por diálogo: a tela de Ajustes tem vários ao mesmo tempo (QA-03/UX-05).
  const titleId = `dialog-title-${useId()}`;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
      // Foco inicial no botão seguro (Cancelar).
      cancelRef.current?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      class="dialog"
      aria-labelledby={titleId}
      onCancel={(ev) => {
        ev.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(ev) => {
        // Toque fora do conteúdo fecha (o próprio <dialog> recebe o clique no backdrop).
        if (ev.target === ref.current && !busy) onCancel();
      }}
    >
      <div class="dialog-body">
        <h2 id={titleId} class="dialog-title">
          {title}
        </h2>
        {children ? <div class="dialog-text">{children}</div> : null}
        <div class="dialog-actions">
          <button ref={cancelRef} type="button" class="btn btn-quiet" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            class={tone === 'danger' ? 'btn btn-danger' : 'btn btn-lamp'}
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
