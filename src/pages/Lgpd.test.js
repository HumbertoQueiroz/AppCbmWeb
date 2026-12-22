/* Os blocos (seções) dos gráficos são achados pelo título; por isso o teste sobe até a seção. */
/* eslint-disable testing-library/no-node-access */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describeDetails } from './Audit';
import { apiCalls, fakeToken, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const insights = {
  period: { from: '2026-11-23T04:00:00.000Z', to: '2026-12-23T03:59:59.999Z' },
  previousPeriod: { from: '2026-10-24T04:00:00.000Z', to: '2026-11-23T03:59:59.999Z' },
  targetMinutes: 15,
  truncated: false,
  openNow: 3,
  current: { total: 12, trotes: 2, trotePercent: 16.7, withVictims: 4, victims: 6, medianDispatchSeconds: 120, medianResponseSeconds: 600, p90ResponseSeconds: 1200, withinTargetPercent: 75, measuredResponses: 8 },
  previous: { total: 10, trotes: 3, trotePercent: 30, withVictims: 4, victims: 5, medianDispatchSeconds: 180, medianResponseSeconds: 700, p90ResponseSeconds: 1300, withinTargetPercent: 60, measuredResponses: 7 },
  daily: [{ date: '2026-12-21', total: 2, trotes: 1 }, { date: '2026-12-22', total: 3, trotes: 0 }],
  heatmap: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (d === 5 && h === 18 ? 4 : 0))),
  peak: { weekday: 5, hour: 18, total: 4 },
  districts: [{ key: 'Centro', total: 5, withVictims: 1, medianResponseSeconds: 540, previousTotal: 2 }],
  types: [{ key: 'Incêndio', total: 7, withVictims: 2, medianResponseSeconds: 600 }],
  vehicles: [{ id: 1, label: 'ABT-01', type: 'Auto Bomba', dispatches: 6, busySeconds: 7200 }],
  sources: { app: 9, manual: 1 },
  conditions: [{ key: 'Ferida (Leve)', total: 3 }],
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('indicadores', () => {
  it('mostra os números com a comparação e a direção em texto, e troca gráfico por tabela', async () => {
    startSession();
    mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /reports/insights': reply(200, insights) });
    const user = userEvent.setup();
    go('/indicadores');

    expect(await screen.findByRole('heading', { name: 'Indicadores', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('▲ mais 2 (+20%) que no período anterior', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/Pico: sexta das 18h às 19h/)).toBeInTheDocument();
    expect(screen.getByText('ABT-01')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    const daily = screen.getByRole('heading', { name: 'Ocorrências por dia' }).closest('section');
    await user.click(within(daily).getByRole('button', { name: 'Ver tabela' }));
    expect(within(daily).getByRole('table')).toBeInTheDocument();
    expect(within(daily).getByText('22/12/2026')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '7 dias' }));
    await waitFor(() => expect(apiCalls().filter((c) => c.path === '/reports/insights').length).toBeGreaterThan(1));
  });
});

describe('auditoria', () => {
  it('é só do administrador e lista as ações com o motivo', async () => {
    startSession('ADMIN');
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'GET /admin/audit': reply(200, {
        items: [{ id: 1, createdAt: new Date().toISOString(), action: 'DADOS_REVELADOS', actionLabel: 'Viu os dados do cadastro do solicitante', actorName: 'Henrique Duarte', entity: 'Ocorrência', entityId: 148, details: { reason: 'Confirmar identidade' }, ip: '10.0.0.1' }],
        total: 1,
        page: 1,
        pageSize: 50,
        actions: [{ key: 'DADOS_REVELADOS', label: 'Viu os dados do cadastro do solicitante' }],
      }),
    });
    go('/auditoria');
    expect(await screen.findByText('Motivo: Confirmar identidade')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ocorrência #148' })).toBeInTheDocument();
  });

  it('atendente não vê a auditoria', async () => {
    startSession('ATENDENTE');
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/auditoria');
    expect(await screen.findByText(/restrita a administradores/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Auditoria' })).not.toBeInTheDocument();
  });

  it('resume os detalhes sem expor valores', () => {
    expect(describeDetails({ fields: ['senha', 'phone'] })).toBe('Campos: senha, telefone');
    expect(describeDetails({ filters: { from: '2026-12-01', to: null }, includePersonal: true })).toBe('Filtros: 2026-12-01 a hoje · com nome do solicitante');
    expect(describeDetails(null)).toBe('');
  });
});

describe('dados do solicitante', () => {
  it('CPF mascarado; com motivo mostra o cadastro completo', async () => {
    startSession();
    const detail = occurrence({ informant: { id: 1, name: 'Maria Souza', phone: '66999112233', cpf: '***.456.789-**', hasRegistration: true }, responses: [] });
    mockApi({
      'GET /occurrences': listReply([detail]),
      'GET /occurrences/148': reply(200, detail),
      'POST /occurrences/148/reveal': reply(200, { cpf: '12345678909', email: 'maria@ex.com', address: 'Rua A, 1, Centro' }),
    });
    const user = userEvent.setup();
    go('/ocorrencias/148');

    expect(await screen.findByText('***.456.789-**')).toBeInTheDocument();
    expect(screen.queryByText('maria@ex.com')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mostrar dados do cadastro' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mostrar dados do cadastro' });
    await user.type(within(dialog).getByLabelText(/Motivo do acesso/), 'curto');
    await user.click(within(dialog).getByRole('button', { name: 'Mostrar dados' }));
    expect(await within(dialog).findByText(/pelo menos 10 caracteres/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Motivo do acesso/), ' confirmar identidade');
    await user.click(within(dialog).getByRole('button', { name: 'Mostrar dados' }));

    expect(await screen.findByText('maria@ex.com')).toBeInTheDocument();
    expect(screen.getByText('123.456.789-09')).toBeInTheDocument();
    expect(apiCalls().find((c) => c.path === '/occurrences/148/reveal').body).toEqual({ reason: 'curto confirmar identidade' });
  });
});

describe('sessão', () => {
  it('mostra o último acesso e as tentativas sem sucesso depois de entrar', async () => {
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'POST /login-admin': reply(200, {
        token: fakeToken(),
        user: { id: 9, name: 'Henrique Duarte', email: 'h@cbm.mt.gov.br', role: 'ATENDENTE' },
        lastAccess: { at: '2026-12-20T14:00:00.000Z', ip: '10.0.0.1', failedAttempts: 3 },
      }),
    });
    const user = userEvent.setup();
    go('/entrar');
    await user.type(await screen.findByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/, { selector: 'input' }), 'Senha@123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText(/Houve 3 tentativas de entrar na sua conta sem sucesso/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByText(/Houve 3 tentativas/)).not.toBeInTheDocument();
  });

  it('avisa antes de sair por inatividade e encerra a sessão no fim do prazo', async () => {
    jest.useFakeTimers();
    try {
      process.env.REACT_APP_IDLE_MINUTES = '3';
      startSession();
      mockApi({ 'GET /occurrences': listReply([occurrence()]) });
      go('/ocorrencias');
      await act(async () => {
        jest.advanceTimersByTime(65_000);
      });
      expect(await screen.findByRole('dialog', { name: 'Sessão prestes a encerrar' })).toBeInTheDocument();
      await act(async () => {
        jest.advanceTimersByTime(125_000);
      });
      expect(await screen.findByText('Sua sessão foi encerrada por inatividade. Entre novamente.')).toBeInTheDocument();
    } finally {
      delete process.env.REACT_APP_IDLE_MINUTES;
      jest.useRealTimers();
    }
  });
});
