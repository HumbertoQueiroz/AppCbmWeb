/* Estes testes conferem estrutura do DOM (atributos, foco, papéis); por isso olham elementos diretamente. */
/* eslint-disable testing-library/no-node-access */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const report = {
  truncated: false,
  summary: {
    total: 2,
    trotes: 0,
    avgDispatchSeconds: 90,
    avgResponseSeconds: 600,
    avgTotalSeconds: 3600,
    byType: [{ key: 'Incêndio', total: 2 }],
    byStatus: [{ key: 'Encerrada', total: 2 }],
  },
  items: [
    { id: 1, createdAt: new Date().toISOString(), natOco: 'Incêndio', address: 'Rua A, 1', statusLabel: 'Encerrada', isTrote: false, vehicles: ['ABT-01'], dispatchSeconds: 60, responseSeconds: 500, totalSeconds: 3000 },
    { id: 2, createdAt: new Date().toISOString(), natOco: 'Incêndio', address: 'Rua B, 2', statusLabel: 'Encerrada', isTrote: false, vehicles: [], dispatchSeconds: null, responseSeconds: null, totalSeconds: null },
  ],
};

const reportCalls = () => apiCalls().filter((c) => c.path === '/reports/occurrences');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession();
  mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /reports/occurrences': reply(200, report) });
});

describe('relatório', () => {
  it('ano de 5 dígitos: erro no campo, foco nele e nenhuma chamada à API', async () => {
    const user = userEvent.setup();
    go('/relatorios');
    const to = await screen.findByLabelText('Até');
    // O campo de data do navegador aceita o ano com 5 dígitos
    await user.clear(to);
    await user.type(to, '20266-01-01');
    await user.click(screen.getByRole('button', { name: 'Gerar relatório' }));
    expect(await screen.findByText('Data inválida. Use uma data entre 1900 e 2100.')).toBeInTheDocument();
    expect(to).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(to).toHaveFocus());
    expect(reportCalls()).toHaveLength(0);
  });

  it('período invertido: mensagem junto do campo "De"', async () => {
    const user = userEvent.setup();
    go('/relatorios');
    const from = await screen.findByLabelText('De');
    const to = screen.getByLabelText('Até');
    await user.clear(from);
    await user.type(from, '2026-11-20');
    await user.clear(to);
    await user.type(to, '2026-11-01');
    await user.click(screen.getByRole('button', { name: 'Gerar relatório' }));
    expect(await screen.findByText('A data final é anterior à inicial. Corrija o período.')).toBeInTheDocument();
    expect(reportCalls()).toHaveLength(0);
  });

  it('gera o relatório com o período e anuncia só o resumo', async () => {
    const user = userEvent.setup();
    go('/relatorios');
    await user.click(await screen.findByRole('button', { name: 'Gerar relatório' }));
    const table = await screen.findByRole('table', { name: 'Ocorrências do período' });

    expect(reportCalls()).toHaveLength(1);
    expect(reportCalls()[0].query.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByText('Relatório gerado: 2 ocorrências.')).toHaveAttribute('role', 'status');
    // O resultado inteiro não é uma região ao vivo
    expect(table.closest('[aria-live]')).toBeNull();

    expect(table).toHaveAttribute('role', 'table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(9);
    expect(within(table).getByRole('link', { name: '#1' })).toHaveClass('hit');
  });

  it('"Limpar filtros" volta ao padrão (últimos 30 dias, todos os tipos e situações)', async () => {
    const user = userEvent.setup();
    go('/relatorios');
    const type = await screen.findByLabelText('Tipo');
    const status = screen.getByLabelText('Situação');
    const from = screen.getByLabelText('De');
    const initialFrom = from.value;
    const initialTo = screen.getByLabelText('Até').value;

    await user.selectOptions(type, 'Incêndio');
    await user.selectOptions(status, 'CANCELADA');
    await user.clear(from);
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(type).toHaveValue('');
    expect(status).toHaveValue('');
    expect(from).toHaveValue(initialFrom);
    expect(screen.getByLabelText('Até')).toHaveValue(initialTo);
  });

  it('falha do servidor mostra a mensagem e oferece tentar de novo', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /reports/occurrences': reply(500, { message: 'Erro no servidor. Tente novamente em instantes.' }) });
    go('/relatorios');
    await user.click(await screen.findByRole('button', { name: 'Gerar relatório' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Erro no servidor. Tente novamente em instantes.');
    expect(within(alert).getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
