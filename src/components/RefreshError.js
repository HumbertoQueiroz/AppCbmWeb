import React from 'react';
import { isNetworkError } from '../lib/api';

/**
 * Aviso de falha ao atualizar uma tela que já tem dados. "Sem conexão" só aparece em erro de
 * rede; erro HTTP (400, 500…) mostra a mensagem real da API. Some sozinho quando a próxima
 * carga dá certo (o erro é limpo).
 */
export default function RefreshError({ error, onRetry, shown = 'os últimos dados carregados' }) {
  const text = isNetworkError(error)
    ? `Sem conexão com o servidor. Mostrando ${shown}.`
    : `${error.message} Mostrando ${shown}.`;
  return (
    <div className="alert alert-warning" role="status" style={{ marginBottom: 12 }}>
      <span className="grow">{text}</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Tentar de novo</button>
    </div>
  );
}
