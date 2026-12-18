/** Mensagens de erro para a pessoa: o que aconteceu e o que fazer, sem nomes internos de campos. */
import { EndTooLateError } from '../state/store';
import { StorageError, ValidationError } from '../storage/repo';

export function saveErrorMessage(err: unknown): string {
  if (err instanceof EndTooLateError) return err.message;
  if (err instanceof StorageError) return `Não foi possível salvar. ${err.message}`;
  if (err instanceof ValidationError) return 'Não foi possível salvar: os dados do registro não são válidos. Toque em Editar e confira as datas.';
  const msg = err instanceof Error ? err.message : '';
  return `Não foi possível salvar. ${msg}`.trim();
}
