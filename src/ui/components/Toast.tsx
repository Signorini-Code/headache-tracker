import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';

type Tone = 'ok' | 'error' | 'info';
interface ToastMsg {
  id: number;
  text: string;
  tone: Tone;
}

type Show = (text: string, tone?: Tone) => void;
const ToastContext = createContext<Show>(() => undefined);

export function useToast(): Show {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ComponentChildren }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);

  const show = useCallback<Show>((text, tone = 'ok') => {
    window.clearTimeout(timer.current);
    setMsg({ id: ++seq.current, text, tone });
    // UX-20: tempo para ler com calma (sucesso ~4 s; erro mais longo). Tocar fecha antes.
    timer.current = window.setTimeout(() => setMsg(null), tone === 'error' ? 8000 : 4200);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div class="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {msg ? (
          <div key={msg.id} class={`toast toast-${msg.tone}`} onClick={() => setMsg(null)}>
            {msg.tone === 'ok' ? <Icon name="check" size={20} /> : null}
            <span>{msg.text}</span>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
