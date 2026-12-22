import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60000).toISOString();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession();
});

const attending = (overrides = {}) =>
  occurrence({
    id: 150,
    statusOccurrence: 'ATENDENDO',
    responses: [
      {
        id: 5,
        attendant: { name: 'Henrique Duarte' },
        dateInit: iso(8),
        dateStartDisplacement: iso(7),
        dateArrivalOccurrence: null,
        arrivalHospital: null,
        dateReturn: null,
        vehicles: [{ id: 1, prefix: 'ABT-01', placa: 'ABC1D23', type: 'Auto Bomba' }],
        history: [{ id: 1, type: 'INICIO', description: 'Despacho', date: iso(8) }],
      },
    ],
    ...overrides,
  });

describe('motivos e descrições: limite e mínimo por janela', () => {
  async function openDialog(button, detail) {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([detail]), [`GET /occurrences/${detail.id}`]: reply(200, detail) });
    go(`/ocorrencias/${detail.id}`);
    await user.click(await screen.findByRole('button', { name: button }));
    return { user, dialog: await screen.findByRole('dialog') };
  }

  it('trote: até 500 caracteres, com contador', async () => {
    const { dialog } = await openDialog('Trote', occurrence());
    expect(within(dialog).getByLabelText(/Motivo/)).toHaveAttribute('maxlength', '500');
    expect(within(dialog).getByText('0/500')).toBeInTheDocument();
  });

  it('cancelamento: até 500 caracteres, com contador', async () => {
    const { dialog } = await openDialog('Cancelar', occurrence());
    expect(within(dialog).getByLabelText(/Motivo do cancelamento/)).toHaveAttribute('maxlength', '500');
    expect(within(dialog).getByText('0/500')).toBeInTheDocument();
  });

  it('encerrar: até 2000 caracteres', async () => {
    const { dialog } = await openDialog('Encerrar atendimento', attending());
    expect(within(dialog).getByLabelText(/Descrição final/)).toHaveAttribute('maxlength', '2000');
    expect(within(dialog).getByText('0/2000')).toBeInTheDocument();
  });

  it('reabrir: até 2000 caracteres', async () => {
    const { dialog } = await openDialog('Reabrir ocorrência', occurrence({ id: 151, statusOccurrence: 'FINALIZADO' }));
    expect(within(dialog).getByLabelText(/Motivo da reabertura/)).toHaveAttribute('maxlength', '2000');
    expect(within(dialog).getByText('0/2000')).toBeInTheDocument();
  });

  it('motivo curto mostra a mensagem do mínimo em vez de "Preencha este campo."', async () => {
    const { user, dialog } = await openDialog('Trote', occurrence());
    await user.type(within(dialog).getByLabelText(/Motivo/), 'ab');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Descreva em pelo menos 3 caracteres.');
    expect(apiCalls().some((c) => c.path.endsWith('/trote'))).toBe(false);
  });

  it('a mensagem de limite da API (em português) aparece junto do campo', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'GET /occurrences/148': reply(200, occurrence()),
      'POST /occurrences/148/trote': reply(400, { message: 'O motivo deve ter no máximo 500 caracteres.', code: 'VALIDACAO', field: 'reason' }),
    });
    go('/ocorrencias/148');
    await user.click(await screen.findByRole('button', { name: 'Trote' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Motivo/), 'Motivo longo');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('O motivo deve ter no máximo 500 caracteres.');
    expect(apiCalls().find((c) => c.path.endsWith('/trote')).body).toEqual({ value: true, reason: 'Motivo longo' });
  });
});

describe('registrar no histórico e marcar como duplicada', () => {
  it('a descrição do histórico tem contador de 1000 e mínimo de 3 caracteres', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([attending()]), 'GET /occurrences/150': reply(200, attending()) });
    go('/ocorrencias/150');
    await user.click(await screen.findByRole('button', { name: 'Registrar no histórico' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('0/1000')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(/Descrição/), 'ok');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Descreva em pelo menos 3 caracteres.');
  });

  it('o número da ocorrência original não aceita mais que o banco guarda', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /occurrences/148': reply(200, occurrence()) });
    go('/ocorrencias/148');
    await user.click(await screen.findByRole('button', { name: 'Duplicada' }));
    const dialog = await screen.findByRole('dialog');
    const field = within(dialog).getByLabelText(/Número da ocorrência original/);
    expect(field).toHaveAttribute('maxlength', '10');

    await user.type(field, '99999999999');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como duplicada' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Informe o número da ocorrência original.');

    await user.clear(field);
    await user.type(field, '148');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como duplicada' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Uma ocorrência não pode ser duplicada dela mesma.');
    expect(apiCalls().some((c) => c.path.endsWith('/duplicate'))).toBe(false);
  });
});

