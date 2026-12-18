import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Icon } from './Icon';

interface Props {
  id: string;
  title: string;
  /** Resumo curto do que já foi preenchido (ex.: "Café, 2 xícaras"). */
  summary?: string;
  defaultOpen?: boolean;
  children: ComponentChildren;
}

export function Disclosure({ id, title, summary, defaultOpen = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `${id}-panel`;
  return (
    <section class={`disclosure${open ? ' is-open' : ''}`}>
      <h3 class="disclosure-h">
        <button
          type="button"
          class="disclosure-btn"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <span class="disclosure-title">{title}</span>
          {/* UX-24: "opcional" é dito uma vez no formulário; aqui só aparece o que foi preenchido. */}
          {summary ? <span class="disclosure-summary">{summary}</span> : null}
          <Icon name="chevron" class="disclosure-chev" size={20} />
        </button>
      </h3>
      <div id={panelId} class="disclosure-panel" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
