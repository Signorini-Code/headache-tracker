import { useState } from 'preact/hooks';
import { dismissInstallHint, installHintDismissed, isIos, isStandalone } from '../platform';
import { Icon } from './Icon';

/** Dica de instalação exibida apenas no Safari do iPhone/iPad, fora do modo app. */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => !isIos() || isStandalone() || installHintDismissed());
  if (hidden) return null;
  return (
    <aside class="install-hint" aria-label="Instalar na Tela de Início">
      <div>
        <p class="install-title">Use como um app</p>
        <p class="small">
          Toque em <Icon name="share" size={18} class="inline-icon" /> <strong>Compartilhar</strong> e depois em{' '}
          <strong>Adicionar à Tela de Início</strong>. Depois, abra sempre pelo ícone. No Safari, o iPhone pode apagar os
          dados se o site ficar uns dias sem ser aberto, e o que foi registrado aqui não passa sozinho para o app: se já
          registrou crises, exporte um backup em Ajustes e importe no app instalado.
        </p>
      </div>
      <button
        type="button"
        class="icon-btn"
        aria-label="Dispensar dica"
        onClick={() => {
          dismissInstallHint();
          setHidden(true);
        }}
      >
        <Icon name="close" />
      </button>
    </aside>
  );
}