describe('despacho', () => {
  it('erro de validação da observação (com o campo) fica junto da observação; o contador mostra o limite de 1000', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'GET /occurrences/148': reply(200, occurrence()),
      'GET /vehicles': reply(200, { items: [{ id: 1, placa: 'ABC1D23', prefix: 'ABT-01', type: 'Auto Bomba', model: '', status: 'DISPONIVEL', active: true }] }),
      'POST /occurrences/148/dispatch': reply(400, { message: 'A observação deve ter no máximo 1000 caracteres.', code: 'VALIDACAO', field: 'description' }),
    });
    go('/ocorrencias/148');
    await user.click(await screen.findByRole('button', { name: 'Despachar viatura' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('0/1000')).toBeInTheDocument();
    await user.click(await within(dialog).findByRole('checkbox', { name: /ABT-01/ }));
    await user.type(within(dialog).getByLabelText(/Observação do despacho/), 'Observação');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar despacho' }));

    const message = await within(dialog).findByText('A observação deve ter no máximo 1000 caracteres.');
    expect(message).toHaveClass('error-text');
    expect(within(dialog).getByLabelText(/Observação do despacho/)).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('endereço e textos longos', () => {
  it('mostra o endereço inteiro no detalhe e no diálogo de despacho', async () => {
    const user = userEvent.setup();
    const address = 'Rua das Acácias, 123 - Jardim Primavera - Campo Verde (ref.: ao lado do mercado, portão azul)';
    const detail = occurrence({ address });
    mockApi({
      'GET /occurrences': listReply([detail]),
      'GET /occurrences/148': reply(200, detail),
      'GET /vehicles': reply(200, { items: [] }),
    });
    go('/ocorrencias/148');
    expect(await screen.findByText(address)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Despachar viatura' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(new RegExp(address.replace(/[().]/g, '\\$&')))).toBeInTheDocument();
  });

  it('um motivo de 500 caracteres sem espaço aparece inteiro na tela', async () => {
    const reason = 'x'.repeat(500);
    mockApi({
      'GET /occurrences': listReply([]),
      'GET /occurrences/9': reply(200, occurrence({ id: 9, statusOccurrence: 'CANCELADA', closeReason: reason })),
    });
    go('/ocorrencias/9');
    expect(await screen.findByText(reason)).toBeInTheDocument();
  });
});

describe('ocorrência inexistente e falhas de atualização', () => {
  it('id acima do que o banco guarda não vai para a API', async () => {
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/ocorrencias/99999999999');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ocorrência não encontrada.');
    expect(screen.getByRole('heading', { level: 1, name: 'Ocorrência' })).toBeInTheDocument();
    expect(apiCalls().some((c) => c.path.startsWith('/occurrences/'))).toBe(false);
  });

  it('id que não é número também não', async () => {
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/ocorrencias/abc');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ocorrência não encontrada.');
    expect(apiCalls().some((c) => c.path.startsWith('/occurrences/'))).toBe(false);
  });

  it('404 da API mostra "Ocorrência não encontrada."', async () => {
    mockApi({ 'GET /occurrences': listReply([]), 'GET /occurrences/777': reply(404, { message: 'Ocorrência não encontrada.' }) });
    go('/ocorrencias/777');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ocorrência não encontrada.');
  });

  it('falha ao atualizar: "Sem conexão" só em erro de rede; erro do servidor mostra a mensagem real', async () => {
    const detail = occurrence();
    let mode = 'ok';
    global.fetch = jest.fn(async (url) => {
      const { pathname } = new URL(url);
      if (pathname === '/occurrences') return listReply([detail]);
      if (mode === 'rede') throw new TypeError('Failed to fetch');
      if (mode === 'servidor') return reply(500, { message: 'Erro no servidor. Tente novamente em instantes.' });
      return reply(200, detail);
    });
    go('/ocorrencias/148');
    await screen.findByRole('heading', { level: 1, name: /#148/ });

    mode = 'rede';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/Sem conexão com o servidor/)).toBeInTheDocument();

    mode = 'servidor';
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(screen.queryByText(/Sem conexão com o servidor/)).not.toBeInTheDocument());
    expect(await screen.findByText(/Erro no servidor\. Tente novamente em instantes\. Mostrando os últimos dados/)).toBeInTheDocument();

    mode = 'ok';
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByText(/Mostrando os últimos dados/)).not.toBeInTheDocument());
  });
});
